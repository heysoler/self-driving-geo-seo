#!/usr/bin/env node
/**
 * Full & Incremental GSC URL Inspection Monitor for all accessible properties.
 *
 * Auth priority:
 *   1. OAuth token file ($GSC_OAUTH_PATH, default: ./credentials/gsc-oauth.json) — 1 login unlocks ALL sites
 *   2. Service Account JSON ($GSC_SA_PATH, default: ./credentials/gsc-service-account.json) — unlocks sites where SA is added
 *
 * Usage:
 *   node packages/gsc-fleet/inspect-fleet.mjs --mode full --max-urls 2000
 *   node packages/gsc-fleet/inspect-fleet.mjs --mode incremental --stale-days 14
 *   node packages/gsc-fleet/inspect-fleet.mjs --site acme-tools.example --mode full
 */

import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import crypto from "node:crypto";
import { execFile } from "node:child_process";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

const DATA_DIR = path.resolve(process.env.SEO_DATA_DIR || "./data");
const STATE_DIR = path.join(DATA_DIR, "gsc-inspect-state");
const REPORTS_DIR = path.join(DATA_DIR, "gsc-inspect-reports");
const BASELINE_PATH = path.join(STATE_DIR, "baseline.json");
const OAUTH_PATH =
  process.env.GSC_OAUTH_PATH || path.resolve("./credentials/gsc-oauth.json");
const SA_PATH =
  process.env.GSC_SA_PATH || path.resolve("./credentials/gsc-service-account.json");

const GOOGLEBOT_UA =
  "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)";

function parseArgs(argv) {
  const opts = {
    mode: "incremental", // full | incremental
    maxUrls: 2000,
    staleDays: 14,
    concurrency: 4,
    siteConcurrency: 8,
    siteFilter: null,
    includeOverLimit: false,
  };
  for (let i = 2; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--mode" && argv[i + 1]) opts.mode = argv[++i];
    else if (a === "--max-urls" && argv[i + 1]) opts.maxUrls = Number(argv[++i]);
    else if (a === "--stale-days" && argv[i + 1]) opts.staleDays = Number(argv[++i]);
    else if (a === "--concurrency" && argv[i + 1]) opts.concurrency = Number(argv[++i]);
    else if (a === "--site-concurrency" && argv[i + 1]) opts.siteConcurrency = Number(argv[++i]);
    else if (a === "--site" && argv[i + 1]) opts.siteFilter = argv[++i].toLowerCase();
    else if (a === "--include-over-limit") opts.includeOverLimit = true;
  }
  return opts;
}

async function curlJson(url, { method = "GET", headers = {}, body = null, maxTime = 20 } = {}) {
  const args = ["-sS", "--max-time", String(maxTime), "-X", method];
  for (const [k, v] of Object.entries(headers)) {
    args.push("-H", `${k}: ${v}`);
  }
  if (body !== null) {
    args.push("-d", typeof body === "string" ? body : JSON.stringify(body));
  }
  args.push("-w", "\n__HTTP_CODE__:%{http_code}", url);

  const { stdout } = await execFileAsync("curl", args, {
    maxBuffer: 20 * 1024 * 1024,
    timeout: (maxTime + 5) * 1000,
  });
  const marker = "\n__HTTP_CODE__:";
  const idx = stdout.lastIndexOf(marker);
  const raw = idx >= 0 ? stdout.slice(0, idx) : stdout;
  const status = idx >= 0 ? Number(stdout.slice(idx + marker.length).trim()) : 0;
  let data = null;
  try {
    data = JSON.parse(raw);
  } catch {
    data = { raw: raw.slice(0, 500) };
  }
  return { status, data };
}

async function curlBuffer(url, maxTime = 15) {
  const { stdout } = await execFileAsync(
    "curl",
    ["-sS", "-L", "--max-time", String(maxTime), "-A", GOOGLEBOT_UA, url],
    { encoding: "buffer", maxBuffer: 50 * 1024 * 1024, timeout: (maxTime + 5) * 1000 }
  );
  return stdout;
}

