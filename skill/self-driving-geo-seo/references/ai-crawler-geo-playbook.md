# AI Crawler Readiness & Multi-Site GEO Playbook

Standard operating reference for Track 3 (AI Answer Engine & Crawler Visibility) across Nginx/VPS and Cloudflare Workers sites.

## 1. Unified Multi-Site Telemetry Architecture

- **Ingest Endpoint**: deploy your own webhook or database ingest endpoint (`POST $INGEST_URL` with Bearer `$INGEST_AUTH_TOKEN`), supporting:
  - `mode: "replace"` — idempotent full-day scans from Nginx/VPS access logs (via cron).
  - `mode: "increment"` — atomic real-time streaming deltas from the shared Cloudflare Tail Worker (`packages/cf-ai-crawler-tail`) attached to your Cloudflare Workers sites (`tail_consumers: [{ "service": "ai-crawler-tail" }]`).
- **GEO Readiness Audit**:
  ```bash
  node packages/geo-audit/audit-geo-readiness.mjs
  ```
  Probes all active domains in `config/sites.config.json` (locally by default, or via an optional `--ssh-host <alias>` remote probe host when local egress is unreliable).

## 2. P0 Crawler & GEO Readiness Checklist (Every Site & New Launches)

1. **Zero Cloudflare Managed `robots.txt` Injection**:
   - Check `/robots.txt` for `# BEGIN Cloudflare Managed content` or `Content-Signal:`.
   - If present, disable `AI Crawl Control -> Preferences -> Enable Bot Preference Sync` in Cloudflare Dashboard for that zone (it silently injects `Disallow: /` for `GPTBot`, `ClaudeBot`, `Google-Extended`, etc.).
2. **Hardened `robots.txt` (Maximize Global + Regional AI Access, Cut Pure Scrapers)**:
   - Explicitly **allow** AI Search, AI Assistant, AI Agent, and Pretraining crawlers:
     - **Global AI Search / Assistant / Agent**: `OAI-SearchBot`, `ChatGPT-User`, `GPTBot`, `PerplexityBot`, `Perplexity-User`, `Claude-SearchBot`, `Claude-User`, `ClaudeBot`, `Googlebot`, `Google-Extended`, `Google-CloudVertexBot`, `Applebot`, `bingbot`, `CCBot`, `GrokBot`, `MistralAI-User`, `DuckAssistBot`, `Meta-ExternalFetcher`, `Amazonbot`.
     - **Regional Search & AI (optional if serving CN/APAC users)**: keep `Bytespider`, `PetalBot`, `Baiduspider`, `Sogou`, `YisouSpider` allowed.
     - Never block `CCBot` (Common Crawl) on public SaaS/tool sites—blocking it removes the site from foundation model pretraining corpora.
   - Only **block** pure zero-conversion SEO bandwidth scrapers (`MJ12bot`, `DotBot`) and private/auth paths (`/api/`, `/admin`, `/my-*`, `/workspace`).
   - **Never** block `noindex` URLs in `robots.txt` (Googlebot must crawl the page to read `noindex`).
   - *Guardrail*: Modifying `robots.txt` on live traffic-bearing sites requires human approval; applying it on brand-new site launches is standard Day-1 setup.
3. **Machine Discovery Files (`/llms.txt` & `/llms-full.txt`)**:
   - Both MUST return `HTTP 200` with `Content-Type: text/plain; charset=utf-8` (verify body does **not** start with `<!DOCTYPE` / `<html` — watch out for Next.js/SPA soft-404 rewrites!).
   - Ground every fact (routes, features, pricing tiers, languages, contact email `support@<domain>`) strictly in the live site and `sitemap.xml`.
   - On VPS Nginx sites behind `0750` app directories: serve static discovery files via Nginx `location = /llms.txt` / `/llms-full.txt` aliasing a world-readable directory (`0755` dir, `0644`), never directly inside `0750` app dirs (`www-data` gets 403).
4. **Zero Anonymous API 401 Noise**:
   - Never fire unauthenticated background fetches on public/landing pages that return `401` to bots or browsers:
     - `/api/signin/status` → return `200 {"authenticated": false}` when logged out.
     - Private task hooks → guard frontend callers with `if (!user) return;` while keeping API-level `401` auth checks intact.
5. **Fast 10-Byte `404` for Sensitive Scanner Probes**:
   - Block `/.env*`, `/.git/*`, `/.aws/*`, `/.svn/*`, `/wp-login.php`, `/wp-admin/*`, `/xmlrpc.php`, `/config.{json,yaml,yml,php,ini}`, and `*.php` BEFORE SSR/DB execution:
     - VPS Nginx: return `404` directly (never use `return 444` behind Cloudflare, which surfaces as HTTP `520`).
     - Cloudflare Workers / Next.js middleware: return `new Response("Not Found\n", { status: 404, headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "public, max-age=3600" } })`.
