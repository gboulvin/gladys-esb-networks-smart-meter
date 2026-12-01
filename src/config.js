// -----------------------------------------------------------------------------
// Integration configuration, filled in by the user from the manifest
// `config_schema`. This module provides the defaults and normalizes the object
// received from the SDK, so the rest of the code never deals with `undefined`.
// -----------------------------------------------------------------------------

// Defaults: they MUST stay consistent with the `default` values declared in the
// `config_schema` of the manifest.
export const DEFAULT_CONFIG = {
  // Hours between two downloads. ESB publishes the readings of a day with a
  // delay, so asking more often than a few times a day brings nothing.
  sync_interval_hours: 6,
  // A single half-hour above this many kWh fires `high_consumption`; 0 = off.
  high_consumption_kwh: 0,
};

/**
 * Merge the user config with the defaults.
 * @param {Record<string, unknown>} raw config returned by the SDK
 */
export function normalizeConfig(raw = {}) {
  const hours = Number(raw.sync_interval_hours ?? DEFAULT_CONFIG.sync_interval_hours);
  const threshold = Number(raw.high_consumption_kwh ?? DEFAULT_CONFIG.high_consumption_kwh);
  return {
    // The MPRN is the id of the meter point: digits only, 11 of them.
    mprn: String(raw.mprn ?? '').replace(/\s+/g, ''),
    email: String(raw.email ?? '').trim(),
    password: String(raw.password ?? ''),
    sync_interval_hours:
      Number.isFinite(hours) && hours >= 1 ? hours : DEFAULT_CONFIG.sync_interval_hours,
    high_consumption_kwh: Number.isFinite(threshold) && threshold > 0 ? threshold : 0,
  };
}

/** True when the credentials needed to reach ESB Networks are all there. */
export function isConfigured(config) {
  return /^\d{11}$/.test(config.mprn) && config.email !== '' && config.password !== '';
}