class AuthProvider {
  constructor() {
    this.token = null;
    this.expiresAt = 0;
    this.mode = null;
  }

  async getAccessToken() {
    const now = Math.floor(Date.now() / 1000);
    if (this.token && now < this.expiresAt - 120) return this.token;

    if (fs.existsSync(OAUTH_PATH)) {
      const cfg = JSON.parse(fs.readFileSync(OAUTH_PATH, "utf8"));
      if (cfg.client_id && cfg.client_secret && cfg.refresh_token) {
        this.mode = "oauth";
        const body = new URLSearchParams({
          client_id: cfg.client_id,
          client_secret: cfg.client_secret,
          refresh_token: cfg.refresh_token,
          grant_type: "refresh_token",
        }).toString();
        const res = await curlJson("https://oauth2.googleapis.com/token", {
          method: "POST",
          headers: { "Content-Type": "application/x-www-form-urlencoded" },
          body,
        });
        if (!res.data?.access_token) {
          throw new Error(`OAuth token refresh failed: ${JSON.stringify(res.data)}`);
        }
        this.token = res.data.access_token;
        this.expiresAt = now + (Number(res.data.expires_in) || 3600);
        return this.token;
      }
    }

    if (fs.existsSync(SA_PATH)) {
      const sa = JSON.parse(fs.readFileSync(SA_PATH, "utf8"));
      this.mode = `service_account (${sa.client_email})`;
      const header = Buffer.from(JSON.stringify({ alg: "RS256", typ: "JWT" })).toString("base64url");
      const claim = Buffer.from(
        JSON.stringify({
          iss: sa.client_email,
          scope: "https://www.googleapis.com/auth/webmasters.readonly",
          aud: sa.token_uri,
          exp: now + 3600,
          iat: now,
        })
      ).toString("base64url");
      const signer = crypto.createSign("RSA-SHA256");
      signer.update(`${header}.${claim}`);
      const jwt = `${header}.${claim}.${signer.sign(sa.private_key, "base64url")}`;
      const res = await curlJson(sa.token_uri, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: `grant_type=urn:ietf:params:oauth:grant-type:jwt-bearer&assertion=${jwt}`,
      });
      if (!res.data?.access_token) {
        throw new Error(`Service account token failed: ${JSON.stringify(res.data)}`);
      }
      this.token = res.data.access_token;
      this.expiresAt = now + (Number(res.data.expires_in) || 3600);
      return this.token;
    }

    throw new Error(`No credentials found at ${OAUTH_PATH} or ${SA_PATH}`);
  }
}

function propertyToDomain(siteUrl) {
  if (siteUrl.startsWith("sc-domain:")) return siteUrl.slice(10).toLowerCase().replace(/^www\./, "");
  try {
    return new URL(siteUrl).hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    return siteUrl.toLowerCase();
  }
}

