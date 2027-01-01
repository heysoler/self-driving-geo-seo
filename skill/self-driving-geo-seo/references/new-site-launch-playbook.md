# Stage 0: New-Site Launch & Cold-Start Playbook (0 → 1)

Standard operating reference for launching brand-new EMD, SaaS, and tool sites before they enter the ongoing **Find → Draft → You publish → Watch** loop.

Adapted from `@Niche_Lion` (Dan Shuttleworth)'s new-site launch checklist and fused with EMD brand-regex rules, Track 3 Day-1 GEO readiness (`references/ai-crawler-geo-playbook.md`), and GSC-first content scaling (`references/gsc-article-writing-playbook.md`).

---

## Phase 0A — Pre-Launch Research, IA & Staging Build (Keep Unindexed!)

1. **Pre-Domain Keyword Vetting & Monetization Gate** (mandatory before buying any domain — see `references/keyword-vetting-monetization-playbook.md`):
   - Clear the **4 Kill-Switch Red Lines** (paid API vs free top SERP, Google AI Overview 1-shot answers, 7–10d social spikes, big-tech/model trademark domains).
   - Verify **3 Pillars**: Real Traffic (90d/12m Trends ≥ 20% evergreen baseline + task-based intent), Real Competition (manual incognito Google Pages 1–2 weak spots > blind KD), and Real Monetization (L3 workflow blockers / L4 finance-compliance, active 7d Google Ads spend, $9.9+/$19+ pricing power, AI-immunity).
   - **3/3 pass → buy domain; 2/3 pass → test 2 weeks as an inner page on an existing site in GSC before buying a standalone domain; ≤1/3 → kill.**
2. **EMD Domain Selection (When Applicable)**:
   - Prefer an Exact Match Domain (EMD) when available for focused single-purpose tools.
   - Register the domain's bare-brand regex in `config/sites.config.json` so spaced generic queries remain non-brand in reporting.
3. **Topical Map & Shallow Site Architecture (≤ 3 Clicks)**:
   - Map out the full topical cluster (core tool pages, intent landing pages, segmented comparisons, how-to guides) before coding.
   - Enforce **shallow click depth**: every important money/tool/category page must be reachable within **3 clicks of the homepage**.
4. **Build in Staging or `noindex` Environment (Critical Rule)**:
   - **Never let Googlebot crawl a half-built site.** Keep the site behind staging auth or `noindex` during development.
   - *Why*: If Google crawls mid-development and sees thin/unfinished templates, it forms a weak topical judgment and can delay re-crawling/ranking for months.
5. **Trust & E-E-A-T Pages**:
   - Ship complete **About, Contact, Author, Privacy, and Terms** pages before launch (plus transparent **Disclosure** blocks on comparison/listicle pages).
6. **Pre-Launch First-Principles UI/UX & Interaction Polish (Anti-Template-Slop Gate)**:
   - Before flipping to indexable, walk through your staging site AND 2–3 top competitors as a real user on desktop + mobile (not just static screenshots).
   - Output a concrete **Design Token spec** (palette CSS variables, modern sans-serif typography, 4px/8px spacing, desktop 1160–1240px container / 52–56px CTA, mobile 20–24px padding / **≥44px tap targets** / zero horizontal overflow) and explicit **click-to-state interaction specs** (every click defines feedback + result state + next CTA). Never copy competitor code, images, logos, or copy.

---

## Phase 0B — Day-1 Launch Critical Mass & Technical Flip

1. **Launch with 50–75 Pages on Day 1** (or complete core tool + intent/use-case matrix):
   - Give Google and AI crawlers a complete, coherent topical footprint on the very first crawl rather than launching a 3-page shell.
2. **Flip to Indexable on Launch Day**:
   - Remove staging auth / `noindex` cleanly on launch day and verify HTTP `200`, valid canonicals, and SSR `<head>` tags with a `Googlebot` UA.
