---
name: self-driving-geo-seo
description: >-
  Run the four-step Self-Driving GEO & SEO loop (Find, Draft, You publish, Watch)
  across websites using Google Search Console data, four parallel SEO/GEO tracks,
  one daily rolling auto-fix draft branch (seo/daily-rolling-draft), and 14-day
  post-publish regression monitoring. Use whenever auditing GSC performance,
  prioritizing position 4-15 quick wins, auditing GEO/AI crawler readiness,
  preparing safe SEO/GEO PRs (Lane A mechanical + Lane B copy alignment), or
  verifying shipped changes.
---

# Self-Driving GEO & SEO Pipeline

Adapted from `KylonAI/self-driving-seo` and extended for multi-site SEO + GEO (Generative Engine Optimization) operations with persistent state in `$SEO_DATA_DIR` (default: `./data/`).

## Core Operating Rules (Guardrails)

1. **Separate brand from non-brand.** Always maintain an explicit brand regex per site (brand name, domain, misspellings) in `config/sites.config.json` so non-brand numbers stay honest. For exact-match generic domains (e.g., `pdfmerger.example`, `videoeditor.example`), treat spaced generic queries (`pdf merger`, `video editor`) as non-brand and only bare domain/brand tokens (`pdfmerger`, `videoeditor`) as brand.
2. **One daily rolling draft per site.** Bundle all safe mechanical (Lane A) and copy-alignment (Lane B) edits for a site into a single branch (`seo/daily-rolling-draft`). If yesterday's rolling draft is still unmerged, reuse that same branch instead of creating parallel SEO PRs.
3. **Human-gated publish & hard boundaries.** AI edits, tests, and verifies; a person reviews once and merges/publishes. **Never** automatically:
   - Modify `robots.txt` or add `noindex` to live traffic-bearing URLs
   - Delete or redirect live traffic-bearing URLs
   - Defer or alter analytics/ad conversion pixels without CrUX field data and explicit approval
   - Auto-publish brand-new long-form articles without editorial review
4. **Never write silent zeroes.** Google Search Console lags 2–3 days. Missing counts or incomplete post-publish windows must report `waiting_for_data` (never coerce missing values to `0`); failed data fetches must return `ok: false`. Confirmed `0` counts on a complete window still trigger rollback alerts.
5. **14-day post-publish watch.** Every shipped batch logs its live date, target URLs, and 7-day/28-day pre-publish baseline in `$SEO_DATA_DIR/keyword_desk.json`, then checks live HTML tags (HTTP 200, `<title>`, `<meta name="description">`, `canonical`, valid `JSON-LD`) and post-publish traffic for 14 days (alerting on broken tags or >25% confirmed drop).
6. **Verify live `<head>` with Googlebot UA on Next.js sites.** Next.js 15+ streams metadata into `<body>` for regular browser UAs unless matched by `htmlLimitedBots`. Always verify `<title>` and `rel="canonical"` inside `<head>` using a Googlebot User-Agent, and check if the repo has a generated content bundle step after editing editorial JSONs.

## The Four-Step Loop

### Stage 0: Pre-Domain Vetting & New-Site Launch (0 → 1)
See `references/keyword-vetting-monetization-playbook.md` & `references/new-site-launch-playbook.md`:
- **Pre-Domain Vetting Gate (Never Hoard Domains)**: before registering any domain or coding, kill keywords hitting the **4 Red Lines** (paid API vs free top SERP, Google AI Overview 1-shot answers, 7–10d social meme spikes, big-tech/model trademark domains). Score the **3 Pillars**: (1) Real Traffic (90d/12m Trends ≥20% evergreen baseline + task-based tool intent + 5–10 long-tail clusterability), (2) Real Competition (incognito Google Pages 1–2 weak spots: content-vs-tool mismatch, big-site inner pages, `<1y`/broken/free-subdomain SERP, non-EN blue ocean), (3) Real Monetization (prefer **L3 workflow blockers** / **L4 finance-compliance** over L1/L2 free-mindset; verify 7d Google Ads Transparency spend, $9.9+/$19+ pricing power, and AI-immunity). **3/3 → buy domain; 2/3 → test 2 weeks as an inner page on an existing site in GSC first; ≤1/3 → kill.**
- **Pre-Launch & Day-1 Launch**: topical map, shallow IA (**important pages ≤ 3 clicks from homepage**), trust pages (**About, Contact, Author, Privacy/Terms**), and **build in staging/`noindex`** so Google never crawls a half-built site. Ship **50–75 quality pages** on launch day, flip to indexable, connect **GSC + GA4 + Bing Webmaster Tools**, submit XML `sitemap.xml`, trigger IndexNow (`packages/indexnow-fleet/push-all.mjs`), and complete the Day-1 GEO baseline (`robots.txt`, `/llms.txt`, SSR pricing `<table>`, `cf-ai-crawler-tail`).
- **Days 1–90 Cold-Start**: scale content velocity gradually (switching to `scripts/gsc_article_brief.py` once GSC impressions appear), build foundational citations & niche directory submissions, reverse-engineer competitor backlink profiles, and post at least weekly across claimed social profiles.

