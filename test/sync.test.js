import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { readFile } from 'node:fs/promises';
import { validateWidgetContent } from '@gladysassistant/integration-sdk';
import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import { normalizeConfig } from '../src/config.js';
import { buildDiscoveredDevices, FEATURE, meterIds } from '../src/devices/meter.js';
import { parseHdf } from '../src/esb.js';
import { SCENE_ACTIONS } from '../src/scenes.js';
import { TRIGGERS, createStore, shouldSync, syncMeter } from '../src/sync.js';
import { ENERGY_STATUS_WIDGET, WIDGETS, refreshWidgets } from '../src/widgets.js';
import { SAMPLE_CSV } from './helpers/sample.js';

const manifest = JSON.parse(
  await readFile(new URL('../gladys-assistant-integration.json', import.meta.url), 'utf8'),
);
const config = normalizeConfig({
  mprn: '10123456789',
  email: 'a@b.ie',
  password: 'pw',
  high_consumption_kwh: 0.6,
});
const NOW = new Date('2024-01-16T09:00:00Z');

const freshStore = async () => createStore(await mkdtemp(path.join(tmpdir(), 'esb-')));
const clientOf = (csv) => () => ({ fetchReadings: async () => parseHdf(csv) });
const keysOf = (list) => (list ?? []).map((entry) => entry.key);

test('the device is only published once the meter is configured', () => {
  const gladys = createFakeGladys();
  assert.deepEqual(buildDiscoveredDevices(gladys, normalizeConfig()), []);
  const [device] = buildDiscoveredDevices(gladys, config);
  assert.equal(device.external_id, meterIds(gladys, config).device);
  assert.equal(device.features.length, 2);
});

test('the published device passes the fake Gladys checks', async () => {
  const gladys = createFakeGladys();
  await gladys.publishDiscoveredDevices(buildDiscoveredDevices(gladys, config));
  assert.equal(gladys.fake.discoveredDevices.length, 1);
});

test('the first sync back-fills the history with dated states and fires nothing', async () => {
  const gladys = createFakeGladys();
  const store = await freshStore();
  const result = await syncMeter(gladys, config, {
    store,
    fireEvents: true,
    now: NOW,
    createClient: clientOf(SAMPLE_CSV),
  });
  assert.equal(result.newReadings, 3);
  const ids = meterIds(gladys, config);
  const thirty = gladys.fake.states.filter(
    (s) => s.device_feature_external_id === ids.feature(FEATURE.THIRTY_MINUTES),
  );
  assert.equal(thirty.length, 3);
  assert.equal(thirty[1].created_at, '2024-01-15T00:30:00.000Z');
  assert.equal(gladys.fake.sceneEvents.length, 0);
  assert.equal(store.data.lastKwh, 0.75);
});

test('a later sync publishes only what is new, and fires both triggers', async () => {
  const gladys = createFakeGladys();
  const store = await freshStore();
  const deps = { store, now: NOW };
  await syncMeter(gladys, config, { ...deps, createClient: clientOf(SAMPLE_CSV) });
  gladys.fake.states.length = 0;
  const more = `${SAMPLE_CSV}\n10123456789,1,0.900000,Active Import Interval (kWh),16-01-2024 00:30`;
  const result = await syncMeter(gladys, config, {
    ...deps,
    fireEvents: true,
    createClient: clientOf(more),
  });
  assert.equal(result.newReadings, 1);
  assert.equal(
    gladys.fake.states.filter(
      (s) =>
        s.state === 0.9 &&
        s.device_feature_external_id === meterIds(gladys, config).feature(FEATURE.THIRTY_MINUTES),
    ).length,
    1,
  );
  const keys = gladys.fake.sceneEvents.map((e) => e.key);
  assert.deepEqual(keys, [TRIGGERS.NEW_READINGS, TRIGGERS.HIGH_CONSUMPTION]);
  // The data only carries keys the manifest declares.
  for (const event of gladys.fake.sceneEvents) {
    const trigger = manifest.scene_triggers.find((t) => t.key === event.key);
    const declared = [...keysOf(trigger.fields), ...keysOf(trigger.variables)];
    for (const key of Object.keys(event.data)) {
      assert.ok(declared.includes(key), `${event.key}: data.${key} is not declared`);
    }
  }
});

