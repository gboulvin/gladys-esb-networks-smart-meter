// -----------------------------------------------------------------------------
// Dashboard widget (manifest `widgets`): the latest readings of the meter, the
// state of the last sync, and a refresh button.
// -----------------------------------------------------------------------------

import { createLogger, WIDGET_COLORS } from '@gladysassistant/integration-sdk';
import { isConfigured } from './config.js';
import { FEATURE, meterIds } from './devices/meter.js';
import { syncMeter } from './sync.js';

const logger = createLogger({ name: 'widgets' });

export const ENERGY_STATUS_WIDGET = 'energy_status';
const ACTIONS = { REFRESH: 'refresh' };

const text = (en, fr, de, es) => ({ en, fr, de, es });

function syncStatus(data) {
  if (data.lastError) {
    return {
      value: text('Failed', 'Échec', 'Fehler', 'Error'),
      color: WIDGET_COLORS.DANGER,
    };
  }
  if (data.lastSuccessAt) {
    return { value: text('OK', 'OK', 'OK', 'OK'), color: WIDGET_COLORS.SUCCESS };
  }
  return {
    value: text('Not yet', 'Pas encore', 'Noch nicht', 'Aún no'),
    color: WIDGET_COLORS.NEUTRAL,
  };
}

export const WIDGETS = {
  [ENERGY_STATUS_WIDGET]: {
    async get(gladys, { config, store }) {
      logger.debug(`onWidgetGet <- ${ENERGY_STATUS_WIDGET}`);
      if (!isConfigured(config)) {
        return {
          ttl_seconds: 300,
          components: [
            {
              type: 'text',
              text: text(
                'Fill in the MPRN, e-mail and password in the integration settings.',
                "Renseignez le MPRN, l'e-mail et le mot de passe dans la configuration.",
                'MPRN, E-Mail und Passwort in den Einstellungen eintragen.',
                'Introduzca MPRN, correo y contraseña en la configuración.',
              ),
            },
          ],
        };
      }
      const ids = meterIds(gladys, config);
      const data = store.data;
      return {
        ttl_seconds: 300,
        components: [
          // Live tiles, bound to the published features.
          {
            type: 'value',
            label: text('Last 30 min', 'Dernière 30 min', 'Letzte 30 Min.', 'Últimos 30 min'),
            icon: 'zap',
            device_feature: ids.feature(FEATURE.THIRTY_MINUTES),
          },
          {
            type: 'value',
            label: text('Today', "Aujourd'hui", 'Heute', 'Hoy'),
            icon: 'calendar',
            device_feature: ids.feature(FEATURE.DAILY),
          },
          {
            type: 'status',
            items: [
              {
                label: text('Last sync', 'Dernière synchro', 'Letzte Synchr.', 'Última sinc.'),
                icon: 'refresh-cw',
                ...syncStatus(data),
              },
              {
                label: text('Last reading', 'Dernier relevé', 'Letzte Messung', 'Última lectura'),
                icon: 'clock',
                value: data.lastReadingAt ? data.lastReadingAt.slice(0, 16).replace('T', ' ') : '-',
                color: WIDGET_COLORS.NEUTRAL,
              },
            ],
          },
          {
            type: 'button',
            label: text('Refresh', 'Rafraîchir', 'Aktualisieren', 'Actualizar'),
            icon: 'refresh-cw',
            style: 'secondary',
            action: { key: ACTIONS.REFRESH },
          },
        ],
      };
    },

    async action(gladys, { actionKey, config, store, deps }) {
      logger.info(`onWidgetAction <- ${ENERGY_STATUS_WIDGET}.${actionKey}`);
      if (actionKey !== ACTIONS.REFRESH) {
        throw new Error(`Unknown widget action: ${actionKey}`);
      }
      const result = await syncMeter(gladys, config, { store, fireEvents: false, ...deps });
      return text(
        `${result.newReadings} new reading(s)`,
        `${result.newReadings} nouveau(x) relevé(s)`,
        `${result.newReadings} neue Messung(en)`,
        `${result.newReadings} lectura(s) nueva(s)`,
      );
    },
  },
};

/** Ask the core to re-pull every widget now (rate-limited, fire-and-forget). */
export function refreshWidgets(gladys) {
  for (const key of Object.keys(WIDGETS)) {
    gladys.requestWidgetRefresh(key);
  }
}