async function listGscSites(auth) {
  const token = await auth.getAccessToken();
  const res = await curlJson("https://www.googleapis.com/webmasters/v3/sites", {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (res.status !== 200) {
    throw new Error(`sites.list failed (${res.status}): ${JSON.stringify(res.data)}`);
  }
  const entries = (res.data?.siteEntry || []).filter(
    (s) => s.permissionLevel !== "siteUnverifiedUser"
  );
  // Deduplicate by domain, preferring sc-domain: over URL-prefix
  const byDomain = new Map();
  for (const e of entries) {
    const domain = propertyToDomain(e.siteUrl);
    if (!domain || !domain.includes(".")) continue;
    const existing = byDomain.get(domain);
    if (
      !existing ||
      (e.siteUrl.startsWith("sc-domain:") && !existing.siteUrl.startsWith("sc-domain:"))
    ) {
      byDomain.set(domain, { domain, siteUrl: e.siteUrl, permissionLevel: e.permissionLevel });
    }
  }
  return [...byDomain.values()].sort((a, b) => a.domain.localeCompare(b.domain));
}

async function fetchSitemapUrls(domain, siteUrl) {
  const baseOrigin = siteUrl.startsWith("http")
    ? new URL(siteUrl).origin
    : `https://${domain}`;

  // Check robots.txt for Sitemap lines first
  let sitemapCandidates = [];
  try {
    const robotsTxt = (await curlBuffer(`${baseOrigin}/robots.txt`, 10)).toString("utf8");
    for (const line of robotsTxt.split(/\r?\n/)) {
      const m = line.match(/^sitemap:\s*(\S+)/i);
      if (m) sitemapCandidates.push(m[1].trim());
    }
  } catch {}
  if (sitemapCandidates.length === 0) {
    sitemapCandidates = [`${baseOrigin}/sitemap.xml`];
  }

  const urls = new Map(); // url -> { url, lastmod }
  const visited = new Set();

  async function walk(smUrl, depth = 0) {
    if (depth > 2 || visited.has(smUrl)) return;
    visited.add(smUrl);
    let buf;
    try {
      buf = await curlBuffer(smUrl, 15);
    } catch {
      return;
    }
    if (smUrl.endsWith(".gz") || (buf[0] === 0x1f && buf[1] === 0x8b)) {
      try {
        buf = zlib.gunzipSync(buf);
      } catch {
        return;
      }
    }
    const xml = buf.toString("utf8");
    if (/<sitemapindex\b/i.test(xml)) {
      const children = [...xml.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/gi)].map((m) => m[1]);
      for (const c of children) await walk(c, depth + 1);
      return;
    }
    const urlBlocks = xml.match(/<url\b[\s\S]*?<\/url>/gi) || [];
    if (urlBlocks.length > 0) {
      for (const blk of urlBlocks) {
        const loc = (blk.match(/<loc>\s*([^<\s]+)\s*<\/loc>/i) || [])[1];
        if (!loc) continue;
        const lastmod = (blk.match(/<lastmod>\s*([^<\s]+)\s*<\/lastmod>/i) || [])[1] || null;
        urls.set(loc, { url: loc, lastmod });
      }
    } else {
      for (const m of xml.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/gi)) {
        urls.set(m[1], { url: m[1], lastmod: null });
      }
    }
  }

  for (const sm of sitemapCandidates) {
    await walk(sm);
  }
  return [...urls.values()];
}

async function inspectUrl(auth, siteUrl, inspectionUrl, attempt = 0) {
  const token = await auth.getAccessToken();
  let res;
  try {
    res = await curlJson(
      "https://searchconsole.googleapis.com/v1/urlInspection/index:inspect",
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: { inspectionUrl, siteUrl },
        maxTime: 25,
      }
    );
  } catch (err) {
    if (attempt < 3) {
      const delayMs = (attempt + 1) * 2000;
      await new Promise((r) => setTimeout(r, delayMs));
      return inspectUrl(auth, siteUrl, inspectionUrl, attempt + 1);
    }
    return {
      ok: false,
      httpStatus: 0,
      error: String(err?.message || err).slice(0, 200),
      checkedAt: new Date().toISOString(),
    };
  }
  if ((res.status === 429 || res.status >= 500 || res.status === 0) && attempt < 3) {
    const delayMs = (attempt + 1) * 2000;
    await new Promise((r) => setTimeout(r, delayMs));
    return inspectUrl(auth, siteUrl, inspectionUrl, attempt + 1);
  }
  if (res.status !== 200) {
    return {
      ok: false,
      httpStatus: res.status,
      error: res.data?.error?.message || JSON.stringify(res.data).slice(0, 200),
      checkedAt: new Date().toISOString(),
    };
  }
  const idx = res.data?.inspectionResult?.indexStatusResult || {};
  return {
    ok: true,
    verdict: idx.verdict || "UNKNOWN",
    coverageState: idx.coverageState || "UNKNOWN",
    robotsTxtState: idx.robotsTxtState || null,
    indexingState: idx.indexingState || null,
    pageFetchState: idx.pageFetchState || null,
    lastCrawlTime: idx.lastCrawlTime || null,
    googleCanonical: idx.googleCanonical || null,
    userCanonical: idx.userCanonical || null,
    crawledAs: idx.crawledAs || null,
    referringUrls: Array.isArray(idx.referringUrls) ? idx.referringUrls.slice(0, 5) : [],
    checkedAt: new Date().toISOString(),
  };
}

