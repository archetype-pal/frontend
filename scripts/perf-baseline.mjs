#!/usr/bin/env node
/*
 * Performance baseline: response times and sizes of the key pages and API calls.
 *
 * Run it before and after a change, from the same machine, and compare the two
 * tables. It only sends GETs, one at a time except in the concurrency section.
 *
 * Every page makes several API calls from the frontend server, and those share
 * one hourly allowance (the API's DRF_THROTTLE_ANON_RATE). A run uses about 500
 * of it, so leave time between runs: once it is spent, pages answer 500 or
 * shrink, and their numbers mean nothing. Direct API calls spend your own
 * address's allowance (about 300 a run) and answer 429 after that: check that
 * every Status column says 200.
 *
 * Usage:
 *   node scripts/perf-baseline.mjs https://beta.archetype-pal.ink
 *   node scripts/perf-baseline.mjs http://localhost:3000 --api http://localhost:8000
 *
 * Options:
 *   --api <url>        API origin, when it is not the site's own
 *   --runs <n>         samples per path (default 10)
 *   --item-part <id>   manuscript to open (default 5)
 *   --image <id>       image of that manuscript (default 5516)
 *   --only pages|api   measure one half only
 *   --json             print raw numbers instead of Markdown
 */

import http from 'node:http';
import https from 'node:https';
import { parseArgs } from 'node:util';

const { values: options, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    api: { type: 'string' },
    runs: { type: 'string', default: '10' },
    'item-part': { type: 'string', default: '5' },
    image: { type: 'string', default: '5516' },
    only: { type: 'string' },
    json: { type: 'boolean', default: false },
  },
});
if (positionals.length !== 1) {
  console.error('Usage: node scripts/perf-baseline.mjs <site-url> [--api <url>] [--runs <n>]');
  process.exit(1);
}

const SITE = positionals[0].replace(/\/$/, '');
const API = (options.api ?? SITE).replace(/\/$/, '');
const RUNS = Number(options.runs);
const ITEM_PART = options['item-part'];
const IMAGE = options.image;

const PAGES = [
  '/',
  '/search/manuscripts',
  `/manuscripts/${ITEM_PART}`,
  `/manuscripts/${ITEM_PART}/images/${IMAGE}`,
  '/compare',
  '/lightbox',
  '/login',
];
const HEAVY_API = '/api/v1/symbols_structure/allographs/';
const LIGHT_API = '/api/v1/version/';
const API_PATHS = [
  LIGHT_API,
  '/api/v1/app-settings/',
  '/api/v1/site-labels/',
  '/api/v1/search/item-parts/?limit=20',
  '/api/v1/search/item-parts/facets/',
  `/api/v1/manuscripts/item-parts/${ITEM_PART}/`,
  `/api/v1/manuscripts/graphs/?item_image=${IMAGE}`,
  HEAVY_API,
  `/api/v1/iiif/item-parts/${ITEM_PART}/manifest`,
];
const CLIENTS = [1, 2, 4, 8];

// Kept-alive connections, so the TLS handshake is in the discarded first sample
// and the numbers are the server's time plus one network round trip.
const agents = {
  'http:': new http.Agent({ keepAlive: true }),
  'https:': new https.Agent({ keepAlive: true }),
};

/** One GET: milliseconds to the first byte and to the last, and bytes on the wire. */
function measure(url) {
  return new Promise((resolve, reject) => {
    const { protocol } = new URL(url);
    const start = performance.now();
    const request = (protocol === 'https:' ? https : http).get(
      url,
      { agent: agents[protocol], headers: { 'accept-encoding': 'gzip, br' } },
      (response) => {
        const ttfb = performance.now() - start;
        let bytes = 0;
        response.on('data', (chunk) => (bytes += chunk.length));
        response.on('error', reject);
        response.on('end', () =>
          resolve({
            status: response.statusCode,
            encoding: response.headers['content-encoding'] ?? 'none',
            ttfb,
            total: performance.now() - start,
            bytes,
          })
        );
      }
    );
    request.on('error', reject);
  });
}

