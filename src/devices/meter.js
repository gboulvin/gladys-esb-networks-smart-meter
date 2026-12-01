// -----------------------------------------------------------------------------
// Device: the ESB Networks smart meter, one per MPRN (the meter point number,
// printed on the bills: the id ESB gives the meter, so it is the platform id).
// -----------------------------------------------------------------------------

import {
  DEVICE_FEATURE_CATEGORIES,
  DEVICE_FEATURE_TYPES,
  DEVICE_FEATURE_UNITS,
  DEVICE_POLL_FREQUENCIES,
} from '@gladysassistant/integration-sdk';
import { isConfigured } from '../config.js';

export const DEVICE_TYPE = 'smart-meter';

// Feature keys, kept in one place so discovery and sync always agree.
export const FEATURE = {
  THIRTY_MINUTES: 'thirty-minutes-consumption',
  DAILY: 'daily-consumption',
};

/** The ids (device + features) of the configured meter, or null before setup. */
export function meterIds(gladys, config) {
  return isConfigured(config) ? gladys.externalIds(DEVICE_TYPE, config.mprn) : null;
}

/** The discovery payload: nothing until the MPRN is configured. */
export function buildDiscoveredDevices(gladys, config) {
  const ids = meterIds(gladys, config);
  if (!ids) {
    return [];
  }
  return [
    {
      name: `ESB smart meter ${config.mprn}`,
      external_id: ids.device,
      // Gladys polls at most once a minute; the sync skips the polls in
      // between (see shouldSync in src/sync.js).
      should_poll: true,
      poll_frequency: DEVICE_POLL_FREQUENCIES.EVERY_MINUTES,
      features: [
        {
          name: 'Consumption per 30 minutes',
          external_id: ids.feature(FEATURE.THIRTY_MINUTES),
          category: DEVICE_FEATURE_CATEGORIES.ENERGY_SENSOR,
          type: DEVICE_FEATURE_TYPES.ENERGY_SENSOR.THIRTY_MINUTES_CONSUMPTION,
          unit: DEVICE_FEATURE_UNITS.KILOWATT_HOUR,
          min: 0,
          max: 100,
          read_only: true,
          has_feedback: false,
          keep_history: true,
        },
        {
          name: 'Daily consumption',
          external_id: ids.feature(FEATURE.DAILY),
          category: DEVICE_FEATURE_CATEGORIES.ENERGY_SENSOR,
          type: DEVICE_FEATURE_TYPES.ENERGY_SENSOR.DAILY_CONSUMPTION,
          unit: DEVICE_FEATURE_UNITS.KILOWATT_HOUR,
          min: 0,
          max: 1000,
          read_only: true,
          has_feedback: false,
          keep_history: true,
        },
      ],
    },
  ];
}

/** Does this device (from a poll) belong to the configured meter? */
export function isMeterDevice(gladys, config, device) {
  return meterIds(gladys, config)?.device === device.external_id;
}
