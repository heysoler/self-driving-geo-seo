#!/usr/bin/env node
/**
 * Automated GSC Search Analytics collector & 14-day Watch sync.
 * Reuses $GSC_OAUTH_PATH (default: ./credentials/gsc-oauth.json, same OAuth credentials as inspect-fleet.mjs).
 *
 * Capabilities:
 *   1. Pulls 28d finalized (lag-adjusted by 3d) site totals across all verified GSC properties.
 *   2. Identifies Track 4 Quick Wins (position 4-15, high impressions, low CTR) per active site.
 *   3. Detects cross-site keyword cannibalization (same query >= 50 impr across >= 2 domains).
 *   4. Syncs finalized 7d clicks/impressions for all status=="watch" pages in keyword_desk.json
 *      so watch_guardrail.py --keyword-desk runs 100% automatically without manual CSV exports.
 *
 * Usage:
 *   node packages/gsc-fleet/fetch-gsc-analytics.mjs
 *   node packages/gsc-fleet/fetch-gsc-analytics.mjs --update-desk
 *   node packages/gsc-fleet/fetch-gsc-analytics.mjs --site acme-tools.example
 */

import fs from "node:fs";
import path from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

const OAUTH_PATH = process.env.GSC_OAUTH_PATH || path.resolve("./credentials/gsc-oauth.json");
const DATA_DIR = path.resolve(process.env.SEO_DATA_DIR || "./data");
const DESK_PATH = path.join(DATA_DIR, "keyword_desk.json");
const OUT_DIR = DATA_DIR;
const OUT_JSON = path.join(OUT_DIR, "gsc-analytics-latest.json");
const OUT_MD = path.join(OUT_DIR, "gsc-analytics-latest.md");
const SITES_CONFIG_PATH = process.env.SITES_CONFIG_PATH || path.resolve("./config/sites.config.json");

function loadRetiredDomains() {
  if (!fs.existsSync(SITES_CONFIG_PATH)) return new Set();
  try {
    const cfg = JSON.parse(fs.readFileSync(SITES_CONFIG_PATH, "utf8"));
    return new Set((cfg.retiredDomains || []).map((d) => String(d).toLowerCase()));
  } catch {
    return new Set();
  }
}

const RETIRED_DOMAINS = loadRetiredDomains();

function parseArgs(argv) {
  const opts = {
    days: 28,
    lagDays: 3,
    concurrency: 6,
    siteFilter: null,
    updateDesk: false,
  };
  for (let i = 2; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--days" && argv[i + 1]) opts.days = Number(argv[++i]);
    else if (a === "--lag-days" && argv[i + 1]) opts.lagDays = Number(argv[++i]);
    else if (a === "--concurrency" && argv[i + 1]) opts.concurrency = Number(argv[++i]);
    else if (a === "--site" && argv[i + 1]) opts.siteFilter = argv[++i].toLowerCase();
    else if (a === "--update-desk") opts.updateDesk = true;
  }
  return opts;
}

function isoDateOffset(daysAgo) {
  const d = new Date(Date.now() - daysAgo * 86400_000);
  return d.toISOString().slice(0, 10);
}

async function curlJson(url, { method = "GET", headers = {}, body = null, maxTime = 25 } = {}) {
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

async function getOAuthAccessToken() {
  if (!fs.existsSync(OAUTH_PATH)) {
    throw new Error(`OAuth token file missing: ${OAUTH_PATH}`);
  }
  const cfg = JSON.parse(fs.readFileSync(OAUTH_PATH, "utf8"));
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
    throw new Error(`OAuth refresh failed: ${JSON.stringify(res.data)}`);
  }
  return res.data.access_token;
}

function propertyToDomain(siteUrl) {
  if (siteUrl.startsWith("sc-domain:")) return siteUrl.slice(10).toLowerCase().replace(/^www\./, "");
  try {
    return new URL(siteUrl).hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    return siteUrl.toLowerCase();
  }
}