function percentile(samples, p) {
  const sorted = samples.toSorted((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.ceil(p * sorted.length) - 1)];
}

async function samplePath(origin, path) {
  const url = `${origin}${path}`;
  await measure(url); // connection and cold caches
  const samples = [];
  for (let i = 0; i < RUNS; i++) samples.push(await measure(url));
  const ttfb = samples.map((sample) => sample.ttfb);
  const last = samples.at(-1);
  return {
    path,
    // More than one value means some samples failed: their times are not comparable.
    status: [...new Set(samples.map((sample) => sample.status))].join(', '),
    ttfbP50: Math.round(percentile(ttfb, 0.5)),
    ttfbP95: Math.round(percentile(ttfb, 0.95)),
    totalP50: Math.round(
      percentile(
        samples.map((sample) => sample.total),
        0.5
      )
    ),
    kB: Number((last.bytes / 1024).toFixed(1)),
    encoding: last.encoding,
  };
}

/**
 * Fires `clients` copies of a heavy request at once, with a trivial request
 * beside them. A server that works in parallel keeps both times flat; one that
 * works through them in turn multiplies them by the number of clients.
 */
async function sampleConcurrency(clients) {
  const heavy = [];
  const light = [];
  const statuses = new Set();
  for (let round = 0; round <= RUNS; round++) {
    const [beside, ...burst] = await Promise.all([
      measure(`${API}${LIGHT_API}`),
      ...Array.from({ length: clients }, () => measure(`${API}${HEAVY_API}`)),
    ]);
    if (round === 0) continue; // opens the connections
    heavy.push(...burst.map((sample) => sample.total));
    light.push(beside.total);
    for (const sample of [beside, ...burst]) statuses.add(sample.status);
  }
  return {
    clients,
    status: [...statuses].join(', '),
    heavyP50: Math.round(percentile(heavy, 0.5)),
    heavyP95: Math.round(percentile(heavy, 0.95)),
    lightP50: Math.round(percentile(light, 0.5)),
    lightP95: Math.round(percentile(light, 0.95)),
  };
}

function printTable(title, headings, rows) {
  console.log(`\n### ${title}\n`);
  console.log(`| ${headings.join(' | ')} |`);
  console.log(`|${headings.map(() => '---').join('|')}|`);
  for (const row of rows) console.log(`| ${Object.values(row).join(' | ')} |`);
}

const report = {
  site: SITE,
  api: API,
  runs: RUNS,
  takenAt: new Date().toISOString(),
  pages: [],
  apiCalls: [],
  concurrency: [],
};
if (options.only !== 'api') {
  for (const path of PAGES) report.pages.push(await samplePath(SITE, path));
}
if (options.only !== 'pages') {
  for (const path of API_PATHS) report.apiCalls.push(await samplePath(API, path));
  for (const clients of CLIENTS) report.concurrency.push(await sampleConcurrency(clients));
}

if (options.json) {
  console.log(JSON.stringify(report, null, 2));
} else {
  const headings = [
    'Path',
    'Status',
    'TTFB p50 (ms)',
    'TTFB p95 (ms)',
    'Total p50 (ms)',
    'kB on the wire',
    'Encoding',
  ];
  console.log(`${SITE}, ${RUNS} runs per path, ${report.takenAt}`);
  if (report.pages.length) printTable('Pages', headings, report.pages);
  if (report.apiCalls.length) printTable('API', headings, report.apiCalls);
  if (report.concurrency.length) {
    printTable(
      `Concurrency: N × ${HEAVY_API}, with one ${LIGHT_API} beside them`,
      ['N', 'Status', 'Heavy p50 (ms)', 'Heavy p95 (ms)', 'Light p50 (ms)', 'Light p95 (ms)'],
      report.concurrency
    );
  }
}
for (const agent of Object.values(agents)) agent.destroy();
