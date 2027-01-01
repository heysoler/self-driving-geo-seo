# Four SEO Tracks and Safe Auto-Fix Lanes

## Four tracks

1. **Track 1: Category & competitor terms**
   - Pages targeting high-intent category, comparison, and alternatives searches (`/alternatives/*`, `/vs/*`, `/solutions/*`, segmented `Best [Category] for [Use Case] (2026)` comparison guides).
   - Follow anti-self-ranking hygiene: transparent **Disclosure**, semantic SSR comparison `<table>`, objective competitor strengths, zero `#1` / `Best overall` self-praise.
   - Measured by weekly Search Console clicks, impressions, CTR, and AI citation mentions.
2. **Track 2: Template, tool & intent landing pages ("One Question, One Page")**
   - Actionable pages for specific jobs-to-be-done and niche pain points (`/templates/*`, `/use-cases/*`, `free`, `no watermark`, `photo to ...`), with `<title>`/`<h1>` aligned directly to buyer phrasing for Perplexity & ChatGPT.
   - **Fastest Inner-Page Topic Filter**: prioritize **GSC queries with Impressions > 200 and Rank #8–30 landing on the homepage without a dedicated page** (Google already trusts your domain for that query), plus competitor pages ranking #5–20 and seasonal/holiday events.
   - **3-Tier Internal Linking to Feed the Homepage**: (1) every inner page links back to the homepage via **top breadcrumbs**, (2) homepage links to newest inner pages for fast crawl/indexation, (3) child subpages link up to parent category pages.
   - **Secondary-Dip Discipline**: after a ranking rebound, expect a temporary **secondary dip**—do **not** panic-edit UI/code during that window.
   - Measured by live page count, organic clicks, AI referrals, and downstream workspace/template starts.
3. **Track 3: Named elsewhere (off-site, backlinks, Social SEO, AI crawler health & AI answers)**
   - Referring domains, domain rating, brand citation share, 4-engine multi-run buyer prompt audits (ChatGPT / Perplexity / Google AI Mode / Gemini) + RDAP emerging-site (<6m) radar, third-party listicle PR outreach, Social SEO & YouTube Chapters (`references/social-seo-cro-exit-playbook.md`), real AI referral prompts, and unified multi-site AI crawler health (`packages/cf-ai-crawler-tail` & `packages/geo-audit`).
   - **5 Paid Backlink Hard Standards (ignore DR alone unless >70)**: (1) monthly traffic **> 20,000** with no recent crash, (2) organic search share **≥ 30%**, (3) `site:` confirms recent new pages are indexed, (4) clean outbound links (no gambling/gray niches), (5) topical relevance.
   - **Atomic Free Backlinks**: classify free backlinks by *product format* (audio, PDF, MCP, Skill, browser extension) rather than generic directories, then expand batches systematically.
   - **Anti-Clone Defense**: regular **Changelog** page + public team/social **`sameAs` schema** + verifiable homepage usage stats + third-party observer analysis backlinks.
   - **DR-Tiered Outreach, Anchor Mix & Backlink Liveness**:
     - **DR Swap Grid**: own `DR < 10` → build content/tools first; `DR 10–19` → link-in-body swap inside existing articles; `DR >= 20` → 900-word ready-to-publish guest article (0 sales pitch in first 200 words, 4 cited numbers, 1 mid-body brand link, 5-item checklist) or **Top 10 Ranking Swap**. Exclude `write for us` / link-farm sites and prospects with `DR > 3x` yours.
     - **70-Word Value-First Cold Pitch**: 5 lines max (1 verbatim fact from their page, 1 concrete reader benefit, exact link spot/article offer, what you give back first, 1 closed Yes/No question; zero flattery, never mention paying).
     - **Anchor Text Safety Mix**: keep **Exact Match `<= 10%`** (target mix: ~30% topical, ~30% branded, ~22% generic, ~15% bare URL).
     - **Weekly Backlink Liveness Check**: re-crawl placed backlinks weekly to catch silent removals (`LOST`), `rel` flips (`nofollow`/`sponsored`), `404 GONE`, or deindexing.
   - Technical GEO baseline (see `references/ai-crawler-geo-playbook.md`): zero Cloudflare Managed `robots.txt` injection, `robots.txt` maximizes AI crawler access (only block pure SEO scrapers `MJ12bot`, `DotBot`), `/llms.txt` & `/llms-full.txt` return `200 text/plain`, zero-drift plain SSR pricing `<table>`, zero anonymous API 401s, fast 10B `404` for `.env`/`.git` probes, and `ai-crawler-tail` attached on Day 1 for Cloudflare Workers sites.
4. **Track 4: Pages already ranking (position 4 to 15)**
   - Non-homepage pages outside Tracks 1 and 2 sitting at average Google position 4 to 15.
   - Highest near-term ROI for title/meta alignment, FAQ schema, Answer-First first sentence, and internal links.

## Safe auto-fix lanes (bundled into one daily rolling draft)

- **Lane A (Mechanical & GEO Readiness)**: missing or duplicate `<title>` / `<meta name="description">`, canonical URL normalization, valid FAQPage / BreadcrumbList / Offer JSON-LD, broken internal links, missing OG/Twitter preview tags, `/llms.txt` & `/llms-full.txt`, zero-drift plain SSR pricing `<table>`, localized AI-referral prompt survey, anonymous API 401 guards, fast 10B `404` probe blockers, and `ai-crawler-tail` hookup.
- **Lane B (Copy alignment & GEO Content)**: rewriting page title/meta description/H1 to match real Search Console & AI-referral query phrasing on position 4–15 pages; Answer-First lead sentence + inline evidence; anti-self-ranking Disclosure & objective comparison copy.

## Never auto-shipped without explicit separate approval

- `robots.txt` or `noindex` changes
- Deleting or redirecting live traffic-bearing URLs
- Deferring or modifying analytics/ad conversion pixels
- Brand-new long-form pages (deliver as GSC-first drafts following `references/gsc-article-writing-playbook.md`: pos 1–30 cannibalization stop-gate, 4–8 real-URL internal links prioritizing conversion / pos 11–30 / >200 impr & <1% CTR pages, TL;DR + Answer-First block, anti-AI-slop voice, strict fact safety, and Self-QA)