3. **Day-1 Analytics, Webmaster & Indexing Setup**:
   - Connect **Google Search Console (GSC)**, **GA4**, and **Bing Webmaster Tools** (unlocks Bing's **AI Performance** citation loop for Copilot/ChatGPT).
   - Submit **XML `sitemap.xml`** in both GSC and Bing Webmaster Tools.
   - Trigger **IndexNow** (`node packages/indexnow-fleet/push-all.mjs`) to accelerate initial URL discovery.
4. **Day-1 GEO & AI Crawler Readiness** (full details in `references/ai-crawler-geo-playbook.md`):
   - Disable Cloudflare `AI Crawl Control -> Enable Bot Preference Sync` (zero Managed `robots.txt` injection).
   - Deploy hardened `robots.txt` (**allow** AI search/assistant/pretraining crawlers; only block pure SEO scrapers `MJ12bot`, `DotBot` and private `/api/` `/admin` paths).
   - Ship `200 text/plain` `/llms.txt` & `/llms-full.txt`, zero-drift plain SSR pricing `<table>`, anonymous API `401` guards, and fast 10-byte `404` probe blockers.
   - Attach Day-1 telemetry (`tail_consumers: [{ "service": "ai-crawler-tail" }]` on Cloudflare Workers, or Nginx access log collection on VPS).
5. **Programmatic / Directory Indexation Gate & Anti-Crawl-Trap Rules**:
   - **Delete-Prose Test**: if deleting all AI paragraphs leaves an empty shell without structured buyer specs (pricing, limits, verified facts, comparison table, filters), the page is thin and must NOT be indexed.
   - **DB-Enforced Indexation Gate**: enforce `completeness_score >= 70` (AI prose = 0 pts; only structured verified fields + `evidence_url` + fresh `last_verified_at` score) and hub `>= 3` eligible items -> `index, follow` + Sitemap; 0–2 items -> `HTTP 200 + noindex, follow` (never block `noindex` URLs in `robots.txt`); permanently removed -> `410`; DB outage -> `503` without touching Sitemap.
   - **Indexable Filters vs Crawl Traps**: whitelisted search-demand dimensions get clean static URLs + `<a href>`; user-preference filters (`?sort=`, `?budget=`, `?q=`, multi-select) stay query params + `button/form` + `noindex, follow` + canonical to parent hub.
   - **Zero-Volume Commercial Override**: never auto-`noindex` a 3–5 word commercial pattern (`platform/tool + use-case/city`) just because keyword tools report `0` volume—if the parent pattern has proven CPC and a 30s Google check shows tool/directory pages on Page 1, ship it once `>= 3` verified items exist.
   - **90-Day Transition Discipline**: after launching or restructuring a hub, expect a ~90-day transition window; avoid rewriting titles/templates every 2 weeks (which resets the clock).

---

## Phase 0C — First 90 Days Cold-Start Velocity & Off-Site Authority

1. **Slowly Scale Content Velocity**:
   - Ramp publishing cadence gradually after the Day-1 50–75 page launch rather than blasting erratic bulk dumps.
   - As soon as GSC starts recording impressions, switch new articles to the **GSC-First Writing Workflow** (`references/gsc-article-writing-playbook.md` + `scripts/gsc_article_brief.py`) to prevent pos 1–30 cannibalization and push internal links to Page-2 (pos 11–30) and low-CTR pages.
2. **Foundational Backlinks, Citations & Niche Directories**:
   - Build clean foundational citations and submit to relevant **niche / AI / SaaS directories** (and Product Hunt / G2 / Google Play where appropriate).
3. **Reverse-Engineer Competitor Backlink Profiles**:
   - Audit top competitors' referring domains and high-AI-citation third-party roundups; queue outreach targets in your backlink tracker.
4. **Multi-Platform Social Footprint (Weekly Cadence)**:
   - Claim official brand profiles across relevant social platforms and **post at least weekly** to build brand/entity consistency (prioritize YouTube demo/comparison videos for Google AI Mode & Gemini visibility).
5. **Track Leading Signals Through the Cold-Start Plateau**:
   - New sites often stay flat for months before hitting a hockey-stick inflection. Do not panic-delete or redirect pages during the plateau—monitor AI crawler hits (`packages/cf-ai-crawler-tail`), indexation ratio, and Bing AI Performance while GSC matures.

---

## Day-1 Launch Sign-Off Checklist

- [ ] Competitor/SERP difficulty research + topical map completed; low-competition, high-intent targets prioritized.
- [ ] Built in staging/`noindex`; **50–75 quality pages** ready on launch day; important pages within **≤ 3 clicks** of homepage.
- [ ] About, Contact, Author, Privacy/Terms trust pages live.
- [ ] Staging `noindex` removed on launch day; HTTP 200 + `Googlebot` UA `<head>` verified.
- [ ] **GSC + GA4 + Bing Webmaster Tools** connected; XML `sitemap.xml` submitted; IndexNow triggered.
- [ ] **GEO Day-1 baseline** verified (`robots.txt`, `/llms.txt`, `/llms-full.txt`, SSR pricing `<table>`, `ai-crawler-tail`).
- [ ] Foundational citations, niche directory submissions, competitor backlink reverse-engineering, and weekly social cadence scheduled.
