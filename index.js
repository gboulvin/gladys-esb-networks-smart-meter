// -----------------------------------------------------------------------------
// Entry point: SDK wiring only. Handlers are registered BEFORE connect(); the
// work lives in src/. The SDK reads GLADYS_HOST_API_URL, GLADYS_INTEGRATION_TOKEN
// and GLADYS_INTEGRATION_SELECTOR from the environment by itself.
// -----------------------------------------------------------------------------

import { GladysIntegration, logger } from '@gladysassistant/integration-sdk';
import { isConfigured, normalizeConfig } from './src/config.js';
import { buildDiscoveredDevices, isMeterDevice } from './src/devices/meter.js';
import { SCENE_ACTIONS } from './src/scenes.js';
import { createStore, shouldSync, syncMeter } from './src/sync.js';
import { WIDGETS, refreshWidgets } from './src/widgets.js';

const gladys = new GladysIntegration();
const store = createStore();
let config = normalizeConfig();

// Sync with the triggers armed (only the poll and the connection do).
async function syncAndNotify() {
  const result = await syncMeter(gladys, config, { store, fireEvents: true });
  refreshWidgets(gladys);
  return result;
}

gladys.onScanRequest(async () => {
  await gladys.publishDiscoveredDevices(buildDiscoveredDevices(gladys, config));
});

// Gladys polls the meter once a minute; the user's interval is applied here.
gladys.onPoll(async (device) => {
  if (!isMeterDevice(gladys, config, device) || !shouldSync(store, config)) {
    return;
  }
  await syncAndNotify();
});

gladys.onAction('test_connection', async () => {
  const result = await syncMeter(gladys, config, { store, fireEvents: false });
  refreshWidgets(gladys);
  return {
    en: `Connected to ESB Networks: ${result.newReadings} new reading(s).`,
    fr: `Connecté à ESB Networks : ${result.newReadings} nouveau(x) relevé(s).`,
    de: `Mit ESB Networks verbunden: ${result.newReadings} neue Messung(en).`,
    es: `Conectado a ESB Networks: ${result.newReadings} lectura(s) nueva(s).`,
  };
});

for (const [key, handler] of Object.entries(SCENE_ACTIONS)) {
  gladys.onSceneAction(key, (fields) => handler(gladys, { fields, config, store }));
}

for (const [key, widget] of Object.entries(WIDGETS)) {
  gladys.onWidgetGet(key, (request) => widget.get(gladys, { ...request, config, store }));
  gladys.onWidgetAction(key, (actionKey, params, { settings }) =>
    widget.action(gladys, { actionKey, params, settings, config, store }),
  );
}

gladys.onConfigUpdated(async (newConfig) => {
  config = normalizeConfig(newConfig);
  await gladys.publishDiscoveredDevices(buildDiscoveredDevices(gladys, config));
  refreshWidgets(gladys);
});

gladys.on('connected', async () => {
  try {
    await store.load();
    config = normalizeConfig(await gladys.getConfig());
    await gladys.publishDiscoveredDevices(buildDiscoveredDevices(gladys, config));
    if (!isConfigured(config)) {
      await gladys.setConnectionStatus(false, {
        en: 'Fill in the MPRN, e-mail and password.',
        fr: "Renseignez le MPRN, l'e-mail et le mot de passe.",
        de: 'MPRN, E-Mail und Passwort eintragen.',
        es: 'Introduzca MPRN, correo y contraseña.',
      });
      return;
    }
    await gladys.setConnectionStatus(true);
    // A first download right away, without waiting for the first poll.
    await syncAndNotify().catch((err) => logger.error(`Initial sync failed: ${err.message}`));
  } catch (err) {
    logger.error('Post-connection initialization failed', err);
    await gladys
      .setConnectionStatus(false, {
        en: 'Initialization failed, check the integration logs.',
        fr: "L'initialisation a échoué, consultez les logs de l'intégration.",
        de: 'Initialisierung fehlgeschlagen, siehe Protokolle der Integration.',
        es: 'La inicialización falló, consulte los registros de la integración.',
      })
      .catch(() => {});
  }
});

gladys.handleShutdown((signal) => {
  logger.info(`Received ${signal} -> graceful shutdown`);
});

logger.info('Starting the ESB Networks smart meter integration...');
gladys.connect().catch((err) => {
  logger.error('Initial connection failed', err);
  process.exit(1);
});
