#!/usr/bin/env node
/**
 * Fleet IndexNow pusher (Bing / api.indexnow.org + Yandex) — concurrent & incremental.
 *
 * Modes:
 *   node push-all.mjs            # Incremental: only push new or lastmod-changed URLs (prevents 403 throttling)
 *   node push-all.mjs --full     # Force full sitemap push
 *   node push-all.mjs --dry-run  # Verify keys & compute delta without POSTing
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

const SITES_CONFIG_PATH = process.env.SITES_CONFIG_PATH || path.resolve('./config/sites.config.json');
const DATA_DIR = path.resolve(process.env.SEO_DATA_DIR || './data');
const STATE_PATH = path.join(DATA_DIR, 'indexnow-pushed-state.json');
const REPORT_PATH = path.join(DATA_DIR, 'indexnow-last-run-report.json');

function loadSitesConfig() {
  if (!fs.existsSync(SITES_CONFIG_PATH)) {
    console.error(`Missing sites config at ${SITES_CONFIG_PATH}. Copy config/sites.config.example.json to config/sites.config.json first.`);
    process.exit(1);
  }
  return JSON.parse(fs.readFileSync(SITES_CONFIG_PATH, 'utf8'));
}

const SITES_CFG = loadSitesConfig();
const DEFAULT_KEY = process.env.INDEXNOW_KEY || SITES_CFG.defaultIndexNowKey || '';
const CUSTOM_KEY_PATHS = Object.fromEntries(
  (SITES_CFG.sites || [])
    .filter((s) => s.domain && s.indexnowKeyPath)
    .map((s) => [String(s.domain).toLowerCase(), s.indexnowKeyPath])
);
const RETIRED_DOMAINS = new Set((SITES_CFG.retiredDomains || []).map((d) => String(d).toLowerCase()));

if (!DEFAULT_KEY && Object.keys(CUSTOM_KEY_PATHS).length === 0) {
  console.error('Set INDEXNOW_KEY in your environment or defaultIndexNowKey in config/sites.config.json.');
  process.exit(1);
}

const FORCE_FULL = process.argv.includes('--full');
const DRY_RUN = process.argv.includes('--dry-run');
const CONCURRENCY = 8;

async function curlGet(url, maxTime = 12) {
  const { stdout } = await execFileAsync('curl', ['-fsSL', '--max-time', String(maxTime), url], {
    encoding: 'utf8',
    maxBuffer: 30 * 1024 * 1024,
    timeout: (maxTime + 3) * 1000,
  });
  return stdout;
}

async function curlPostJson(url, payload, maxTime = 20) {
  const { spawn } = await import('node:child_process');
  return new Promise((resolve, reject) => {
    const child = spawn(
      'curl',
      [
        '-sS',
        '--http1.1',
        '--max-time',
        String(maxTime),
        '-w',
        '\n__HTTP__:%{http_code}',
        '-X',
        'POST',
        url,
        '-H',
        'Content-Type: application/json; charset=utf-8',
        '--data-binary',
        '@-',
      ],
      { stdio: ['pipe', 'pipe', 'pipe'] }
    );
    let stdout = '';
    let stderr = '';
    const timer = setTimeout(() => {
      child.kill('SIGKILL');
      reject(new Error(`POST timeout after ${maxTime}s`));
    }, (maxTime + 3) * 1000);
    child.stdout.on('data', (d) => { stdout += d.toString(); });
    child.stderr.on('data', (d) => { stderr += d.toString(); });
    child.on('error', (err) => { clearTimeout(timer); reject(err); });
    child.on('close', () => {
      clearTimeout(timer);
      const idx = stdout.lastIndexOf('\n__HTTP__:');
      const body = idx >= 0 ? stdout.slice(0, idx).trim() : stdout.trim();
      const status = idx >= 0 ? Number(stdout.slice(idx + 10).trim()) : 0;
      resolve({ status, body, stderr: stderr.trim() });
    });
    child.stdin.end(JSON.stringify(payload));
  });
}

function parseSitemapEntries(xml, domain) {
  const map = new Map();
  const urlBlocks = xml.match(/<url\b[\s\S]*?<\/url>/gi) || [];
  if (urlBlocks.length > 0) {
    for (const blk of urlBlocks) {
      const loc = (blk.match(/<loc>\s*([^<\s]+)\s*<\/loc>/i) || [])[1];
      if (!loc || !loc.startsWith(`https://${domain}`)) continue;
      const lastmod = (blk.match(/<lastmod>\s*([^<\s]+)\s*<\/lastmod>/i) || [])[1] || '';
      map.set(loc, lastmod);
    }
  } else {
    for (const m of xml.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/gi)) {
      const u = m[1].trim();
      if (u.startsWith(`https://${domain}`)) map.set(u, '');
    }
  }
  return map;
}

async function extractUrlsFromSitemap(domain) {
  const xml = await curlGet(`https://${domain}/sitemap.xml`, 12);
  const entries = new Map();
  const isIndex = /<sitemapindex[\s>]/i.test(xml);
  if (isIndex) {
    const childSitemaps = Array.from(xml.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/gi)).map(
      (m) => m[1].trim()
    );
    await Promise.all(
      childSitemaps.slice(0, 15).map(async (child) => {
        try {
          const cXml = await curlGet(child, 12);
          for (const [u, lm] of parseSitemapEntries(cXml, domain)) {
            entries.set(u, lm);
          }
        } catch {
          // skip unreachable child sitemap
        }
      })
    );
  } else {
    for (const [u, lm] of parseSitemapEntries(xml, domain)) {
      entries.set(u, lm);
    }
  }
  return entries;
}

function loadUnifiedDomains() {
  const domains = new Set();
  for (const s of SITES_CFG.sites || []) {
    if (s?.active === false) continue;
    if (s?.domain) domains.add(String(s.domain).toLowerCase().replace(/^https?:\/\//, '').replace(/\/.*$/, ''));
  }
  for (const r of RETIRED_DOMAINS) domains.delete(r);
  return Array.from(domains).sort();
}

function loadState() {
  if (fs.existsSync(STATE_PATH)) {
    try {
      return JSON.parse(fs.readFileSync(STATE_PATH, 'utf8'));
    } catch {
      return { updatedAt: null, sites: {} };
    }
  }
  return { updatedAt: null, sites: {} };
}

async function runPool(items, concurrency, fn) {
  const out = new Array(items.length);
  let i = 0;
  async function worker() {
    while (i < items.length) {
      const cur = i++;
      out[cur] = await fn(items[cur]);
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, worker));
  return out;
}

async function main() {
  const domains = loadUnifiedDomains();
  const state = loadState();

  const results = await runPool(domains, CONCURRENCY, async (domain) => {
    const keyPath = CUSTOM_KEY_PATHS[domain] || `${DEFAULT_KEY}.txt`;
    const keyLocation = `https://${domain}/${keyPath}`;
    const row = {
      domain,
      keyLocation,
      keyVerified: false,
      sitemapUrlCount: 0,
      urlCount: 0,
      indexnowOrgStatus: null,
      yandexStatus: null,
      skippedUnchanged: false,
      error: null,
    };
    try {
      const key = (await curlGet(keyLocation, 10)).trim();
      if (!key || key.length < 8 || /<html/i.test(key)) {
        row.error = 'Key file invalid or missing';
        return row;
      }
      row.keyVerified = true;

      let entries = new Map();
      try {
        entries = await extractUrlsFromSitemap(domain);
      } catch (e) {
        entries.set(`https://${domain}/`, '');
        row.error = `sitemap fallback to homepage (${e.message.slice(0, 60)})`;
      }
      if (entries.size === 0) entries.set(`https://${domain}/`, '');
      row.sitemapUrlCount = entries.size;

      const prevSiteUrls = state.sites[domain] || {};
      const urlsToPush = [];
      for (const [u, lm] of entries.entries()) {
        if (FORCE_FULL || !(u in prevSiteUrls) || (lm && prevSiteUrls[u] !== lm)) {
          urlsToPush.push(u);
        }
      }
      row.urlCount = urlsToPush.length;

      if (urlsToPush.length === 0) {
        row.skippedUnchanged = true;
        row.indexnowOrgStatus = 200;
        row.yandexStatus = 200;
        return row;
      }

      if (DRY_RUN) {
        row.indexnowOrgStatus = 200;
        row.yandexStatus = 200;
        return row;
      }

      const payload = {
        host: domain,
        key,
        keyLocation,
        urlList: urlsToPush.slice(0, 10000),
      };

      let orgOk = true;
      let lastOrgStatus = 202;
      for (let i = 0; i < Math.min(urlsToPush.length, 10000); i += 100) {
        const chunkPayload = {
          host: domain,
          key,
          keyLocation,
          urlList: urlsToPush.slice(i, i + 100),
        };
        const rOrg = await curlPostJson('https://api.indexnow.org/IndexNow', chunkPayload);
        lastOrgStatus = rOrg.status;
        if (rOrg.status !== 200 && rOrg.status !== 202) {
          orgOk = false;
        }
      }
      row.indexnowOrgStatus = orgOk ? 202 : lastOrgStatus;

      const rYandex = await curlPostJson('https://yandex.com/indexnow', payload);
      row.yandexStatus = rYandex.status;

      if (row.indexnowOrgStatus === 200 || row.indexnowOrgStatus === 202 || row.yandexStatus === 200 || row.yandexStatus === 202) {
        const nextMap = { ...prevSiteUrls };
        for (const u of urlsToPush) {
          nextMap[u] = entries.get(u) || '';
        }
        state.sites[domain] = nextMap;
      }
    } catch (e) {
      row.error = e.message.slice(0, 140);
    }
    return row;
  });

  if (!DRY_RUN) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    state.updatedAt = new Date().toISOString();
    fs.writeFileSync(STATE_PATH, JSON.stringify(state, null, 2));
    fs.writeFileSync(REPORT_PATH, JSON.stringify(results, null, 2));
  }

  const summary = {
    mode: FORCE_FULL ? 'full' : DRY_RUN ? 'dry-run' : 'incremental',
    totalSites: results.length,
    keyVerified: results.filter((r) => r.keyVerified).length,
    skippedUnchanged: results.filter((r) => r.skippedUnchanged).length,
    indexnowOrgOk: results.filter(
      (r) => r.indexnowOrgStatus === 200 || r.indexnowOrgStatus === 202
    ).length,
    yandexOk: results.filter(
      (r) => r.yandexStatus === 200 || r.yandexStatus === 202
    ).length,
    totalUrlsPushed: results.reduce((sum, r) => sum + (r.keyVerified && !r.skippedUnchanged ? r.urlCount : 0), 0),
    skippedOrFailed: results
      .filter(
        (r) =>
          !r.keyVerified ||
          (r.indexnowOrgStatus !== 200 && r.indexnowOrgStatus !== 202)
      )
      .map((r) => ({
        domain: r.domain,
        org: r.indexnowOrgStatus,
        yandex: r.yandexStatus,
        error: r.error,
      })),
  };
  console.log('\n=== INDEXNOW FLEET SUMMARY ===');
  console.log(JSON.stringify(summary, null, 2));
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