async function runPool(items, concurrency, fn) {
  let i = 0;
  async function worker() {
    while (i < items.length) {
      const idx = i++;
      await fn(items[idx], idx);
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, worker));
}

function loadBaseline() {
  if (fs.existsSync(BASELINE_PATH)) {
    return JSON.parse(fs.readFileSync(BASELINE_PATH, "utf8"));
  }
  return { updatedAt: null, sites: {} };
}

function saveBaseline(baseline) {
  fs.mkdirSync(STATE_DIR, { recursive: true });
  baseline.updatedAt = new Date().toISOString();
  fs.writeFileSync(BASELINE_PATH, JSON.stringify(baseline, null, 2));
}

function needsInspection(prev, entry, mode, staleMs) {
  if (mode === "full") return true;
  if (!prev || !prev.ok) return true;
  // Always re-check non-PASS or canonical mismatches in incremental mode
  if (prev.verdict !== "PASS") return true;
  if (prev.googleCanonical && prev.userCanonical && prev.googleCanonical !== prev.userCanonical) {
    return true;
  }
  // Re-check if sitemap lastmod changed
  if (entry.lastmod && prev.lastmod && entry.lastmod !== prev.lastmod) return true;
  // Re-check if older than staleDays
  const age = Date.now() - Date.parse(prev.checkedAt || 0);
  if (!Number.isFinite(age) || age > staleMs) return true;
  return false;
}

