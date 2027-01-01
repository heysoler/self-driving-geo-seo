#!/usr/bin/env node
/**
 * Live GEO Readiness Audit across all active sites in config/sites.config.json.
 * Probes directly from this host by default; pass --ssh-host <alias> (or set
 * GEO_AUDIT_SSH_HOST) to run HTTP probes from a remote server.
 *
 * Checks (without executing JS):
 *  1. Live /robots.txt (Cloudflare Managed block detection, AI bot rules)
 *  2. Edge crawlability with GPTBot and CCBot User-Agents (403/429/Challenge + network errors)
 *  3. Live / and /pricing bare-HTML extraction (H1, first paragraph, price visibility, <table> plain-text pricing)
 *  4. Live /llms.txt and /llms-full.txt status (rejecting HTML soft-404s)
 *  5. Optional local repo check for comparison/best-of pages (Top-10 self-ranking risk)
 */

import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";

const SITES_CONFIG_PATH = process.env.SITES_CONFIG_PATH || path.resolve("./config/sites.config.json");
const DATA_DIR = path.resolve(process.env.SEO_DATA_DIR || "./data");
const OUT_DIR = path.join(DATA_DIR, "geo-audit");
const STAMP = new Date().toISOString().slice(0, 10).replace(/-/g, "");
const OUT_JSON = path.join(OUT_DIR, `geo-audit-${STAMP}.json`);
const OUT_MD = path.join(OUT_DIR, `geo-audit-${STAMP}.md`);
const LATEST_JSON = path.join(OUT_DIR, "geo-audit-latest.json");
const LATEST_MD = path.join(OUT_DIR, "geo-audit-latest.md");

function getArgValue(flag) {
  const idx = process.argv.indexOf(flag);
  return idx !== -1 && process.argv[idx + 1] ? process.argv[idx + 1] : null;
}

const SSH_HOST = getArgValue("--ssh-host") || process.env.GEO_AUDIT_SSH_HOST || null;
const SSH_PROXY_CMD = process.env.GEO_AUDIT_SSH_PROXY_CMD || null;
const USE_LOCAL = process.argv.includes("--local") || !SSH_HOST;
const CONCURRENCY = Number(getArgValue("--concurrency") || 10);
const TIMEOUT_MS = Number(getArgValue("--timeout-ms") || 12000);

function buildSshArgs() {
  const args = ["-o", "BatchMode=yes", "-o", "ConnectTimeout=15"];
  if (SSH_PROXY_CMD) {
    args.push("-o", `ProxyCommand=${SSH_PROXY_CMD}`);
  }
  args.push(SSH_HOST);
  return args;
}

function runSshNode(script, timeoutMs = 150_000) {
  return new Promise((resolve, reject) => {
    const child = spawn("ssh", [...buildSshArgs(), "node -"], {
      stdio: ["pipe", "pipe", "pipe"],
    });
    let stdout = "";
    let stderr = "";
    const timer = setTimeout(() => {
      child.kill("SIGKILL");
      reject(new Error(`SSH GEO probe timeout after ${timeoutMs}ms`));
    }, timeoutMs);
    child.stdout.on("data", (d) => { stdout += d.toString(); });
    child.stderr.on("data", (d) => { stderr += d.toString(); });
    child.on("error", (err) => { clearTimeout(timer); reject(err); });
    child.on("close", (code) => {
      clearTimeout(timer);
      if (code !== 0) reject(new Error(`SSH exited ${code}: ${stderr.trim()}`));
      else resolve(stdout.trim());
    });
    child.stdin.end(script);
  });
}

function countComparisonFiles(projectDir) {
  if (!projectDir || !fs.existsSync(projectDir)) return 0;
  let count = 0;
  const walk = (d, depth = 0) => {
    if (depth > 4) return;
    let ents = [];
    try {
      ents = fs.readdirSync(d, { withFileTypes: true });
    } catch {
      return;
    }
    for (const e of ents) {
      if (["node_modules", ".git", ".next", ".output", "dist", ".wrangler"].includes(e.name)) continue;
      const full = path.join(d, e.name);
      if (e.isDirectory()) walk(full, depth + 1);
      else if (/\.(md|mdx|tsx|ts|json)$/.test(e.name) && /best-|top-?\d+|alternative|vs-/i.test(e.name)) {
        count++;
      }
    }
  };
  walk(projectDir);
  return count;
}