### Step 1: Find (Weekly or On-Demand Audit)
- Input: live GSC Search Analytics API (preferred, automated across all verified properties via OAuth) or GSC 28-day exports (`*.zip`).
- Run the automated full-fleet GSC Search Analytics audit & 14-day Watch sync (outputs `$SEO_DATA_DIR/gsc-analytics-latest.md` + `.json`, Track 4 pos 4–15 quick wins, and cross-site cannibalization):
  ```bash
  node packages/gsc-fleet/fetch-gsc-analytics.mjs --update-desk
  ```
- Or run the batch analyzer on exported GSC zips:
  ```bash
  python3 skill/self-driving-geo-seo/scripts/audit_gsc_zips.py \
    --input-dir /path/to/gsc-zips \
    --out-json ./data/latest_audit.json
  ```
- Or compute a strict 4-week non-brand linear curve from weekly JSON exports:
  ```bash
  python3 skill/self-driving-geo-seo/scripts/weekly_scoreboard.py \
    --brand-regex "acme[- ]?tools|acmetools" \
    --weeks /path/to/weeks.json
  ```
- Classify non-brand performance into the **Four Tracks** (see `references/four-tracks.md`):
  - **Track 1**: Category, comparison, review & alternatives pages (`/alternatives/`, `/vs/`, `/hub/*-review`, segmented `Best X for Y`)
  - **Track 2**: Tools, templates, intent landing pages ("one question, one page": `/tools/`, `/templates/`, `/use-cases/`)
  - **Track 3**: Off-site mentions, referring domains & AI answer engine visibility (powered by `packages/cf-ai-crawler-tail` + `packages/geo-audit/audit-geo-readiness.mjs` + 4-engine multi-run prompt audits & RDAP new-site radar; see `references/ai-crawler-geo-playbook.md`)
  - **Track 4**: Existing pages sitting at **average Google position 4 to 15** with high impressions and low CTR (highest near-term ROI)
- Run the fleet GEO readiness audit:
  ```bash
  node packages/geo-audit/audit-geo-readiness.mjs
  ```
- For priority sites, run a **4-engine multi-run GEO baseline** (10–20 real buyer prompts × ChatGPT / Perplexity / Google AI Mode / Gemini, 5–10 runs to counter <40% answer overlap) + **RDAP domain-age lookup** on emerging competitors (<6 months old) to extract top-cited third-party PR targets and winning landing-page patterns.
- To bootstrap **AI search fan-out queries + buyer prompts** for a site or competitor URL (especially cold-start sites), run the optional `aeo-prompt-research` bridge (always `--dry-run` first; requires `SANDBASE_API_KEY` for live runs, or pass `--report-json` to triage an exported report offline):
  ```bash
  python3 skill/self-driving-geo-seo/scripts/prompt_research_bridge.py \
    --url https://acme-tools.example --mode standard --dry-run
  ```
  It cross-references discovered queries against `gsc-analytics-latest.json` (and optional `--gsc-queries-csv`) to route items into **Track 4 / Lane B (Refresh Existing — Cannibalization Gate)**, **Track 1 + Track 3 (Segmented `Best X for Y` + Off-Site PR)**, **Track 2 (`One Question, One Page`)**, and a ready-to-use **Top 20 4-Engine GEO Buyer Prompt Set**.
- Flag cross-site query cannibalization, `http://` or `www.` canonicalization leaks, Cloudflare Managed `robots.txt` / AI Crawl Control blocking (`GPTBot`, `CCBot`, `ClaudeBot`, `PerplexityBot`), missing/soft-404 `/llms.txt` or `/llms-full.txt`, missing bare-HTML SSR pricing `<table>`, self-ranking `#1`/`Best overall` listicles, sites with AI 4xx > 5%, and anonymous frontend API `401` noise.