6. **Day-1 Monitoring Hookup for Any New Site**:
   - **Cloudflare Workers site**: add `"tail_consumers": [{ "service": "ai-crawler-tail" }]` to `wrangler.jsonc` / `wrangler.toml`.
   - **VPS Nginx site**: enable dedicated per-site `access_log` with real-IP restoration behind Cloudflare and schedule periodic log parsing to your ingest endpoint.

## 3. Anomaly Thresholds (Watch Phase)

| Signal | Threshold | Action |
|---|---|---|
| Site AI 4xx rate | **> 5%** (with ≥ 20 AI hits in 48h) | Inspect top 4xx sections; fix broken chunks/routes, unguarded 401s, or stale sitemap URLs. |
| Site AI 5xx count | **> 0** sustained | Inspect Worker/VPS upstream timeouts or SSR exceptions immediately. |
| Zero telemetry on live CF site | **0 bot hits for > 48h** | Verify `tail_consumers` is present in deployed Wrangler config. |
| Cloudflare Managed `robots.txt` reappears | **Any match** | Turn off `Enable Bot Preference Sync` in Cloudflare AI Crawl Control. |
| AI bot drop vs 7d baseline | **> 50% drop** on `OAI-SearchBot` / `PerplexityBot` / `ClaudeBot` | Verify `robots.txt`, WAF/Bot Fight Mode, and `sitemap.xml` HTTP 200. |

---

## 4. On-Page GEO Content & Anti-Self-Ranking Standards

1. **SSR / Static Bare-HTML Readability**: Most AI crawlers do not execute JS. Self-test with JS disabled or `curl -A "Mozilla/5.0 (compatible; GPTBot/1.0)"`: H1, core value proposition, and pricing must exist in bare HTML.
2. **Answer-First First Sentence**: Never open with generic AI fluff ("With the rapid development of AI..."). Put concrete definition, starting price, credits/seats, and billing terms in sentence 1.
3. **Numbers + Use Cases & Zero-Drift Plain SSR Pricing `<table>`**: Never hide specs/prices inside images or JS-only sliders/tabs. Keep visual cards/toggles for users, and render an SSR semantic HTML `<table>` derived directly from the authoritative pricing catalog (zero drift) so stripping tags leaves exact prices and credit counts intact.
4. **Inline Evidence Next to Claims**: Keep quantified metrics and third-party benchmark links immediately next to the claim sentence—never dump citations into footers.
5. **Anti-Self-Ranking Segmented `Best X for Y` Rule**:
   - Do **not** publish generic Top 10 lists that rank your own tool `#1` / `Best overall`—ChatGPT and Claude now strip self-promotional brands while still recommending the competitors listed in your article.
   - Instead, publish **segmented scenario comparisons** (`Best [Category] for [Specific Use Case] (2026)`), include a transparent **Disclosure** block, render a semantic SSR comparison `<table>` with **reproducible same-input test evidence** (free quota, resolution, watermark policy, **official product link**, and **verified date**), and state every competitor's genuine strengths and trade-offs objectively.
6. **Real AI-Referral Prompt Capture & Reddit Mining**: Never guess what users ask ChatGPT/Perplexity. Detect visitors arriving from `chatgpt.com`, `perplexity.ai`, `claude.ai`, `gemini.google.com`, etc., show a lightweight localized single-question prompt survey ("How did you ask AI when it recommended us?"), and feed verified real queries back into landing page copy. For cold-start sites without survey data yet, mine real recommendation threads via `site:reddit.com "<use case>" "free"`.
7. **Competitor-vs-Own Gap Audit Prompt**: When an AI engine repeatedly cites a competitor's tool page instead of yours, feed both URLs/pages to the model and ask: *"For this exact requirement, which would you recommend? List the verbatim text & links supporting your decision, what features I am missing, which existing features I failed to state clearly, and mark anything unverifiable."*
8. **Bing Webmaster Tools `AI Performance` (Grounding Queries) & GA4 `AI Assistant` Channel**:
   - ChatGPT web search relies heavily on Bing. Submit Bing + IndexNow on Day 1, and monitor **Bing Webmaster Tools → AI Performance** for total Copilot/Bing AI citations, cited pages, and **grounding queries**.
   - In **GA4 Traffic Acquisition**, monitor the native **`AI Assistant`** channel alongside your own AI-referral surveys.
   - Brand-new domains (<24h) often get only the homepage indexed while inner pages remain "discovered, not crawled"—causing ChatGPT to mention the brand yet refuse to recommend it (`"cannot open"`). Prioritize expanding already-cited URLs first.
9. **Off-Site Citation Reality & GSC Social Binding**:
   - A majority of AI citations come from third-party communities/UGC/reviews rather than official brand sites; YouTube brand mentions and all-web brand mentions correlate strongly with AI visibility.
   - Bind official **YouTube / TikTok / IG / X** profiles inside **Google Search Console (Platform Properties)** and execute the Social-to-GEO loop in `references/social-seo-cro-exit-playbook.md`.

