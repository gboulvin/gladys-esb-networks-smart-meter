import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  EsbError,
  createEsbClient,
  dailyTotal,
  dublinDay,
  dublinToUtc,
  parseHdf,
} from '../src/esb.js';
import { SAMPLE_CSV } from './helpers/sample.js';

test('dublinToUtc follows daylight saving time', () => {
  assert.equal(dublinToUtc(2024, 1, 15, 12, 0).toISOString(), '2024-01-15T12:00:00.000Z');
  assert.equal(dublinToUtc(2024, 7, 15, 12, 0).toISOString(), '2024-07-15T11:00:00.000Z');
});

test('parseHdf keeps only the import kWh readings, oldest first', () => {
  const readings = parseHdf(SAMPLE_CSV);
  assert.deepEqual(
    readings.map((r) => r.kwh),
    [0.25, 0.5, 0.75],
  );
  assert.equal(readings[0].mprn, '10123456789');
  assert.equal(readings[1].at.toISOString(), '2024-01-15T00:30:00.000Z');
});

test('parseHdf refuses a file without the expected columns', () => {
  assert.throws(() => parseHdf('a,b\n1,2'), EsbError);
});

test('an interval ending at midnight belongs to the day it measured', () => {
  const readings = parseHdf(SAMPLE_CSV);
  assert.equal(dailyTotal(readings, '2024-01-15'), 1.25);
  assert.equal(dublinDay(new Date('2024-07-15T23:30:00Z')), '2024-07-16');
});

test('the client signs in, then downloads and parses the file, without the network', async () => {
  const calls = [];
  const html = (body) => new Response(body, { status: 200 });
  const fetchImpl = async (url, init) => {
    calls.push({ url: String(url), method: init.method ?? 'GET' });
    if (url === 'https://myaccount.esbnetworks.ie/') {
      return html('var SETTINGS = {"csrf":"tok","transId":"StateProperties=abc"};');
    }
    if (String(url).includes('/SelfAsserted')) {
      return html('{"status":"200"}');
    }
    if (String(url).includes('/confirmed')) {
      return html(
        '<form><input type="hidden" name="state" value="s"/><input name="client_info" value="c"/><input name="code" value="k"/></form>',
      );
    }
    if (String(url).endsWith('/signin-oidc')) {
      return html('ok');
    }
    return html(SAMPLE_CSV);
  };
  const client = createEsbClient(
    { email: 'a@b.ie', password: 'pw', mprn: '10123456789' },
    { fetchImpl },
  );
  const readings = await client.fetchReadings(new Date('2024-01-15T12:00:00Z'));
  assert.equal(readings.length, 3);
  assert.match(calls.at(-1).url, /DownloadHdf\?mprn=10123456789&startDate=2024-01-15/);
});

test('a refused password is reported, not leaked', async () => {
  const fetchImpl = async (url) =>
    String(url).includes('/SelfAsserted')
      ? new Response('{"status":"400"}', { status: 400 })
      : new Response('{"csrf":"t","transId":"x"}', { status: 200 });
  const client = createEsbClient(
    { email: 'a@b.ie', password: 'secret-pw', mprn: '1' },
    { fetchImpl },
  );
  await assert.rejects(client.fetchReadings(new Date()), (err) => {
    assert.ok(err instanceof EsbError);
    assert.ok(!err.message.includes('secret-pw'));
    return true;
  });
});
