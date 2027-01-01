/**
 * Unified Cloudflare Tail Worker for Multi-Site AI Crawler Monitoring.
 * Receives TailItem[] batches from all attached Cloudflare Workers sites,
 * classifies AI / search / automated bot traffic (skipping normal human browsers),
 * aggregates per (site, dateUtc, bot / section / machineFile),
 * buffers into a singleton Durable Object (AiCrawlerBufferDO),
 * and flushes 1 batched POST per minute to your configured env.INGEST_URL.
 */
import { DurableObject } from "cloudflare:workers";

const SUPPORTED_LOCALES = new Set([
  "en", "zh", "ja", "ko", "es", "fr", "de", "it", "pt", "ru", "ar", "nl", "vi",
  "hi", "id", "tr", "pl", "zh-cn", "zh-tw", "pt-br",
]);

const MACHINE_FILES = new Set([
  "/robots.txt",
  "/sitemap.xml",
  "/llms.txt",
  "/llms-full.txt",
  "/ai.txt",
  "/agents.md",
  "/.well-known/mcp/server-card.json",
]);

const BOT_RULES = [
  // AI Search
  { pattern: /OAI-SearchBot/i, bot: "OAI-SearchBot", vendor: "OpenAI", botType: "ai_search" },
  { pattern: /PerplexityBot|Perplexity-SearchBot/i, bot: "PerplexityBot", vendor: "Perplexity", botType: "ai_search" },
  { pattern: /ExaSearchBot/i, bot: "ExaSearchBot", vendor: "Exa", botType: "ai_search" },
  { pattern: /Claude-SearchBot/i, bot: "Claude-SearchBot", vendor: "Anthropic", botType: "ai_search" },
  { pattern: /Amzn-SearchBot/i, bot: "Amzn-SearchBot", vendor: "Amazon", botType: "ai_search" },
  { pattern: /DuckAssistBot/i, bot: "DuckAssistBot", vendor: "DuckDuckGo", botType: "ai_search" },
  { pattern: /meta-webindexer/i, bot: "meta-webindexer", vendor: "Meta", botType: "ai_search" },
  { pattern: /YouBot/i, bot: "YouBot", vendor: "You.com", botType: "ai_search" },
  { pattern: /DeepSeekBot/i, bot: "DeepSeekBot", vendor: "DeepSeek", botType: "ai_search" },
  { pattern: /GrokBot|xAI-Bot/i, bot: "GrokBot", vendor: "xAI", botType: "ai_search" },

  // AI User-triggered
  { pattern: /ChatGPT-User|ChatGPT-Operator/i, bot: "ChatGPT-User", vendor: "OpenAI", botType: "ai_user" },
  { pattern: /Claude-User/i, bot: "Claude-User", vendor: "Anthropic", botType: "ai_user" },
  { pattern: /Perplexity-User/i, bot: "Perplexity-User", vendor: "Perplexity", botType: "ai_user" },
  { pattern: /ExaUser/i, bot: "ExaUser", vendor: "Exa", botType: "ai_user" },
  { pattern: /MistralAI-User|MistralBot/i, bot: "MistralAI-User", vendor: "Mistral AI", botType: "ai_user" },
  { pattern: /Meta-ExternalFetcher/i, bot: "Meta-ExternalFetcher", vendor: "Meta", botType: "ai_user" },
  { pattern: /Google-CloudVertexBot|Gemini-Deep-Research|Google-Agent/i, bot: "Google-CloudVertexBot", vendor: "Google", botType: "ai_user" },
  { pattern: /Manus-User/i, bot: "Manus-User", vendor: "Manus", botType: "ai_user" },

  // AI Training
  { pattern: /GPTBot/i, bot: "GPTBot", vendor: "OpenAI", botType: "ai_training" },
  { pattern: /ClaudeBot|anthropic-ai/i, bot: "ClaudeBot", vendor: "Anthropic", botType: "ai_training" },
  { pattern: /Bytespider/i, bot: "Bytespider", vendor: "ByteDance", botType: "ai_training" },
  { pattern: /Amazonbot/i, bot: "Amazonbot", vendor: "Amazon", botType: "ai_training" },
  { pattern: /Meta-ExternalAgent/i, bot: "Meta-ExternalAgent", vendor: "Meta", botType: "ai_training" },
  { pattern: /FacebookBot/i, bot: "FacebookBot", vendor: "Meta", botType: "ai_training" },
  { pattern: /Google-Extended/i, bot: "Google-Extended", vendor: "Google", botType: "ai_training" },
  { pattern: /Applebot-Extended/i, bot: "Applebot-Extended", vendor: "Apple", botType: "ai_training" },
  { pattern: /cohere-training-data-crawler|cohere-ai/i, bot: "cohere-ai", vendor: "Cohere", botType: "ai_training" },
  { pattern: /AI2Bot/i, bot: "AI2Bot", vendor: "AllenAI", botType: "ai_training" },
  { pattern: /Diffbot/i, bot: "Diffbot", vendor: "Diffbot", botType: "ai_training" },
  { pattern: /PanguBot/i, bot: "PanguBot", vendor: "Huawei", botType: "ai_training" },
  { pattern: /Timpibot/i, bot: "Timpibot", vendor: "Timpi", botType: "ai_training" },
  { pattern: /ImagesiftBot/i, bot: "ImagesiftBot", vendor: "Hive", botType: "ai_training" },

  // Traditional Search
  {
    pattern: /Googlebot|GoogleOther|Google-InspectionTool|AdsBot-Google|APIs-Google|Mediapartners-Google|Storebot-Google/i,
    bot: "Googlebot",
    vendor: "Google",
    botType: "traditional_search",
  },
  { pattern: /bingbot|BingPreview|adidxbot/i, bot: "bingbot", vendor: "Microsoft", botType: "traditional_search" },
  { pattern: /Applebot/i, bot: "Applebot", vendor: "Apple", botType: "traditional_search" },
  { pattern: /YandexBot|YandexImages|YandexMobileBot|YandexRenderResourcesBot/i, bot: "YandexBot", vendor: "Yandex", botType: "traditional_search" },
  { pattern: /Baiduspider/i, bot: "Baiduspider", vendor: "Baidu", botType: "traditional_search" },
  { pattern: /Sogou.*spider/i, bot: "Sogou web spider", vendor: "Sogou", botType: "traditional_search" },
  { pattern: /DuckDuckBot/i, bot: "DuckDuckBot", vendor: "DuckDuckGo", botType: "traditional_search" },
  { pattern: /PetalBot/i, bot: "PetalBot", vendor: "Huawei", botType: "traditional_search" },
  { pattern: /Yeti\/|NaverBot/i, bot: "Yeti", vendor: "Naver", botType: "traditional_search" },
  { pattern: /SeznamBot/i, bot: "SeznamBot", vendor: "Seznam", botType: "traditional_search" },
  { pattern: /360Spider/i, bot: "360Spider", vendor: "360", botType: "traditional_search" },

  // Other Known Bots
  { pattern: /CCBot/i, bot: "CCBot", vendor: "Common Crawl", botType: "other" },
  { pattern: /AhrefsBot|AhrefsSiteAudit/i, bot: "AhrefsBot", vendor: "Ahrefs", botType: "other" },
  { pattern: /SemrushBot/i, bot: "SemrushBot", vendor: "Semrush", botType: "other" },
  { pattern: /MJ12bot/i, bot: "MJ12bot", vendor: "Majestic", botType: "other" },
  { pattern: /DotBot/i, bot: "DotBot", vendor: "Moz", botType: "other" },
  { pattern: /BLEXBot/i, bot: "BLEXBot", vendor: "WebMeUp", botType: "other" },
  { pattern: /DataForSeoBot/i, bot: "DataForSeoBot", vendor: "DataForSEO", botType: "other" },
  { pattern: /Screaming Frog/i, bot: "Screaming Frog", vendor: "Screaming Frog", botType: "other" },
  { pattern: /ia_archiver|archive\.org_bot/i, bot: "archive.org_bot", vendor: "Internet Archive", botType: "other" },
  { pattern: /facebookexternalhit/i, bot: "facebookexternalhit", vendor: "Meta", botType: "other" },
  { pattern: /Twitterbot/i, bot: "Twitterbot", vendor: "X", botType: "other" },
  { pattern: /LinkedInBot/i, bot: "LinkedInBot", vendor: "LinkedIn", botType: "other" },
  { pattern: /Slackbot/i, bot: "Slackbot", vendor: "Slack", botType: "other" },
  { pattern: /Discordbot/i, bot: "Discordbot", vendor: "Discord", botType: "other" },
  { pattern: /TelegramBot/i, bot: "TelegramBot", vendor: "Telegram", botType: "other" },
  { pattern: /WhatsApp/i, bot: "WhatsApp", vendor: "Meta", botType: "other" },
  { pattern: /Pinterestbot/i, bot: "Pinterestbot", vendor: "Pinterest", botType: "other" },
  { pattern: /UptimeRobot|Pingdom|StatusCake|Better Stack/i, bot: "UptimeMonitor", vendor: "Monitoring", botType: "other" },
];