async function listGscSites(token) {
  const res = await curlJson("https://www.googleapis.com/webmasters/v3/sites", {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (res.status !== 200) throw new Error(`sites.list failed (${res.status})`);
  const entries = (res.data?.siteEntry || []).filter((s) => s.permissionLevel !== "siteUnverifiedUser");
  const byDomain = new Map();
  for (const e of entries) {
    const domain = propertyToDomain(e.siteUrl);
    if (!domain || !domain.includes(".") || RETIRED_DOMAINS.has(domain)) continue;
    const existing = byDomain.get(domain);
    if (!existing || (e.siteUrl.startsWith("sc-domain:") && !existing.siteUrl.startsWith("sc-domain:"))) {
      byDomain.set(domain, { domain, siteUrl: e.siteUrl });
    }
  }
  return [...byDomain.values()].sort((a, b) => a.domain.localeCompare(b.domain));
}

async function querySearchAnalytics(token, siteUrl, payload) {
  const encoded = encodeURIComponent(siteUrl);
  const res = await curlJson(
    `https://www.googleapis.com/webmasters/v3/sites/${encoded}/searchAnalytics/query`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: payload,
    }
  );
  if (res.status !== 200) {
    return { ok: false, status: res.status, error: res.data?.error?.message || `HTTP ${res.status}`, rows: [] };
  }
  return { ok: true, status: 200, rows: res.data?.rows || [] };
}

async function runPool(items, concurrency, fn) {
  let i = 0;
  async function worker() {
    while (i < items.length) {
      const cur = i++;
      await fn(items[cur]);
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, worker));
}

async function syncWatchDesk(token, siteByDomain, lagDays, updateDesk) {
  if (!fs.existsSync(DESK_PATH)) return [];
  const desk = JSON.parse(fs.readFileSync(DESK_PATH, "utf8"));
  const endDate = isoDateOffset(lagDays);
  const startDate7d = isoDateOffset(lagDays + 6);
  const watchUpdates = [];

  for (const [domain, siteCfg] of Object.entries(desk.sites || {})) {
    const gscSite = siteByDomain.get(domain);
    if (!gscSite) continue;
    for (const action of siteCfg.actions || []) {
      if (action.status !== "watch" || !Array.isArray(action.pages) || action.pages.length === 0) continue;
      const shippedDate = action.shipped_at;
      const finalizedDays = shippedDate
        ? Math.max(0, Math.floor((Date.parse(endDate) - Date.parse(shippedDate)) / 86400_000))
        : 0;
      const pageMetrics = {};
      for (const pageUrl of action.pages) {
        const res = await querySearchAnalytics(token, gscSite.siteUrl, {
          startDate: startDate7d,
          endDate,
          dimensions: ["page"],
          dimensionFilterGroups: [
            { filters: [{ dimension: "page", operator: "equals", expression: pageUrl }] },
          ],
          rowLimit: 5,
        });
        const row = res.rows?.[0];
        const relPath = new URL(pageUrl).pathname || "/";
        pageMetrics[relPath] = {
          url: pageUrl,
          clicks_7d: row ? Math.round(row.clicks) : 0,
          impr_7d: row ? Math.round(row.impressions) : 0,
          pos_7d: row ? Number(row.position.toFixed(2)) : null,
          current_window_days: Math.min(7, finalizedDays),
          window_start: startDate7d,
          window_end: endDate,
        };
      }
      if (updateDesk) {
        action.current_7d = {
          synced_at: new Date().toISOString().slice(0, 10),
          window_start: startDate7d,
          window_end: endDate,
          pages: pageMetrics,
        };
      }
      watchUpdates.push({ domain, ref: action.ref, finalizedDays, pages: pageMetrics });
    }
  }

  if (updateDesk && watchUpdates.length > 0) {
    desk.updated_at = new Date().toISOString().slice(0, 10);
    fs.writeFileSync(DESK_PATH, JSON.stringify(desk, null, 2) + "\n");
  }
  return watchUpdates;
}

async function main() {
  const opts = parseArgs(process.argv);
  const token = await getOAuthAccessToken();
  let sites = await listGscSites(token);
  const siteByDomain = new Map(sites.map((s) => [s.domain, s]));
  if (opts.siteFilter) {
    sites = sites.filter((s) => s.domain.includes(opts.siteFilter));
  }

  const endDate = isoDateOffset(opts.lagDays);
  const startDate = isoDateOffset(opts.lagDays + opts.days - 1);

  const siteSummaries = [];
  const quickWins = [];
  const queryToDomains = new Map(); // query -> [{ domain, clicks, impr, pos }]

  await runPool(sites, opts.concurrency, async (site) => {
    const [totalRes, pagesRes, queriesRes] = await Promise.all([
      querySearchAnalytics(token, site.siteUrl, { startDate, endDate }),
      querySearchAnalytics(token, site.siteUrl, {
        startDate,
        endDate,
        dimensions: ["page"],
        rowLimit: 50,
      }),
      querySearchAnalytics(token, site.siteUrl, {
        startDate,
        endDate,
        dimensions: ["query"],
        rowLimit: 50,
      }),
    ]);

    const t = totalRes.rows?.[0] || { clicks: 0, impressions: 0, ctr: 0, position: 0 };
    siteSummaries.push({
      domain: site.domain,
      clicks: Math.round(t.clicks || 0),
      impressions: Math.round(t.impressions || 0),
      ctrPct: Number(((t.ctr || 0) * 100).toFixed(2)),
      position: Number((t.position || 0).toFixed(1)),
      ok: totalRes.ok,
    });

    for (const r of pagesRes.rows || []) {
      const impr = Math.round(r.impressions || 0);
      const clicks = Math.round(r.clicks || 0);
      const pos = Number((r.position || 0).toFixed(2));
      const ctrPct = Number(((r.ctr || 0) * 100).toFixed(2));
      if (impr >= 150 && pos >= 3.5 && pos <= 15.5 && ctrPct < 5.0) {
        quickWins.push({
          domain: site.domain,
          page: r.keys[0],
          clicks,
          impressions: impr,
          ctrPct,
          position: pos,
          opportunityScore: Math.round(impr * (1 - (r.ctr || 0)) / Math.max(1, pos)),
        });
      }
    }

    for (const r of queriesRes.rows || []) {
      const q = (r.keys?.[0] || "").trim().toLowerCase();
      const impr = Math.round(r.impressions || 0);
      if (!q || impr < 50) continue;
      if (!queryToDomains.has(q)) queryToDomains.set(q, []);
      queryToDomains.get(q).push({
        domain: site.domain,
        clicks: Math.round(r.clicks || 0),
        impressions: impr,
        position: Number((r.position || 0).toFixed(1)),
      });
    }
  });

  siteSummaries.sort((a, b) => b.clicks - a.clicks || b.impressions - a.impressions);
  quickWins.sort((a, b) => b.opportunityScore - a.opportunityScore);

  const cannibalization = [...queryToDomains.entries()]
    .filter(([, list]) => list.length >= 2)
    .map(([query, list]) => ({
      query,
      totalImpressions: list.reduce((s, x) => s + x.impressions, 0),
      domains: list.sort((a, b) => b.impressions - a.impressions),
    }))
    .sort((a, b) => b.totalImpressions - a.totalImpressions)
    .slice(0, 30);

  const watchSync = await syncWatchDesk(token, siteByDomain, opts.lagDays, opts.updateDesk);

  const totalClicks = siteSummaries.reduce((s, x) => s + x.clicks, 0);
  const totalImpr = siteSummaries.reduce((s, x) => s + x.impressions, 0);

  const report = {
    generatedAt: new Date().toISOString(),
    window: { startDate, endDate, days: opts.days, lagDays: opts.lagDays },
    totals: {
      sites: siteSummaries.length,
      activeSitesWithClicks: siteSummaries.filter((s) => s.clicks > 0).length,
      clicks: totalClicks,
      impressions: totalImpr,
      blendedCtrPct: totalImpr > 0 ? Number(((totalClicks / totalImpr) * 100).toFixed(2)) : 0,
    },
    siteSummaries,
    quickWins: quickWins.slice(0, 50),
    cannibalization,
    watchSync,
  };

  fs.mkdirSync(OUT_DIR, { recursive: true });
  fs.writeFileSync(OUT_JSON, JSON.stringify(report, null, 2));

  const md = [
    `# 全站矩阵 GSC Search Analytics 自动审计（${startDate} ~ ${endDate}，近 ${opts.days} 天）`,
    ``,
    `- 生成时间：\`${report.generatedAt}\``,
    `- 覆盖站点：**${report.totals.sites} 站**（有点击 **${report.totals.activeSitesWithClicks} 站**）`,
    `- 矩阵总点击：**${totalClicks.toLocaleString("en-US")}** | 总曝光：**${totalImpr.toLocaleString("en-US")}** | 综合 CTR：**${report.totals.blendedCtrPct}%**`,
    ``,
    `## 1. Top 20 流量站点（按点击降序）`,
    ``,
    `| 站点 | 点击 | 曝光 | CTR | 平均排名 |`,
    `|---|---:|---:|---:|---:|`,
    ...siteSummaries.slice(0, 20).map(
      (s) => `| ${s.domain} | ${s.clicks.toLocaleString("en-US")} | ${s.impressions.toLocaleString("en-US")} | ${s.ctrPct}% | ${s.position} |`
    ),
    ``,
    `## 2. Track 4 高 ROI 机会页（Position 4–15，曝光 ≥ 150，CTR < 5%，Top 25）`,
    ``,
    `| 站点 | 页面 | 曝光 | 点击 | CTR | 排名 | 机会分 |`,
    `|---|---|---:|---:|---:|---:|---:|`,
    ...quickWins.slice(0, 25).map(
      (w) => `| ${w.domain} | ${w.page} | ${w.impressions} | ${w.clicks} | ${w.ctrPct}% | ${w.position} | ${w.opportunityScore} |`
    ),
    ``,
    `## 3. 跨站关键词蚕食预警（≥ 2 站同时竞争且曝光 ≥ 50，Top 15）`,
    ``,
    ...(cannibalization.length
      ? [
          `| Query | 总曝光 | 竞争站点分布 |`,
          `|---|---:|---|`,
          ...cannibalization.slice(0, 15).map(
            (c) =>
              `| \`${c.query}\` | ${c.totalImpressions} | ${c.domains.map((d) => `${d.domain}(impr=${d.impressions}, pos=${d.position})`).join(" vs ")} |`
          ),
        ]
      : ["- 暂未检测到显著跨站蚕食。"]),
    ``,
    `## 4. 14 天 Watch 护栏同步（${watchSync.length} 批次）`,
    ``,
    ...(watchSync.length
      ? watchSync.map(
          (w) =>
            `- **${w.ref}** (${w.domain}, finalized=${w.finalizedDays}d): ` +
            Object.entries(w.pages)
              .map(([p, m]) => `\`${p}\` (${m.clicks_7d} clicks / ${m.impr_7d} impr / pos ${m.pos_7d ?? "—"})`)
              .join("; ")
        )
      : ["- 无活跃 Watch 批次。"]),
    ``,
  ].join("\n");

  fs.writeFileSync(OUT_MD, md);
  console.log(`Saved: ${OUT_MD}`);
  console.log(JSON.stringify(report.totals, null, 2));
}

main().catch((err) => {
  console.error("[fetch-gsc-analytics] Fatal:", err.message || err);
  process.exit(1);
});
