// -----------------------------------------------------------------------------
// Scene actions (manifest `scene_actions`), keyed by the action `key`.
// Scene TRIGGERS are fired by the sync (src/sync.js).
//
// Rules: the resolved object carries the declared scalar `outputs`; throwing
// fails this action only; never fire a scene event because of a received
// action (a scene bound to it would loop), hence `fireEvents: false`.
// -----------------------------------------------------------------------------

import { createLogger } from '@gladysassistant/integration-sdk';
import { syncMeter } from './sync.js';

const logger = createLogger({ name: 'scenes' });

export const SCENE_ACTIONS = {
  // Download the readings now instead of waiting for the next sync.
  async refresh_readings(gladys, { config, store, deps }) {
    logger.info('Scene action refresh_readings');
    const result = await syncMeter(gladys, config, { store, fireEvents: false, ...deps });
    return {
      new_readings: result.newReadings,
      last_interval_kwh: result.lastKwh ?? 0,
      daily_kwh: result.dailyKwh ?? 0,
    };
  },
};