const UNIDENTIFIED_RE =
  /(^$|^-$|bot\b|crawler|spider|scraper|fetcher|slurp|archiver|indexer|headlesschrome|playwright|puppeteer|phantomjs|selenium|curl\/|wget\/|python-requests|python-urllib|aiohttp|httpx|go-http-client|java\/|okhttp|axios\/|node-fetch|undici|libwww-perl|scrapy|apache-httpclient|guzzlehttp|ruby|fasthttp|zgrab|masscan|nikto|sqlmap|nmap|censys|shodan|expanse|check_http|monitor|probe|scanner)/i;

function isAiBotType(t) {
  return t === "ai_search" || t === "ai_training" || t === "ai_user";
}

function classifyUserAgent(uaRaw) {
  const ua = (uaRaw || "").trim();
  for (const rule of BOT_RULES) {
    if (rule.pattern.test(ua)) {
      return { bot: rule.bot, vendor: rule.vendor, botType: rule.botType };
    }
  }
  if (!ua || ua === "-" || UNIDENTIFIED_RE.test(ua)) {
    return { bot: "unidentified", vendor: "Unidentified", botType: "other" };
  }
  return null;
}

// Optional hostname alias map (e.g. { "staging.example.com": "example.com" })
const HOST_ALIASES = {};

