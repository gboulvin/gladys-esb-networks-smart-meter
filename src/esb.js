// -----------------------------------------------------------------------------
// ESB Networks client (myaccount.esbnetworks.ie).
//
// ESB Networks has no public API: like the Home Assistant integration, this
// signs in to the customer portal (Azure AD B2C) with the user's own account
// and downloads the "HDF" file, the half-hourly readings of their smart meter.
// The portal is a web app that can change without notice: every failure of the
// sign-in surfaces as an EsbError with a readable message.
//
// The pure parts (CSV parsing, time zone handling) are separate and tested;
// the network part takes an injectable `fetchImpl` so tests never use the web.
// -----------------------------------------------------------------------------

const PORTAL = 'https://myaccount.esbnetworks.ie';
const LOGIN =
  'https://login.esbnetworks.ie/esbntwkscustportalprdb2c01.onmicrosoft.com/B2C_1A_signup_signin';
const USER_AGENT = 'Mozilla/5.0 (X11; Linux x86_64; rv:128.0) Gecko/20100101 Firefox/128.0';
const MAX_REDIRECTS = 10;
const REQUEST_TIMEOUT_MS = 30_000;

export class EsbError extends Error {}

// The meter reads in Irish local time, with no zone in the file.
const DUBLIN = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Europe/Dublin',
  hourCycle: 'h23',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
});

function dublinOffsetMs(utcMs) {
  const parts = Object.fromEntries(
    DUBLIN.formatToParts(new Date(utcMs)).map((part) => [part.type, Number(part.value)]),
  );
  const asUtc = Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute);
  return asUtc - utcMs;
}

/**
 * Convert an Irish wall-clock time to a UTC Date. Two passes settle the
 * offset around the daylight-saving changes.
 */
export function dublinToUtc(year, month, day, hour, minute) {
  const guess = Date.UTC(year, month - 1, day, hour, minute);
  const first = guess - dublinOffsetMs(guess);
  return new Date(guess - dublinOffsetMs(first));
}

/**
 * Parse an HDF CSV into the 30-minute import readings, oldest first.
 * Only the "Active Import Interval (kWh)" rows are energy readings; the kW,
 * export and daily-total rows are ignored. `at` is the END of the interval.
 * @returns {{ mprn: string, at: Date, kwh: number }[]}
 */
export function parseHdf(csv) {
  const lines = csv
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/)
    .filter((line) => line.trim() !== '');
  const header = (lines.shift() ?? '').split(',').map((cell) => cell.trim().toLowerCase());
  const col = {
    mprn: header.indexOf('mprn'),
    value: header.indexOf('read value'),
    type: header.indexOf('read type'),
    date: header.indexOf('read date and end time'),
  };
  if (Object.values(col).some((index) => index < 0)) {
    throw new EsbError('Unexpected HDF file: columns not found');
  }
  const readings = [];
  for (const line of lines) {
    const cells = line.split(',').map((cell) => cell.trim().replace(/^"|"$/g, ''));
    if (!/import interval \(kwh\)/i.test(cells[col.type] ?? '')) {
      continue;
    }
    const kwh = Number(cells[col.value]);
    const date = cells[col.date]?.match(/^(\d{2})-(\d{2})-(\d{4}) (\d{2}):(\d{2})/);
    if (!date || !Number.isFinite(kwh)) {
      continue;
    }
    const [, dd, mm, yyyy, hh, mi] = date.map(Number);
    readings.push({ mprn: cells[col.mprn], at: dublinToUtc(yyyy, mm, dd, hh, mi), kwh });
  }
  return readings.sort((a, b) => a.at - b.at);
}

// Built once: Intl formatters hold native memory the GC does not see, and
// dublinDay runs for every reading.
const DUBLIN_DAY = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Europe/Dublin',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/** Irish calendar day (YYYY-MM-DD) of an instant: what "today" means to the meter. */
export function dublinDay(date) {
  const parts = Object.fromEntries(
    DUBLIN_DAY.formatToParts(date).map((part) => [part.type, part.value]),
  );
  return `${parts.year}-${parts.month}-${parts.day}`;
}

/** Sum of the kWh of the readings falling on one Irish day. */
export function dailyTotal(readings, day) {
  const total = readings
    .filter((reading) => dublinDay(new Date(reading.at.getTime() - 1)) === day)
    .reduce((sum, reading) => sum + reading.kwh, 0);
  return Math.round(total * 1000) / 1000;
}