function generateReport(baseline) {
  fs.mkdirSync(REPORTS_DIR, { recursive: true });
  const siteRows = [];
  const reasonTotals = new Map();
  const problemDetails = [];

  for (const [domain, sdata] of Object.entries(baseline.sites)) {
    if (sdata.skippedReason) {
      siteRows.push({
        domain,
        total: sdata.sitemapCount || 0,
        indexed: null,
        notIndexed: null,
        rate: -1,
        note: sdata.skippedReason,
      });
      continue;
    }
    const entries = Object.entries(sdata.urls || {});
    let indexed = 0;
    let notIndexed = 0;
    const siteReasons = new Map();
    const nonPassUrls = [];
    const canonMismatches = [];

    for (const [url, info] of entries) {
      if (!info.ok) {
        notIndexed++;
        const key = `API_ERROR(${info.httpStatus})`;
        siteReasons.set(key, (siteReasons.get(key) || 0) + 1);
        reasonTotals.set(key, (reasonTotals.get(key) || 0) + 1);
        continue;
      }
      if (info.verdict === "PASS") {
        indexed++;
        if (
          info.googleCanonical &&
          info.userCanonical &&
          info.googleCanonical.replace(/\/$/, "") !== info.userCanonical.replace(/\/$/, "")
        ) {
          canonMismatches.push({ url, user: info.userCanonical, google: info.googleCanonical });
        }
      } else {
        notIndexed++;
        const reason = info.coverageState || info.verdict || "UNKNOWN";
        siteReasons.set(reason, (siteReasons.get(reason) || 0) + 1);
        reasonTotals.set(reason, (reasonTotals.get(reason) || 0) + 1);
        nonPassUrls.push({ url, reason, lastCrawlTime: info.lastCrawlTime, pageFetchState: info.pageFetchState });
      }
    }

    const total = entries.length;
    const rate = total > 0 ? (indexed / total) * 100 : 0;
    const topReason = [...siteReasons.entries()].sort((a, b) => b[1] - a[1])[0];
    siteRows.push({
      domain,
      total,
      indexed,
      notIndexed,
      rate,
      note: topReason ? `${topReason[0]} (${topReason[1]})` : "All indexed",
    });

    if (nonPassUrls.length > 0 || canonMismatches.length > 0) {
      problemDetails.push({
        domain,
        total,
        indexed,
        notIndexed,
        rate,
        siteReasons: [...siteReasons.entries()].sort((a, b) => b[1] - a[1]),
        nonPassUrls,
        canonMismatches,
      });
    }
  }

  siteRows.sort((a, b) => a.rate - b.rate);
  problemDetails.sort((a, b) => b.notIndexed - a.notIndexed);

  const lines = [
    `# GSC 全站 Sitemap 收录基线巡检报告`,
    ``,
    `- 生成时间：${new Date().toISOString()}`,
    `- 覆盖站点数：${siteRows.length}`,
    ``,
    `## 一、全局未收录原因汇总`,
    ``,
    `| 原因 (coverageState) | 页面数 |`,
    `| --- | ---: |`,
    ...[...reasonTotals.entries()]
      .sort((a, b) => b[1] - a[1])
      .map(([k, v]) => `| ${k} | ${v} |`),
    ``,
    `## 二、分站点收录率总表（按收录率从低到高排序）`,
    ``,
    `| 站点 | Sitemap 页数 | 已收录 | 未收录 | 收录率 | 主要问题 |`,
    `| --- | ---: | ---: | ---: | ---: | --- |`,
    ...siteRows.map((r) =>
      r.rate < 0
        ? `| ${r.domain} | ${r.total} | — | — | — | ${r.note} |`
        : `| ${r.domain} | ${r.total} | ${r.indexed} | ${r.notIndexed} | ${r.rate.toFixed(1)}% | ${r.note} |`
    ),
    ``,
    `## 三、重点问题站点明细（按未收录页数降序）`,
    ``,
  ];

  for (const p of problemDetails) {
    lines.push(`### ${p.domain}（已收录 ${p.indexed}/${p.total}，收录率 ${p.rate.toFixed(1)}%）`);
    lines.push(
      `- 原因分布：` + p.siteReasons.map(([r, c]) => `${r} (${c})`).join(" · ")
    );
    if (p.canonMismatches.length > 0) {
      lines.push(`- 规范页冲突 (${p.canonMismatches.length})：`);
      for (const cm of p.canonMismatches.slice(0, 10)) {
        lines.push(`  - ${cm.url} → Google 选定 \`${cm.google}\``);
      }
    }
    const sample = p.nonPassUrls.slice(0, 15);
    if (sample.length > 0) {
      lines.push(`- 未收录样本 URL（前 ${sample.length}/${p.nonPassUrls.length}）：`);
      for (const u of sample) {
        lines.push(`  - \`${u.reason}\` — ${u.url}${u.lastCrawlTime ? ` (抓取: ${u.lastCrawlTime.slice(0, 10)})` : ""}`);
      }
    }
    lines.push("");
  }

  const mdPath = path.join(REPORTS_DIR, "latest-indexing-report.md");
  fs.writeFileSync(mdPath, lines.join("\n"));
  return mdPath;
}