function normalizeHost(hostname) {
  const h = (hostname || "")
    .toLowerCase()
    .replace(/\.+$/, "")
    .replace(/^www\./, "")
    .replace(/:\d+$/, "");
  if (!h || h.endsWith(".workers.dev") || h === "localhost" || h === "127.0.0.1") {
    return null;
  }
  return HOST_ALIASES[h] || h;
}

function extractSection(pathname) {
  const lower = (pathname || "/").toLowerCase();
  if (lower === "/" || MACHINE_FILES.has(lower) || lower === "/favicon.ico") {
    return lower;
  }
  const segs = pathname.split("/").filter(Boolean);
  if (!segs.length) return "/";
  let eff = segs;
  if (SUPPORTED_LOCALES.has(segs[0].toLowerCase())) {
    eff = segs.slice(1);
    if (!eff.length) return "/";
  }
  return `/${eff[0].toLowerCase()}`.slice(0, 128);
}

const SCANNER_PROBE_RE =
  /^\/(\.env(?:[._-]|$)|\.git(?:\/|$)|\.aws(?:\/|$)|\.svn(?:\/|$)|\.pypirc$|\.netrc$|\.ds_store$|\.ht(?:access|passwd)$|\.npmrc$|\.dockercfg$|secrets?\.(?:json|ya?ml|env|txt)$|credentials?\.(?:json|ya?ml|xml)$|id_(?:rsa|ed25519)(?:\.pub)?$|docker-compose\.ya?ml$|wp-login\.php$|wp-admin(?:\/|$)|xmlrpc\.php$|phpmyadmin(?:\/|$)|actuator(?:\/|$)|server-status$|config\.(?:json|ya?ml|php|ini)$|.*\.(?:php|sql|bak|old)$)/i;

function statusField(code) {
  if (code >= 200 && code < 300) return "status2xx";
  if (code >= 300 && code < 400) return "status3xx";
  if (code === 410) return "statusOther";
  if (code >= 400 && code < 500) return "status4xx";
  if (code >= 500 && code < 600) return "status5xx";
  return "statusOther";
}