function loadUnifiedProjects() {
  if (!fs.existsSync(SITES_CONFIG_PATH)) {
    console.error(`Missing sites config at ${SITES_CONFIG_PATH}. Copy config/sites.config.example.json to config/sites.config.json first.`);
    process.exit(1);
  }
  const cfg = JSON.parse(fs.readFileSync(SITES_CONFIG_PATH, "utf8"));
  const retired = new Set((cfg.retiredDomains || []).map((d) => String(d).toLowerCase()));
  const byDomain = new Map();
  for (const s of cfg.sites || []) {
    if (s.active === false) continue;
    const rawDom = (s.domain || "").toLowerCase().replace(/^https?:\/\//, "").replace(/\/.*$/, "").replace(/^www\./, "");
    if (!rawDom || retired.has(rawDom)) continue;
    byDomain.set(rawDom, {
      name: s.name || rawDom.split(".")[0],
      domain: rawDom,
      path: s.localRepo || null,
    });
  }
  return Array.from(byDomain.values()).sort((a, b) => a.domain.localeCompare(b.domain));
}

function buildProbeRunnerCode(targets) {
  return `
const targets = ${JSON.stringify(targets)};
const CONCURRENCY = ${CONCURRENCY};
const TIMEOUT_MS = ${TIMEOUT_MS};
const AI_BOTS = ["CCBot", "GPTBot", "OAI-SearchBot", "ClaudeBot", "PerplexityBot", "Google-Extended"];

function stripHtmlToText(html) {
  return html
    .replace(/<script[\\s\\S]*?<\\/script>/gi, " ")
    .replace(/<style[\\s\\S]*?<\\/style>/gi, " ")
    .replace(/<svg[\\s\\S]*?<\\/svg>/gi, " ")
    .replace(/<!--[\\s\\S]*?-->/g, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/\\s+/g, " ")
    .trim();
}

function extractFirstTag(html, tag) {
  const re = new RegExp("<" + tag + "[^>]*>([\\\\s\\\\S]*?)<\\\\/" + tag + ">", "i");
  const m = html.match(re);
  return m ? stripHtmlToText(m[1]).slice(0, 180) : "";
}

function extractFirstMeaningfulParagraph(html) {
  const re = /<p[^>]*>([\\s\\S]*?)<\\/p>/gi;
  let m;
  while ((m = re.exec(html)) !== null) {
    const txt = stripHtmlToText(m[1]);
    if (txt.length >= 40) return txt.slice(0, 220);
  }
  return "";
}

function isHtmlDoc(text) {
  return /^\\s*(?:<!doctype|<html)/i.test(text || "");
}

function parseRobots(text) {
  const lines = text.split(/\\r?\\n/).map((l) => l.replace(/#.*$/, "").trim());
  const groups = [];
  let current = null;
  for (const line of lines) {
    if (!line) { current = null; continue; }
    const idx = line.indexOf(":");
    if (idx === -1) continue;
    const key = line.slice(0, idx).trim().toLowerCase();
    const val = line.slice(idx + 1).trim();
    if (key === "user-agent") {
      if (!current || current.rules.length > 0) {
        current = { agents: [], rules: [] };
        groups.push(current);
      }
      current.agents.push(val.toLowerCase());
    } else if (current && (key === "disallow" || key === "allow")) {
      current.rules.push({ type: key, path: val });
    }
  }
  const cfManaged = /Cloudflare Managed|Content-Signal/i.test(text);
  const blockedBots = [];
  const explicitlyAllowedBots = [];
  for (const bot of AI_BOTS) {
    const b = bot.toLowerCase();
    const specific = groups.filter((g) => g.agents.includes(b));
    const wildcard = groups.filter((g) => g.agents.includes("*"));
    const applicable = specific.length > 0 ? specific : wildcard;
    let disallowedRoot = false;
    let allowedRoot = false;
    for (const g of applicable) {
      for (const r of g.rules) {
        if (r.type === "disallow" && r.path === "/") disallowedRoot = true;
        if (r.type === "allow" && r.path === "/") allowedRoot = true;
      }
    }
    if (disallowedRoot && !allowedRoot) blockedBots.push(bot);
    else if (specific.length > 0 && !disallowedRoot) explicitlyAllowedBots.push(bot);
  }
  return { cfManaged, blockedBots, explicitlyAllowedBots };
}

async function fetchWithTimeout(url, headers = {}) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      redirect: "follow",
      headers: { Accept: "text/html,application/xhtml+xml,text/plain;q=0.9,*/*;q=0.8", ...headers },
      signal: ctrl.signal,
    });
    const text = await res.text();
    return {
      ok: res.ok,
      status: res.status,
      finalUrl: res.url,
      cfMitigated: res.headers.get("cf-mitigated") || "",
      text,
      error: null,
    };
  } catch (err) {
    return {
      ok: false,
      status: 0,
      finalUrl: url,
      cfMitigated: "",
      text: "",
      error: err?.name === "AbortError" ? "TIMEOUT" : String(err?.message || err),
    };
  } finally {
    clearTimeout(timer);
  }
}

async function auditOne(t) {
  const baseUrl = "https://" + t.domain;
  const [homeRes, robotsRes, pricingRes, llmsRes, llmsFullRes, gptBotRes, ccBotRes] = await Promise.all([
    fetchWithTimeout(baseUrl + "/", { "User-Agent": "Mozilla/5.0 (compatible; GEOAudit/2.0)" }),
    fetchWithTimeout(baseUrl + "/robots.txt", { "User-Agent": "Mozilla/5.0 (compatible; GEOAudit/2.0)" }),
    fetchWithTimeout(baseUrl + "/pricing", { "User-Agent": "Mozilla/5.0 (compatible; GEOAudit/2.0)" }),
    fetchWithTimeout(baseUrl + "/llms.txt", { "User-Agent": "Mozilla/5.0 (compatible; GEOAudit/2.0)" }),
    fetchWithTimeout(baseUrl + "/llms-full.txt", { "User-Agent": "Mozilla/5.0 (compatible; GEOAudit/2.0)" }),
    fetchWithTimeout(baseUrl + "/", { "User-Agent": "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko); compatible; GPTBot/1.2; +https://openai.com/gptbot" }),
    fetchWithTimeout(baseUrl + "/", { "User-Agent": "CCBot/2.0 (https://commoncrawl.org/faq/)" }),
  ]);

  const robotsInfo = robotsRes.status === 200
    ? parseRobots(robotsRes.text)
    : { cfManaged: false, blockedBots: [], explicitlyAllowedBots: [] };

  const homeText = homeRes.status === 200 ? stripHtmlToText(homeRes.text) : "";
  const homeH1 = homeRes.status === 200 ? extractFirstTag(homeRes.text, "h1") : "";
  const homeP = homeRes.status === 200 ? extractFirstMeaningfulParagraph(homeRes.text) : "";
  const homeHasPrice = /\\$\\s?\\d+(?:\\.\\d{1,2})?|\\bUSD\\b|\\bfree\\b/i.test(homeText.slice(0, 3000));
  const homeHasNumbers = /\\b\\d+(?:\\.\\d+)?\\s*(?:%|s\\b|sec|seconds|min|minutes|px|p\\b|K\\b|MB|GB|fps|languages|models|templates|credits|\\$)/i.test(homeText.slice(0, 4000));

  const pricingText = pricingRes.status === 200 ? stripHtmlToText(pricingRes.text) : "";
  const pricingHasDollar = /(?:\\$|€|£|¥)\\s?\\d+(?:\\.\\d{1,2})?|\\b\\d+(?:\\.\\d{1,2})?\\s*(?:USD|EUR|GBP)\\b/i.test(pricingText);
  const pricingHasTable = pricingRes.status === 200 && /<table[\\s>]/i.test(pricingRes.text);

  const gptBotNetworkErr = gptBotRes.status === 0;
  const ccBotNetworkErr = ccBotRes.status === 0;
  const gptBotBlocked = gptBotRes.status === 403 || gptBotRes.status === 429 || Boolean(gptBotRes.cfMitigated) || /Just a moment\\.\\.\\.|Attention Required/i.test(gptBotRes.text.slice(0, 1500));
  const ccBotBlocked = ccBotRes.status === 403 || ccBotRes.status === 429 || Boolean(ccBotRes.cfMitigated) || /Just a moment\\.\\.\\.|Attention Required/i.test(ccBotRes.text.slice(0, 1500));
  const llmsOk = llmsRes.status === 200 && !isHtmlDoc(llmsRes.text);
  const llmsFullOk = llmsFullRes.status === 200 && !isHtmlDoc(llmsFullRes.text);

  const issues = [];
  if (homeRes.status !== 200) issues.push("HOME_HTTP_" + (homeRes.status || homeRes.error));
  if (robotsInfo.cfManaged) issues.push("CF_MANAGED_ROBOTS");
  if (robotsInfo.blockedBots.length > 0) issues.push("ROBOTS_BLOCKS:" + robotsInfo.blockedBots.join(","));
  if (gptBotBlocked) issues.push("EDGE_BLOCKS_GPTBOT(" + gptBotRes.status + ")");
  else if (gptBotNetworkErr) issues.push("GPTBOT_PROBE_ERR(" + gptBotRes.error + ")");
  if (ccBotBlocked) issues.push("EDGE_BLOCKS_CCBOT(" + ccBotRes.status + ")");
  else if (ccBotNetworkErr) issues.push("CCBOT_PROBE_ERR(" + ccBotRes.error + ")");
  if (robotsRes.status !== 200) issues.push("NO_ROBOTS_TXT(" + (robotsRes.status || robotsRes.error) + ")");
  if (homeRes.status === 200 && homeText.length < 500) issues.push("THIN_SSR_HOME");
  if (homeRes.status === 200 && !homeH1) issues.push("NO_SSR_H1");
  if (pricingRes.status !== 200) issues.push("PRICING_HTTP_" + (pricingRes.status || pricingRes.error));
  else {
    if (!pricingHasDollar) issues.push("NO_SSR_PRICE_NUMBERS");
    if (!pricingHasTable) issues.push("NO_PLAIN_HTML_PRICE_TABLE");
  }
  if (!llmsOk) issues.push("NO_LLMS_TXT(" + (llmsRes.status || llmsRes.error) + ")");
  if (!llmsFullOk) issues.push("NO_LLMS_FULL_TXT(" + (llmsFullRes.status || llmsFullRes.error) + ")");

  let score = 100;
  if (homeRes.status !== 200) score -= 40;
  if (robotsInfo.cfManaged) score -= 20;
  if (robotsInfo.blockedBots.length > 0) score -= 25;
  if (gptBotBlocked || gptBotNetworkErr) score -= 25;
  if (ccBotBlocked || ccBotNetworkErr) score -= 25;
  if (robotsRes.status !== 200) score -= 5;
  if (homeRes.status === 200 && homeText.length < 500) score -= 20;
  if (homeRes.status === 200 && !homeH1) score -= 10;
  if (pricingRes.status !== 200) score -= 10;
  else {
    if (!pricingHasDollar) score -= 20;
    if (!pricingHasTable) score -= 5;
  }
  if (!llmsOk) score -= 5;
  if (!llmsFullOk) score -= 3;
  score = Math.max(0, score);

  return {
    name: t.name,
    domain: baseUrl,
    score,
    homeStatus: homeRes.status,
    homeTextLen: homeText.length,
    homeH1,
    homeFirstP: homeP,
    homeHasPrice,
    homeHasNumbers,
    pricingStatus: pricingRes.status,
    pricingTextLen: pricingText.length,
    pricingHasDollar,
    pricingHasTable,
    robotsStatus: robotsRes.status,
    cfManagedRobots: robotsInfo.cfManaged,
    robotsBlockedBots: robotsInfo.blockedBots,
    robotsAllowedBots: robotsInfo.explicitlyAllowedBots,
    gptBotStatus: gptBotRes.status,
    gptBotBlocked,
    gptBotNetworkErr,
    ccBotStatus: ccBotRes.status,
    ccBotBlocked,
    ccBotNetworkErr,
    llmsStatus: llmsRes.status,
    llmsOk,
    llmsFullStatus: llmsFullRes.status,
    llmsFullOk,
    comparisonFiles: t.comparisonFiles,
    issues,
  };
}

async function runPool(items, worker, concurrency) {
  const results = new Array(items.length);
  let idx = 0;
  async function next() {
    while (idx < items.length) {
      const cur = idx++;
      results[cur] = await worker(items[cur]);
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, next));
  return results;
}

runPool(targets, auditOne, CONCURRENCY).then((res) => {
  console.log(JSON.stringify(res));
});
`;
}

async function main() {
  const projects = loadUnifiedProjects().map((p) => ({
    ...p,
    comparisonFiles: countComparisonFiles(p.path),
  }));

  const runnerCode = buildProbeRunnerCode(projects);
  let results;
  if (USE_LOCAL) {
    const { execFileSync } = await import("node:child_process");
    const stdout = execFileSync(process.execPath, ["-e", runnerCode], {
      encoding: "utf8",
      maxBuffer: 20 * 1024 * 1024,
      timeout: 150_000,
    });
    results = JSON.parse(stdout.trim());
  } else {
    const stdout = await runSshNode(runnerCode);
    results = JSON.parse(stdout);
  }

  results.sort((a, b) => a.score - b.score || a.name.localeCompare(b.name));

  const summary = {
    auditedAt: new Date().toISOString(),
    probeOrigin: USE_LOCAL ? "local" : `ssh:${SSH_HOST}`,
    total: results.length,
    withDomain: results.filter((r) => r.domain).length,
    edgeBlocksGptBot: results.filter((r) => r.gptBotBlocked).map((r) => r.name),
    edgeBlocksCcBot: results.filter((r) => r.ccBotBlocked).map((r) => r.name),
    probeNetworkErrors: results.filter((r) => r.gptBotNetworkErr || r.ccBotNetworkErr || r.homeStatus === 0).map((r) => r.name),
    cfManagedRobots: results.filter((r) => r.cfManagedRobots).map((r) => r.name),
    robotsBlocksAi: results.filter((r) => (r.robotsBlockedBots || []).length > 0).map((r) => ({ name: r.name, bots: r.robotsBlockedBots })),
    noRobotsTxt: results.filter((r) => r.domain && r.robotsStatus !== 200).map((r) => r.name),
    thinSsrHome: results.filter((r) => r.domain && r.homeStatus === 200 && r.homeTextLen < 500).map((r) => r.name),
    noSsrPriceNumbers: results.filter((r) => r.domain && r.pricingStatus === 200 && !r.pricingHasDollar).map((r) => r.name),
    pricingNot200: results.filter((r) => r.domain && r.pricingStatus !== 200).map((r) => ({ name: r.name, status: r.pricingStatus })),
    noPlainPriceTable: results.filter((r) => r.domain && r.pricingStatus === 200 && !r.pricingHasTable).map((r) => r.name),
    noLlmsTxt: results.filter((r) => r.domain && !r.llmsOk).map((r) => r.name),
    noLlmsFullTxt: results.filter((r) => r.domain && !r.llmsFullOk).map((r) => r.name),
    homeNot200: results.filter((r) => r.domain && r.homeStatus !== 200).map((r) => ({ name: r.name, status: r.homeStatus })),
    withComparisonFiles: results.filter((r) => r.comparisonFiles > 0).map((r) => ({ name: r.name, count: r.comparisonFiles })).sort((a, b) => b.count - a.count),
  };

  fs.mkdirSync(OUT_DIR, { recursive: true });
  const payload = JSON.stringify({ summary, results }, null, 2);
  fs.writeFileSync(OUT_JSON, payload);
  fs.writeFileSync(LATEST_JSON, payload);

  const mdLines = [
    `# 全站矩阵 GEO 线上裸 HTML & AI 爬虫体检报告 (${STAMP})`,
    ``,
    `- 扫描时间：${summary.auditedAt}`,
    `- 探测节点：${summary.probeOrigin}`,
    `- 覆盖项目：${summary.total} 个活跃站点`,
    ``,
    `## 核心红灯汇总`,
    ``,
    `| 检查项 | 命中数 | 涉及站点 |`,
    `| :--- | :---: | :--- |`,
    `| **边缘层拦截 GPTBot (403/429/CF Challenge)** | ${summary.edgeBlocksGptBot.length} | ${summary.edgeBlocksGptBot.join(", ") || "无"} |`,
    `| **边缘层拦截 CCBot (403/429/CF Challenge)** | ${summary.edgeBlocksCcBot.length} | ${summary.edgeBlocksCcBot.join(", ") || "无"} |`,
    `| **探测网络错误/超时 (HTTP 0)** | ${summary.probeNetworkErrors.length} | ${summary.probeNetworkErrors.join(", ") || "无"} |`,
    `| **Cloudflare Managed robots.txt 注入** | ${summary.cfManagedRobots.length} | ${summary.cfManagedRobots.join(", ") || "无"} |`,
    `| **robots.txt 显式封锁 AI/CCBot** | ${summary.robotsBlocksAi.length} | ${summary.robotsBlocksAi.map((x) => `${x.name}(${x.bots.join("/")})`).join(", ") || "无"} |`,
    `| **无 /robots.txt (非 200)** | ${summary.noRobotsTxt.length} | ${summary.noRobotsTxt.join(", ") || "无"} |`,
    `| **首页无法访问 (非 200)** | ${summary.homeNot200.length} | ${summary.homeNot200.map((x) => `${x.name}(${x.status})`).join(", ") || "无"} |`,
    `| **首页裸 HTML 过薄 (<500字，疑似 CSR)** | ${summary.thinSsrHome.length} | ${summary.thinSsrHome.join(", ") || "无"} |`,
    `| **Pricing 页无明文美元数字 (无 JS 不可读)** | ${summary.noSsrPriceNumbers.length} | ${summary.noSsrPriceNumbers.join(", ") || "无"} |`,
    `| **Pricing 页无语义化 \`<table>\` 明文表** | ${summary.noPlainPriceTable.length} | ${summary.noPlainPriceTable.join(", ") || "无"} |`,
    `| **无 /pricing 路由 (非 200)** | ${summary.pricingNot200.length} | ${summary.pricingNot200.map((x) => `${x.name}(${x.status})`).join(", ") || "无"} |`,
    `| **无 /llms.txt (非 200 或 HTML soft-404)** | ${summary.noLlmsTxt.length} | ${summary.noLlmsTxt.join(", ") || "无"} |`,
    `| **无 /llms-full.txt (非 200 或 HTML soft-404)** | ${summary.noLlmsFullTxt.length} | ${summary.noLlmsFullTxt.join(", ") || "无"} |`,
    ``,
    `## 全站明细（按 GEO 分数从低到高）`,
    ``,
    `| 项目 | 域名 | 分数 | GPTBot | CCBot | robots | 首页字数 | Pricing 明文价 / Table | llms / full | 对比页数 | 问题标签 |`,
    `| :--- | :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :--- |`,
  ];

  for (const r of results) {
    const gptCell = r.gptBotBlocked ? `BLOCK(${r.gptBotStatus})` : r.gptBotNetworkErr ? "ERR(0)" : `OK(${r.gptBotStatus})`;
    const ccCell = r.ccBotBlocked ? `BLOCK(${r.ccBotStatus})` : r.ccBotNetworkErr ? "ERR(0)" : `OK(${r.ccBotStatus})`;
    const robCell = r.robotsStatus !== 200 ? `${r.robotsStatus}` : r.cfManagedRobots ? "CF-MANAGED" : r.robotsBlockedBots.length ? `BLOCK(${r.robotsBlockedBots.length})` : "OK";
    const prCell = r.pricingStatus !== 200 ? `HTTP ${r.pricingStatus}` : `${r.pricingHasDollar ? "有价" : "无价"} / ${r.pricingHasTable ? "有表" : "无表"}`;
    const llmsCell = `${r.llmsOk ? "OK" : r.llmsStatus} / ${r.llmsFullOk ? "OK" : r.llmsFullStatus}`;
    mdLines.push(
      `| ${r.name} | ${r.domain.replace("https://", "")} | ${r.score} | ${gptCell} | ${ccCell} | ${robCell} | ${r.homeTextLen} | ${prCell} | ${llmsCell} | ${r.comparisonFiles} | ${r.issues.join("; ") || "PASS"} |`
    );
  }

  const mdContent = mdLines.join("\n") + "\n";
  fs.writeFileSync(OUT_MD, mdContent);
  fs.writeFileSync(LATEST_MD, mdContent);
  console.log(JSON.stringify(summary, null, 2));
  console.log("\nSaved:", OUT_MD);
}

main().catch((err) => {
  console.error("[audit-geo-readiness] Fatal:", err.message || err);
  process.exit(1);
});