### Step 2: Draft (One Daily Rolling Branch)
- Pick one target site at a time and check out/reuse `seo/daily-rolling-draft`.
- Apply only safe **Lane A** and **Lane B** fixes:
  - **Lane A (Mechanical & GEO Readiness)**: fix truncated/malformed `<title>` tags, missing/weak `<meta name="description">`, canonical normalization, valid `FAQPage` / `BreadcrumbList` / `Article` / `Offer` JSON-LD (consistent with visible page content), broken internal links, missing OG tags, missing/soft-404 `/llms.txt` & `/llms-full.txt`, **zero-drift plain SSR pricing `<table>`** (derived from live pricing catalog so specs/prices are readable without JS), **AI-referral single-question prompt survey** (detecting `chatgpt.com`/`perplexity.ai`/`claude.ai`), anonymous frontend API `401` guards, fast 10-byte `404` probe blockers (`/.env`, `/.git`, `/wp-login.php`), and attaching `tail_consumers: [{ "service": "ai-crawler-tail" }]` on Cloudflare Workers sites.
  - **Lane B (Copy Alignment & GEO Content)**:
    - Rewrite `<title>`, `<meta name="description">`, and H1 on position 4–15 pages to match exact Search Console / AI-referral query phrasing and raise CTR.
    - **Answer-First & Inline Evidence**: put concrete definition, pricing, and key numbers in the first sentence; keep quantified evidence/third-party citations inline next to claims (never buried in footers or images).
    - **One Question, One Page**: align niche pain-point landing pages (`free`, `no watermark`, `photo to ...`, platform-specific) directly to buyer questions for Perplexity & ChatGPT.
    - **Anti-Self-Ranking Listicle Rule**: write segmented `Best [Category] for [Use Case] (2026)` comparisons rather than generic self-ranked Top 10s; remove `#1` / `Best overall` / `ranks first` self-praise, add transparent **Disclosure**, render semantic SSR comparison `<table>`, and state competitors' genuine strengths objectively.
  - **New Article Drafting (GSC-First Editorial Drafts — Human-Gated, see `references/gsc-article-writing-playbook.md`)**:
    - **Read GSC Before Writing**: run `scripts/gsc_article_brief.py` on the site's GSC export first; normalize URLs (strip params), exclude non-target locales/staging/branded queries.
    - **Hard Cannibalization Gate**: if an existing URL already gets impressions for the topic's main queries in **positions 1–30**, **STOP** writing a new article and refresh that existing URL instead (citing URL + metrics).
    - **Evidence-Based Internal Linking (4–8 Real URLs)**: prioritize conversion/product pages, **Page-2 pages (avg position 11–30)**, and **high-impression, low-CTR pages (>200 impr, CTR <1%)**; derive natural anchors from target pages' real ranking queries (no repeated exact-match anchors, never link competing-intent pages, never invent URLs).
    - **Structure, Voice & Fact Safety**: intent-matched TL;DR + 2–4 sentence Answer-First block, ≤3 short intro paragraphs, primary keyword in H1 & first 100 words, real-query question H2s & FAQs, zero AI-slop banned phrases, zero invented facts (`free trial ≠ free`; flag missing facts), and mandatory output bundle (Markdown + Meta ≤60/155 chars + Internal Link Evidence Table + Asset/Fact-Check Notes + Self-QA).
- Run unit tests / typecheck / site content bundlers before committing. Revert immediately if any check fails.
- Record the action and pre-publish baseline in `$SEO_DATA_DIR/keyword_desk.json` (schema in `references/keyword-desk-schema.json`).

### Step 3: You Publish (Human Review Gate)
- Present a concise diff summary, verification results, and target URLs to the user.
- Wait for the human owner to review and merge/deploy.
- For UI-visible GEO changes (pricing tables, comparison tables, AI-referral surveys, multi-locale copy), verify **bare no-JS HTML (`GPTBot` UA)** AND **live browser rendering** (desktop + mobile + key locales) before declaring done.

### Step 4: Watch (14-Day Post-Publish Guardrail + Off-Site Loop)
- After merge/deploy, run `watch_guardrail.py` daily for 14 days directly against `keyword_desk.json` (uses Googlebot UA by default and checks `<title>`/`canonical` inside `<head>`):
  ```bash
  python3 skill/self-driving-geo-seo/scripts/watch_guardrail.py \
    --keyword-desk ./data/keyword_desk.json
  ```
- Keep live HTML checks running from day 1 (`HTTP 200`, `<title>`, `<meta name="description">`, `canonical`, valid `JSON-LD`, plus bare-HTML SSR `<table>`/Answer-First checks), supplement GSC's 2–3 day lag with live AI crawler volume and AI 4xx % from `packages/cf-ai-crawler-tail`, and evaluate GSC click/impression deltas once the reporting lag completes.
- Track off-site GEO follow-ups (high-citation third-party listicle PR outreach for ChatGPT; YouTube demo/comparison videos & Google Play/G2 entity signals for Google AI Mode & Gemini).
- If a tag breaks, AI 4xx spikes > 5%, a Google Core/Spam update hits, or finalized traffic drops >25% vs baseline, do **not** blindly revert or blame mobile from raw clicks alone—run the structured diagnosis in `references/traffic-drop-diagnosis.md` before deciding `Revert`, `Lane A/B Fix`, `Fix product/UX`, or `Keep watching`.

## References & Scripts

- References in this skill:
  - `references/keyword-vetting-monetization-playbook.md`
  - `references/new-site-launch-playbook.md`
  - `references/four-tracks.md`
  - `references/ai-crawler-geo-playbook.md`
  - `references/gsc-article-writing-playbook.md`
  - `references/social-seo-cro-exit-playbook.md`
  - `references/traffic-drop-diagnosis.md`
  - `references/keyword-desk-schema.json`
- Scripts in this skill (Python 3.10+, stdlib only):
  - `scripts/audit_gsc_zips.py`
  - `scripts/gsc_article_brief.py`
  - `scripts/prompt_research_bridge.py`
  - `scripts/weekly_scoreboard.py`
  - `scripts/watch_guardrail.py`