export default {
  async tail(events, env) {
    if (!Array.isArray(events) || events.length === 0) return;
    if (!env.INGEST_URL || !env.INGEST_TOKEN) return;

    // Group by site -> { dates, bots, sections, machineFiles, rawLines }
    const perSite = new Map();

    for (const item of events) {
      const req = item?.event?.request;
      if (!req?.url) continue;

      let parsed;
      try {
        parsed = new URL(req.url);
      } catch {
        continue;
      }

      const headers = req.headers || {};
      const forwardedHost = (headers["x-forwarded-host"] || headers["X-Forwarded-Host"] || "")
        .split(",")[0]
        .trim();
      const site = normalizeHost(parsed.hostname) || normalizeHost(forwardedHost);
      if (!site) continue;

      const ua = headers["user-agent"] || headers["User-Agent"] || "";
      let classified = classifyUserAgent(ua);
      if (!classified) continue;
      if (SCANNER_PROBE_RE.test(parsed.pathname)) {
        classified = { bot: "scanner_probe", vendor: "Scanner", botType: "other" };
      }

      const ts = typeof item.eventTimestamp === "number" ? item.eventTimestamp : Date.now();
      const dateUtc = new Date(ts).toISOString().slice(0, 10);
      const status = Number(item?.event?.response?.status || 200);
      const isAi = isAiBotType(classified.botType);
      const is4xx = status >= 400 && status < 500 && status !== 410;

      let bucket = perSite.get(site);
      if (!bucket) {
        bucket = {
          site,
          dates: new Set(),
          bots: new Map(),
          sections: new Map(),
          machineFiles: new Map(),
          rawLines: 0,
          firstTs: ts,
          lastTs: ts,
        };
        perSite.set(site, bucket);
      }
      bucket.dates.add(dateUtc);
      bucket.rawLines += 1;
      if (ts < bucket.firstTs) bucket.firstTs = ts;
      if (ts > bucket.lastTs) bucket.lastTs = ts;

      // Bot aggregate
      const botKey = `${dateUtc}|${classified.bot}`;
      let b = bucket.bots.get(botKey);
      if (!b) {
        b = {
          dateUtc,
          bot: classified.bot,
          vendor: classified.vendor,
          botType: classified.botType,
          dayCoverage: "full",
          requests: 0,
          verified: 0,
          unverifiedMismatch: 0,
          unverifiedNoRanges: 0,
          unverifiedStaleRanges: 0,
          unverifiedMissingIp: 0,
          unverifiedUnidentified: 0,
          status2xx: 0,
          status3xx: 0,
          status4xx: 0,
          status5xx: 0,
          statusOther: 0,
        };
        bucket.bots.set(botKey, b);
      }
      b.requests += 1;
      b[statusField(status)] += 1;
      // Cloudflare Verified Bot flag when available in cf object
      if (classified.bot === "unidentified") {
        b.unverifiedUnidentified += 1;
      } else if (req.cf?.verifiedBot === true) {
        b.verified += 1;
      } else {
        b.unverifiedNoRanges += 1;
      }

      // Section aggregate
      const sec = extractSection(parsed.pathname);
      const secKey = `${dateUtc}|${sec}`;
      let s = bucket.sections.get(secKey);
      if (!s) {
        s = {
          dateUtc,
          section: sec,
          sectionLabel: sec,
          aiRequests: 0,
          allBotRequests: 0,
          ai4xx: 0,
          all4xx: 0,
        };
        bucket.sections.set(secKey, s);
      }
      s.allBotRequests += 1;
      if (is4xx) s.all4xx += 1;
      if (isAi) {
        s.aiRequests += 1;
        if (is4xx) s.ai4xx += 1;
      }

      // Machine files
      const lowerPath = parsed.pathname.toLowerCase();
      if (MACHINE_FILES.has(lowerPath)) {
        const mfKey = `${dateUtc}|${lowerPath}`;
        let mf = bucket.machineFiles.get(mfKey);
        if (!mf) {
          mf = {
            dateUtc,
            filePath: lowerPath,
            fileExists: status >= 200 && status < 400,
            allBotRequests: 0,
            aiRequests: 0,
            botBreakdown: {},
          };
          bucket.machineFiles.set(mfKey, mf);
        }
        mf.allBotRequests += 1;
        if (isAi) mf.aiRequests += 1;
        if (status >= 200 && status < 400) mf.fileExists = true;
        mf.botBreakdown[classified.bot] = (mf.botBreakdown[classified.bot] || 0) + 1;
      }
    }

    if (perSite.size === 0) return;

    const sitesPayload = Array.from(perSite.values()).map((b) => ({
      site: b.site,
      mode: "increment",
      dates: Array.from(b.dates),
      botRows: Array.from(b.bots.values()),
      sectionRows: Array.from(b.sections.values()),
      machineFileRows: Array.from(b.machineFiles.values()),
      meta: {
        firstLogAtUtc: new Date(b.firstTs).toISOString(),
        lastLogAtUtc: new Date(b.lastTs).toISOString(),
        totalRawLinesScanned: b.rawLines,
        collectorVersion: env.COLLECTOR_VERSION || "cf-tail-2.0.0-do-batch",
      },
    }));

    if (env.CRAWLER_BUFFER) {
      const id = env.CRAWLER_BUFFER.idFromName("global");
      const stub = env.CRAWLER_BUFFER.get(id);
      await stub.ingest(sitesPayload);
      return;
    }

    // Fallback (only if DO binding is absent): single-shot without retry storm.
    try {
      const res = await fetch(env.INGEST_URL, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          authorization: `Bearer ${env.INGEST_TOKEN}`,
        },
        body: JSON.stringify({ sites: sitesPayload }),
        signal: AbortSignal.timeout(10_000),
      });
      if (!res.ok) {
        console.error(`[ai-crawler-tail] fallback ingest HTTP ${res.status} (${sitesPayload.length} sites)`);
      }
    } catch (err) {
      console.error(`[ai-crawler-tail] fallback ingest failed: ${err?.message || err}`);
    }
  },
};

