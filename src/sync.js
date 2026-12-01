// -----------------------------------------------------------------------------
// Synchronisation: download the half-hourly readings, publish the new ones
// with their own date, and fire the scene triggers.
//
// One path serves the poll, the connection, the manifest action, the scene
// action and the widget button (`fireEvents` tells which may fire triggers: an
// event must never be the consequence of a received action).
// -----------------------------------------------------------------------------

import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { createLogger } from '@gladysassistant/integration-sdk';
import { isConfigured } from './config.js';
import { FEATURE, meterIds } from './devices/meter.js';
import { EsbError, createEsbClient, dailyTotal, dublinDay } from './esb.js';

const logger = createLogger({ name: 'sync' });

export const TRIGGERS = { NEW_READINGS: 'new_readings', HIGH_CONSUMPTION: 'high_consumption' };

// Window re-downloaded at each sync: the portal publishes with a delay, a
// few days make sure a late day is not missed and that daily totals are whole.
const WINDOW_DAYS = 3;
const MAX_STATES_PER_REQUEST = 100;
const round3 = (value) => Math.round(value * 1000) / 1000;

/** Persistent state (/data is the only writable place of the container). */
export function createStore(dir = process.env.ESB_DATA_DIR ?? '/data') {
  const file = path.join(dir, 'esb-state.json');
  let data = {};
  return {
    get data() {
      return data;
    },
    async load() {
      try {
        data = JSON.parse(await readFile(file, 'utf8'));
      } catch {
        data = {};
      }
    },
    async update(patch) {
      data = { ...data, ...patch };
      try {
        await mkdir(dir, { recursive: true });
        await writeFile(`${file}.tmp`, JSON.stringify(data));
        await rename(`${file}.tmp`, file);
      } catch (err) {
        // Not fatal: the next sync re-publishes the window (same dates).
        logger.warn(`Could not save ${file}: ${err.message}`);
      }
    },
  };
}

/** Is a sync due? Gladys polls every minute, the user's interval is applied here. */
export function shouldSync(store, config, now = new Date()) {
  const last = store.data.lastAttemptAt;
  return !last || now - new Date(last) >= config.sync_interval_hours * 3_600_000;
}

async function publishInChunks(gladys, states) {
  for (let i = 0; i < states.length; i += MAX_STATES_PER_REQUEST) {
    await gladys.publishStates(states.slice(i, i + MAX_STATES_PER_REQUEST));
  }
}

/**
 * Run one synchronisation.
 * @returns {Promise<{ newReadings: number, newKwh: number, lastKwh: number|null,
 *   lastAt: string|null, dailyKwh: number|null }>}
 */
export async function syncMeter(
  gladys,
  config,
  { store, fireEvents = false, now = new Date(), createClient = createEsbClient } = {},
) {
  if (!isConfigured(config)) {
    throw new EsbError('Not configured: fill in the MPRN, the e-mail and the password');
  }
  const ids = meterIds(gladys, config);
  await store.update({ lastAttemptAt: now.toISOString() });
  try {
    const client = createClient(config);
    const since = new Date(now.getTime() - WINDOW_DAYS * 86_400_000);
    const readings = (await client.fetchReadings(since)).filter(
      (reading) => reading.mprn === undefined || reading.mprn === config.mprn,
    );

    const previousAt = store.data.lastReadingAt ? new Date(store.data.lastReadingAt) : null;
    const fresh = readings.filter((reading) => !previousAt || reading.at > previousAt);

    const states = fresh.map((reading) => ({
      device_feature_external_id: ids.feature(FEATURE.THIRTY_MINUTES),
      state: reading.kwh,
      created_at: reading.at.toISOString(),
    }));
    // One daily total per Irish day touched by the new readings, dated at the
    // last reading of that day.
    const touchedDays = new Set(fresh.map((r) => dublinDay(new Date(r.at.getTime() - 1))));
    for (const day of touchedDays) {
      const dayReadings = readings.filter((r) => dublinDay(new Date(r.at.getTime() - 1)) === day);
      states.push({
        device_feature_external_id: ids.feature(FEATURE.DAILY),
        state: dailyTotal(readings, day),
        created_at: dayReadings.at(-1).at.toISOString(),
      });
    }
    await publishInChunks(gladys, states);

    const last = readings.at(-1) ?? null;
    const newKwh = round3(fresh.reduce((sum, reading) => sum + reading.kwh, 0));
    const result = {
      newReadings: fresh.length,
      newKwh,
      lastKwh: last?.kwh ?? null,
      lastAt: last?.at.toISOString() ?? null,
      dailyKwh: last ? dailyTotal(readings, dublinDay(new Date(last.at.getTime() - 1))) : null,
    };
    await store.update({
      lastReadingAt: result.lastAt ?? store.data.lastReadingAt,
      lastSuccessAt: now.toISOString(),
      lastError: null,
      lastKwh: result.lastKwh,
      dailyKwh: result.dailyKwh,
    });

    // The very first sync back-fills the history: it is not "news".
    if (fireEvents && previousAt && fresh.length > 0) {
      await fireTriggers(gladys, ids.device, config, fresh, result);
    }
    logger.info(`Sync done: ${fresh.length} new reading(s)`);
    return result;
  } catch (err) {
    await store.update({ lastError: err.message });
    throw err;
  }
}

async function fireTriggers(gladys, deviceId, config, fresh, result) {
  await gladys.publishSceneEvent(TRIGGERS.NEW_READINGS, {
    device: deviceId,
    readings: result.newReadings,
    energy_kwh: result.newKwh,
    last_reading_at: result.lastAt,
  });
  if (config.high_consumption_kwh > 0) {
    // One event per sync (the highest half-hour), never one per reading.
    const peak = fresh.reduce((a, b) => (b.kwh > a.kwh ? b : a));
    if (peak.kwh > config.high_consumption_kwh) {
      await gladys.publishSceneEvent(TRIGGERS.HIGH_CONSUMPTION, {
        device: deviceId,
        energy_kwh: peak.kwh,
        reading_at: peak.at.toISOString(),
      });
    }
  }
}