async function main() {
  const opts = parseArgs(process.argv);
  const auth = new AuthProvider();
  await auth.getAccessToken();
  console.log(`Authenticated via: ${auth.mode}`);

  let sites = await listGscSites(auth);
  if (opts.siteFilter) {
    sites = sites.filter((s) => s.domain.includes(opts.siteFilter));
  }
  console.log(`Accessible verified GSC sites: ${sites.length}`);

  const baseline = loadBaseline();
  delete baseline.sites[""];
  const staleMs = opts.staleDays * 24 * 3600 * 1000;

  let totalInspectedThisRun = 0;
  let sitesDone = 0;

  await runPool(sites, opts.siteConcurrency, async (site) => {
    const smEntries = await fetchSitemapUrls(site.domain, site.siteUrl);
    if (smEntries.length === 0) {
      sitesDone++;
      console.log(`[${sitesDone}/${sites.length}] [SKIP] ${site.domain}: 0 sitemap URLs`);
      baseline.sites[site.domain] = {
        siteUrl: site.siteUrl,
        sitemapCount: 0,
        skippedReason: "Sitemap unreachable or empty",
        urls: baseline.sites[site.domain]?.urls || {},
      };
      saveBaseline(baseline);
      return;
    }

    if (!opts.includeOverLimit && smEntries.length > opts.maxUrls) {
      sitesDone++;
      console.log(`[${sitesDone}/${sites.length}] [SKIP] ${site.domain}: ${smEntries.length} URLs > max ${opts.maxUrls}`);
      baseline.sites[site.domain] = {
        siteUrl: site.siteUrl,
        sitemapCount: smEntries.length,
        skippedReason: `Skipped (${smEntries.length} URLs > ${opts.maxUrls} daily quota)`,
        urls: baseline.sites[site.domain]?.urls || {},
      };
      saveBaseline(baseline);
      return;
    }

    const prevSite = baseline.sites[site.domain] || { siteUrl: site.siteUrl, urls: {} };
    const nextUrls = {};
    const unchecked = [];
    const staleOrErr = [];

    for (const entry of smEntries) {
      const prev = prevSite.urls?.[entry.url];
      if (!prev) {
        unchecked.push(entry);
      } else if (needsInspection(prev, entry, opts.mode, staleMs)) {
        nextUrls[entry.url] = prev;
        staleOrErr.push(entry);
      } else {
        nextUrls[entry.url] = prev;
      }
    }

    // Prioritize high-value URLs (homepage, shallow paths, recent lastmod) first among unchecked,
    // then stale/error URLs; cap per-run inspections per property to opts.maxUrls so >2,000-URL
    // sites complete safely over multiple days.
    const urlPriority = (entry) => {
      try {
        const p = new URL(entry.url).pathname;
        const depth = p.split("/").filter(Boolean).length;
        const hasRecentLastmod = entry.lastmod ? -1 : 0;
        const isErrorPrev = prevSite.urls?.[entry.url]?.verdict && prevSite.urls[entry.url].verdict !== "PASS" ? -2 : 0;
        return isErrorPrev * 10 + depth + hasRecentLastmod;
      } catch {
        return 50;
      }
    };
    unchecked.sort((a, b) => urlPriority(a) - urlPriority(b));
    staleOrErr.sort((a, b) => urlPriority(a) - urlPriority(b));
    const allDue = [...unchecked, ...staleOrErr];
    const toCheck = opts.includeOverLimit ? allDue.slice(0, opts.maxUrls) : allDue;
    let siteChecked = 0;
    let quotaHit = false;

    await runPool(toCheck, opts.concurrency, async (entry) => {
      if (quotaHit) return;
      const res = await inspectUrl(auth, site.siteUrl, entry.url);
      if (!res.ok && res.httpStatus === 429) {
        quotaHit = true;
        return;
      }
      nextUrls[entry.url] = { ...res, lastmod: entry.lastmod };
      totalInspectedThisRun++;
      siteChecked++;
      if (siteChecked % 250 === 0) {
        baseline.sites[site.domain] = {
          siteUrl: site.siteUrl,
          sitemapCount: smEntries.length,
          lastRunAt: new Date().toISOString(),
          urls: nextUrls,
        };
        saveBaseline(baseline);
      }
    });

    const passCount = Object.values(nextUrls).filter((u) => u.ok && u.verdict === "PASS").length;
    const inspectedTotal = Object.keys(nextUrls).length;
    baseline.sites[site.domain] = {
      siteUrl: site.siteUrl,
      sitemapCount: smEntries.length,
      lastRunAt: new Date().toISOString(),
      urls: nextUrls,
    };
    saveBaseline(baseline);
    sitesDone++;
    console.log(
      `[${sitesDone}/${sites.length}] [DONE] ${site.domain}: ${passCount}/${inspectedTotal} indexed (sitemap=${smEntries.length}, checked ${siteChecked}/${allDue.length} due${quotaHit ? ", stopped on 429 quota" : ""})`
    );
  });

  const reportPath = generateReport(baseline);
  console.log(`\nDONE! Inspected ${totalInspectedThisRun} URLs this run.`);
  console.log(`Baseline: ${BASELINE_PATH}`);
  console.log(`Report:   ${reportPath}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