---

## 5. Four-Engine Visibility Matrix, Multi-Run Audits & RDAP Radar

| AI Engine | Recommendation Preference | New-Site Friendliness (<3–6 mo) | High-Frequency Cited Sources | Winning Play |
| :--- | :--- | :---: | :--- | :--- |
| **Perplexity** | Niche vertical pages matching exact user query | **Very High (9/10)** | Exact-match vertical landing pages / new-site homepages | **One Question, One Page** targeting niche pain points |
| **ChatGPT** | Dispersed #1; favors structured reviews & roundups | **Moderate-High (5/10)** | Third-party vertical media `Best...` roundups + objective own-blog `Best X for Y` | Objective segmented `Best X for Y` + targeted PR to top-cited roundups |
| **Google AI Mode** | Mature tools, mobile apps, Google ecosystem | **Very Low (0/10)** | Google Play listings, YouTube videos, high-DR established sites | YouTube demo/comparison videos + lightweight Google Play apps |
| **Gemini** | Generalist tools, Google ecosystem, high-DR brands | **Very Low (0/10)** | YouTube videos, official high-authority sites, major reviews | Brand entity signals + YouTube + high-DR domain authority |

### 5-Step Off-Site & Citation Audit SOP
1. **Design 10–20 Real Buyer Questions** across 6 intents: category (`best [category]`), conversion (`turn [input] into [output] with ai`), audience/platform (`for tiktok creators`), hard constraints (`free`, `without watermark`, `no editing skills`), niche features, and deliverables. You can auto-seed this list from any own or competitor URL via `scripts/prompt_research_bridge.py` (optionally backed by `aeo-prompt-research`).
2. **Multi-Run 4-Engine Sampling (5–10 Runs)**: Never celebrate a single screenshot (incognito answer overlap across runs is <40%). Query ChatGPT (web), Perplexity, Google AI Mode, and Gemini across multiple runs; log mentioned products, #1 share, and full cited URLs by source type.
3. **RDAP Emerging-Site Radar**: Run RDAP domain registration lookups on non-giant cited domains; flag sites registered within **3–6 months** already winning Perplexity/ChatGPT slots and dissect their Title, H1, above-the-fold structure, and blog templates.
4. **On-Site Intent Matrix**: Ship dedicated "one question, one page" landing pages + objective segmented `Best X for Y (2026)` guides.
5. **Off-Site PR & Ecosystem Assets**:
   - **ChatGPT**: Outreach/submit/sponsor the top 5–10 most-cited third-party vertical media roundups from Step 2.
   - **Google AI Mode & Gemini**: Publish query-matched YouTube comparison/demo videos (with clear timestamps, links, and comparison takeaways) + evaluate Google Play / G2 / Product Hunt listings for flagship products.

---

## 6. Reusable Pre-Publish GEO Checklist & Baseline Template

### Pre-Publish GEO Checklist
- [ ] **Title & H1 match buyer wording** (exact intent phrasing, no generic fluff).
- [ ] **Answer-First lead**: first 1–2 sentences state what it does, pricing/free tier, limits, and ideal use case.
- [ ] **Bare-HTML readable**: verified with `GPTBot` UA (no JS); pricing/comparison specs exist in semantic SSR `<table>`.
- [ ] **Objective comparisons**: segmented `Best X for Y` includes transparent Disclosure, real competitors' pros/cons, and zero `#1` / `Best overall` self-praise.
- [ ] **Crawlable & discoverable**: in `sitemap.xml` and `llms.txt`, HTTP 200, valid canonical, no `noindex`, internal links present.
- [ ] **Freshness**: updated year and quarterly review of pricing/models.

### Per-Site GEO Baseline Audit Template
```markdown
## GEO Baseline Audit: `<domain>` (`YYYY-MM-DD`)
### 1. Buyer Prompt Set (10–20 queries)
1. ...
### 2. 4-Engine Summary (multi-run)
| Engine | Own Mentions | Own #1 | Top-Cited Competitors | Emerging Sites (RDAP < 6m) |
| :--- | :---: | :---: | :--- | :---: |
| ChatGPT | /N | /N | | |
| Perplexity | /N | /N | | |
| Google AI Mode | /N | /N | | |
| Gemini | /N | /N | | |
### 3. Top-Cited Third-Party Roundups (PR Outreach Queue)
| Domain / Platform | Title & URL | Citations | Engine(s) | Status | Next Action |
| :--- | :--- | :---: | :--- | :---: | :--- |
### 4. RDAP Emerging Competitors (< 6 months)
| Domain | Registered | Trigger Prompt | Cited URL / Title Pattern | Reusable Takeaway |
| :--- | :--- | :--- | :--- | :--- |
### 5. Top 3 Next Actions
1. New intent landing page: ...
2. Segmented `Best X for Y` update: ...
3. Third-party PR / YouTube topic: ...
```