// --- Network part ------------------------------------------------------------

// Minimal cookie jar: the sign-in is a chain of redirects across two hosts.
class CookieJar {
  #cookies = new Map();
  store(response) {
    for (const line of response.headers.getSetCookie?.() ?? []) {
      const [pair] = line.split(';');
      const eq = pair.indexOf('=');
      this.#cookies.set(pair.slice(0, eq).trim(), pair.slice(eq + 1).trim());
    }
  }
  header() {
    return [...this.#cookies].map(([name, value]) => `${name}=${value}`).join('; ');
  }
}

const decodeHtml = (text) =>
  text
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");

function inputValue(html, name) {
  const tag = html.match(new RegExp(`<input[^>]*name=["']${name}["'][^>]*>`, 'i'))?.[0];
  const value = tag?.match(/value=["']([^"']*)["']/i)?.[1];
  return value === undefined ? undefined : decodeHtml(value);
}

/**
 * Create a client. The session lives as long as the client: one per sync.
 * @param {{ email: string, password: string, mprn: string }} credentials
 * @param {{ fetchImpl?: typeof fetch }} [options]
 */
export function createEsbClient({ email, password, mprn }, { fetchImpl = fetch } = {}) {
  const jar = new CookieJar();

  // fetch with the cookies and the redirects handled by hand (they cross hosts).
  async function request(url, init = {}, redirects = 0) {
    const response = await fetchImpl(url, {
      ...init,
      redirect: 'manual',
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      headers: { 'user-agent': USER_AGENT, cookie: jar.header(), ...init.headers },
    });
    jar.store(response);
    const location = response.headers.get('location');
    if (response.status >= 300 && response.status < 400 && location) {
      if (redirects >= MAX_REDIRECTS) {
        throw new EsbError('Too many redirects from ESB Networks');
      }
      return request(new URL(location, url).href, {}, redirects + 1);
    }
    return response;
  }

  async function signIn() {
    const landing = await request(`${PORTAL}/`);
    const page = await landing.text();
    const csrf = page.match(/"csrf"\s*:\s*"([^"]+)"/)?.[1];
    const transId = page.match(/"transId"\s*:\s*"([^"]+)"/)?.[1];
    if (!csrf || !transId) {
      throw new EsbError('ESB Networks sign-in page not recognised (the portal may have changed)');
    }
    const asserted = await request(
      `${LOGIN}/SelfAsserted?tx=${encodeURIComponent(transId)}&p=B2C_1A_signup_signin`,
      {
        method: 'POST',
        headers: { 'x-csrf-token': csrf, 'content-type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ signInName: email, password, request_type: 'RESPONSE' }),
      },
    );
    const verdict = await asserted.text();
    if (!asserted.ok || /"status"\s*:\s*"?400/.test(verdict)) {
      throw new EsbError('ESB Networks refused the e-mail or the password');
    }
    const confirmed = await request(
      `${LOGIN}/api/CombinedSigninAndSignup/confirmed?rememberMe=false&csrf_token=${encodeURIComponent(csrf)}&tx=${encodeURIComponent(transId)}&p=B2C_1A_signup_signin`,
    );
    const form = await confirmed.text();
    const fields = ['state', 'client_info', 'code'].map((name) => inputValue(form, name));
    if (fields.some((value) => !value)) {
      throw new EsbError('ESB Networks sign-in did not complete');
    }
    await request(`${PORTAL}/signin-oidc`, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        state: fields[0],
        client_info: fields[1],
        code: fields[2],
      }),
    });
  }

  return {
    /**
     * Sign in and download the half-hourly readings since `since` (Date).
     */
    async fetchReadings(since) {
      await signIn();
      const startDate = dublinDay(since);
      const response = await request(
        `${PORTAL}/DataHub/DownloadHdf?mprn=${encodeURIComponent(mprn)}&startDate=${startDate}`,
        { headers: { 'x-returnurl': `${PORTAL}/Api/HistoricConsumption` } },
      );
      const body = await response.text();
      if (!response.ok) {
        throw new EsbError(`ESB Networks download failed (HTTP ${response.status})`);
      }
      return parseHdf(body);
    },
  };
}