test('a failed sync is remembered and rethrown', async () => {
  const gladys = createFakeGladys();
  const store = await freshStore();
  await assert.rejects(
    syncMeter(gladys, config, {
      store,
      now: NOW,
      createClient: () => ({
        fetchReadings: async () => {
          throw new Error('boom');
        },
      }),
    }),
    /boom/,
  );
  assert.equal(store.data.lastError, 'boom');
});

test('an unconfigured meter cannot sync', async () => {
  await assert.rejects(
    syncMeter(createFakeGladys(), normalizeConfig(), { store: await freshStore() }),
    /Not configured/,
  );
});

test('shouldSync applies the interval of the user', async () => {
  const store = await freshStore();
  assert.equal(shouldSync(store, config, NOW), true);
  await store.update({ lastAttemptAt: NOW.toISOString() });
  assert.equal(shouldSync(store, config, new Date(NOW.getTime() + 3_600_000)), false);
  assert.equal(shouldSync(store, config, new Date(NOW.getTime() + 7 * 3_600_000)), true);
});

test('refresh_readings returns the declared outputs and fires no event', async () => {
  const gladys = createFakeGladys();
  const store = await freshStore();
  await syncMeter(gladys, config, { store, now: NOW, createClient: clientOf(SAMPLE_CSV) });
  const outputs = await SCENE_ACTIONS.refresh_readings(gladys, {
    config,
    store,
    deps: {
      now: NOW,
      createClient: clientOf(
        `${SAMPLE_CSV}\n10123456789,1,2,Active Import Interval (kWh),16-01-2024 00:30`,
      ),
    },
  });
  assert.equal(outputs.new_readings, 1);
  const declared = keysOf(manifest.scene_actions.find((a) => a.key === 'refresh_readings').outputs);
  for (const key of Object.keys(outputs)) {
    assert.ok(declared.includes(key));
  }
  assert.equal(gladys.fake.sceneEvents.length, 0);
});

test('the widget content is valid and binds published features', async () => {
  const gladys = createFakeGladys();
  const store = await freshStore();
  await syncMeter(gladys, config, { store, now: NOW, createClient: clientOf(SAMPLE_CSV) });
  const content = await WIDGETS[ENERGY_STATUS_WIDGET].get(gladys, { config, store });
  assert.deepEqual(validateWidgetContent(content), []);
  const featureIds = buildDiscoveredDevices(gladys, config)[0].features.map((f) => f.external_id);
  const tiles = content.components.filter((c) => c.device_feature);
  assert.equal(tiles.length, 2);
  for (const tile of tiles) {
    assert.ok(featureIds.includes(tile.device_feature));
  }
});

test('the widget asks for the settings while unconfigured', async () => {
  const content = await WIDGETS[ENERGY_STATUS_WIDGET].get(createFakeGladys(), {
    config: normalizeConfig(),
    store: await freshStore(),
  });
  assert.deepEqual(validateWidgetContent(content), []);
  assert.equal(content.components[0].type, 'text');
});

test('the refresh button syncs and answers a short toast; unknown actions fail', async () => {
  const gladys = createFakeGladys();
  const store = await freshStore();
  const deps = { now: NOW, createClient: clientOf(SAMPLE_CSV) };
  const toast = await WIDGETS[ENERGY_STATUS_WIDGET].action(gladys, {
    actionKey: 'refresh',
    config,
    store,
    deps,
  });
  assert.ok(toast.en && toast.en.length <= 200);
  await assert.rejects(
    WIDGETS[ENERGY_STATUS_WIDGET].action(gladys, { actionKey: 'nope', config, store }),
    /Unknown widget action/,
  );
});

test('refreshWidgets nudges every widget', () => {
  const gladys = createFakeGladys();
  refreshWidgets(gladys);
  assert.deepEqual(gladys.fake.widgetRefreshes, Object.keys(WIDGETS));
});