const MAX_BUFFERED_KEYS = 4000;
const EARLY_FLUSH_KEYS = 2000;
const MAX_BACKOFF_MS = 300_000;

export class AiCrawlerBufferDO extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.perSite = new Map();
    this.consecutiveFailures = 0;
  }

  getFlushIntervalMs() {
    const parsed = Number(this.env.FLUSH_INTERVAL_MS);
    return Number.isFinite(parsed) && parsed >= 10_000 ? parsed : 60_000;
  }

  countBufferedKeys() {
    let total = 0;
    for (const b of this.perSite.values()) {
      total += b.bots.size + b.sections.size + b.machineFiles.size;
    }
    return total;
  }

  mergeSites(sitesPayload) {
    for (const sp of sitesPayload) {
      if (!sp?.site) continue;
      let bucket = this.perSite.get(sp.site);
      if (!bucket) {
        bucket = {
          site: sp.site,
          dates: new Set(),
          bots: new Map(),
          sections: new Map(),
          machineFiles: new Map(),
          rawLines: 0,
          firstLogAtUtc: sp.meta?.firstLogAtUtc || new Date().toISOString(),
          lastLogAtUtc: sp.meta?.lastLogAtUtc || new Date().toISOString(),
        };
        this.perSite.set(sp.site, bucket);
      }

      for (const d of sp.dates || []) bucket.dates.add(d);
      bucket.rawLines += Number(sp.meta?.totalRawLinesScanned || 0);
      if (sp.meta?.firstLogAtUtc && sp.meta.firstLogAtUtc < bucket.firstLogAtUtc) {
        bucket.firstLogAtUtc = sp.meta.firstLogAtUtc;
      }
      if (sp.meta?.lastLogAtUtc && sp.meta.lastLogAtUtc > bucket.lastLogAtUtc) {
        bucket.lastLogAtUtc = sp.meta.lastLogAtUtc;
      }

      for (const row of sp.botRows || []) {
        const key = `${row.dateUtc}|${row.bot}`;
        const existing = bucket.bots.get(key);
        if (!existing) {
          bucket.bots.set(key, { ...row });
        } else {
          existing.requests += row.requests || 0;
          existing.verified += row.verified || 0;
          existing.unverifiedMismatch += row.unverifiedMismatch || 0;
          existing.unverifiedNoRanges += row.unverifiedNoRanges || 0;
          existing.unverifiedStaleRanges += row.unverifiedStaleRanges || 0;
          existing.unverifiedMissingIp += row.unverifiedMissingIp || 0;
          existing.unverifiedUnidentified += row.unverifiedUnidentified || 0;
          existing.status2xx += row.status2xx || 0;
          existing.status3xx += row.status3xx || 0;
          existing.status4xx += row.status4xx || 0;
          existing.status5xx += row.status5xx || 0;
          existing.statusOther += row.statusOther || 0;
        }
      }

      for (const row of sp.sectionRows || []) {
        const key = `${row.dateUtc}|${row.section}`;
        const existing = bucket.sections.get(key);
        if (!existing) {
          bucket.sections.set(key, { ...row });
        } else {
          existing.aiRequests += row.aiRequests || 0;
          existing.allBotRequests += row.allBotRequests || 0;
          existing.ai4xx += row.ai4xx || 0;
          existing.all4xx += row.all4xx || 0;
        }
      }

      for (const row of sp.machineFileRows || []) {
        const key = `${row.dateUtc}|${row.filePath}`;
        const existing = bucket.machineFiles.get(key);
        if (!existing) {
          bucket.machineFiles.set(key, {
            ...row,
            botBreakdown: { ...(row.botBreakdown || {}) },
          });
        } else {
          existing.allBotRequests += row.allBotRequests || 0;
          existing.aiRequests += row.aiRequests || 0;
          if (row.fileExists) existing.fileExists = true;
          for (const [bot, count] of Object.entries(row.botBreakdown || {})) {
            existing.botBreakdown[bot] = (existing.botBreakdown[bot] || 0) + count;
          }
        }
      }
    }
  }

  async ingest(sitesPayload) {
    if (!Array.isArray(sitesPayload) || sitesPayload.length === 0) return;
    if (this.countBufferedKeys() < MAX_BUFFERED_KEYS) {
      this.mergeSites(sitesPayload);
    }

    const currentAlarm = await this.ctx.storage.getAlarm();
    const keyCount = this.countBufferedKeys();
    if (keyCount >= EARLY_FLUSH_KEYS && this.consecutiveFailures === 0) {
      const soon = Date.now() + 2_000;
      if (!currentAlarm || currentAlarm > soon) {
        await this.ctx.storage.setAlarm(soon);
      }
      return;
    }

    if (!currentAlarm) {
      await this.ctx.storage.setAlarm(Date.now() + this.getFlushIntervalMs());
    }
  }

  async alarm() {
    if (this.perSite.size === 0) return;
    if (!this.env.INGEST_URL || !this.env.INGEST_TOKEN) {
      this.perSite.clear();
      return;
    }

    const snapshot = Array.from(this.perSite.values()).map((b) => ({
      site: b.site,
      mode: "increment",
      dates: Array.from(b.dates),
      botRows: Array.from(b.bots.values()),
      sectionRows: Array.from(b.sections.values()),
      machineFileRows: Array.from(b.machineFiles.values()),
      meta: {
        firstLogAtUtc: b.firstLogAtUtc,
        lastLogAtUtc: b.lastLogAtUtc,
        totalRawLinesScanned: b.rawLines,
        collectorVersion: this.env.COLLECTOR_VERSION || "cf-tail-2.0.0-do-batch",
      },
    }));
    this.perSite.clear();

    const flushIntervalMs = this.getFlushIntervalMs();
    let retryAfterMs = null;
    let ok = false;

    try {
      const res = await fetch(this.env.INGEST_URL, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          authorization: `Bearer ${this.env.INGEST_TOKEN}`,
        },
        body: JSON.stringify({ sites: snapshot }),
        signal: AbortSignal.timeout(15_000),
      });
      if (res.ok) {
        ok = true;
        this.consecutiveFailures = 0;
      } else {
        const ra = Number(res.headers.get("retry-after"));
        if (Number.isFinite(ra) && ra > 0) {
          retryAfterMs = Math.max(flushIntervalMs, ra * 1000);
        }
        console.error(
          `[ai-crawler-tail] DO flush HTTP ${res.status} (${snapshot.length} sites)`,
        );
      }
    } catch (err) {
      console.error(`[ai-crawler-tail] DO flush failed: ${err?.message || err}`);
    }

    if (!ok) {
      this.consecutiveFailures = Math.min(this.consecutiveFailures + 1, 6);
      if (this.countBufferedKeys() < MAX_BUFFERED_KEYS) {
        this.mergeSites(snapshot);
      }
      const backoffMs =
        retryAfterMs ??
        Math.min(MAX_BACKOFF_MS, flushIntervalMs * 2 ** (this.consecutiveFailures - 1));
      await this.ctx.storage.setAlarm(Date.now() + backoffMs);
      return;
    }

    if (this.perSite.size > 0) {
      await this.ctx.storage.setAlarm(Date.now() + flushIntervalMs);
    }
  }
}
