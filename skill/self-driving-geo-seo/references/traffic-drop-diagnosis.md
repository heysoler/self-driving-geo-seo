# SEO Traffic Drop Diagnosis, Google Update Recovery & Product-Led SEO SOP

> **Sources**: [bysocket.com/seo-traffic-drop-diagnosis](https://bysocket.com/seo-traffic-drop-diagnosis/) + `@jakezward` Google Update Recovery 9-Area Triage (`jakeward.io/recovery`)  
> **When to use**: Whenever `watch_guardrail.py` triggers a `>25%` traffic drop alert, a Google Core/Spam update hits a site, a tool page loses non-brand clicks in GSC, or organic traffic grows while task completion/export rate declines (proactive Product-Led SEO check).

---

## 0. Site-Wide Google Update Recovery Triage (61-Check Matrix)

> Adapted from Jake Ward & Ojash Yadav's **61-Check Google Update Recovery Checklist** (`onsite.so/google-update-checklist.md`, 7 core sections = 42 checks + 19 Go-Deeper expert checks). Score every item `Fine`, `Problem`, `N/A`, or `Open` (missing data / needs human read).

### Official Update Comparison Windows (Use Pacific Dates in GSC; Never Include Dotted-Line Incomplete Days)

| Update | Rollout Dates | Compare Before → After (GSC) | Status / Overlap Note |
| :--- | :--- | :--- | :--- |
| **Nov 2026 Core Update** | Nov 10–24, 2026 | `Nov 3–9` vs `Nov 25–Dec 1` | Ready now |
| **Dec 2026 Core Update** | Dec 2–18, 2026 | `Nov 25–Dec 1` vs `Dec 19–25` | Evaluate **only once final (from Dec 26+)**; otherwise mark pending |
| **Dec 2026 Spam Update** | Dec 8–9, 2026 | Same as Dec Core (`Nov 25–Dec 1` vs `Dec 19–25`) | **Overlapped Dec Core** — timing alone cannot isolate Core vs Spam |
| **Jan 2027 Core Update** | Announced Dec 16 | Upcoming | Baseline before rollout |

---

### Core 42 Checks (7 Sections)

#### 01. Did Your Traffic Really Drop? (5 Checks)
- **01.1** Incomplete data in either date range? (GSC dotted line on latest days → wait)
- **01.2** Are after-week clicks significantly lower than normal week-to-week swings?
- **01.3** Were clicks already declining in the weeks *before* the update started?
- **01.4** Did clicks fall more than in the same weeks last year (YoY holiday seasonality by country vs 2025)?
- **01.5** Did Google's Data Anomalies Log flag a reporting change/error on those dates?

#### 02. Is Something Broken? (7 Checks — Rule Out Same-Day Fixes)
- **02.1** Manual action notice in GSC?
- **02.2** Security issue / hacked pages / malware warning in GSC?
- **02.3** Did click-bearing pages get deindexed?
- **02.4** Did **GA4 organic sessions** and **GSC clicks** move in opposite directions?
- **02.5** Did first-dropping pages align with a site deploy (template, nav/menu, redirect, or settings change)?
- **02.6** Does URL Inspection show a **Google-selected canonical** different from your declared canonical?
- **02.7** Do old traffic/backlink-bearing URLs return 404 or redirect to an unrelated page?

#### 03. What Dropped? (7 Checks)
- **03.1** Do the Top 10 losing pages account for most of the drop? (Start with them.)
- **03.2** Did one page type/template (blog, tool, comparison, locale) drop far more than others?
- **03.3** Did **non-branded** queries lose more clicks than branded queries (using one consistent brand regex across both weeks)?
- **03.4** Did one device (mobile vs desktop) or one country drop disproportionately?
- **03.5** Did average position *actually* drop for the same page, query, country, and device?
- **03.6** Did impressions or CTR fall while position held steady? (Demand/SERP/AI Overview compression.)
- **03.7** Is another of your own pages cannibalizing the query with net total clicks down?

#### 04. Is Your Content Thin & Scaled With AI? (7 Checks)
- **04.1** Published thin pages at scale mainly to catch searches?
- **04.2** Published AI content live without human fact-check / editorial review?
- **04.3** Zero information gain ("swap a competitor's logo and nobody would notice")?
- **04.4** Near-duplicate programmatic city/keyword pages differing by only a few tokens?
- **04.5** Fails search intent (reader bounces back to Google to finish the task)?
- **04.6** Answer buried under AI filler (padded intros, bulk generic FAQs)?
- **04.7** Outdated or wrong prices, dates, versions, or facts?

#### 05. Why Did Others Outrank You? (5 Checks)
- **05.1** Has search intent shifted toward a different page format (e.g., interactive tool or product page)?
- **05.2** Are AI Overviews, ads, or SERP features pushing your listing below the first screen?
- **05.3** Is your title or snippet outdated/incomplete compared to rival listings?
- **05.4** Does the top result complete the user's job in fewer steps or cover something you missed?
- **05.5** Do ads, pop-ups, slow loading, or layout shifts hurt the mobile experience?

#### 06. Spam Rules (6 Checks — Mandatory When Spam Update Overlaps or Manual Action Exists)
- **06.1** Hosting third-party / white-label content abusing site reputation?
- **06.2** Repurposed an expired domain mainly to borrow its authority with thin pages?
- **06.3** Cloaking or hidden text (Googlebot sees content visitors don't)?
- **06.4** User-generated spam (comments, profiles, uploads, internal search pages)?
- **06.5** Back-button hijacking or pushing tool users into ad traps?
- **06.6** **Manipulating AI answers** with hidden prompt injections or planted fake brand mentions?

#### 07. Did the Fix Work? (5 Checks)
- **07.1** Are urgent fixes (security, indexing, top revenue losses) blocked behind minor edits?
- **07.2** Is any fix missing a baseline, review date, or exact URL list (`keyword_desk.json`)?
- **07.3** Is any fix not yet live OR **not yet recrawled** by Google?
- **07.4** Fixed a manual action everywhere but forgot to file a reconsideration request?
- **07.5** Are fixed pages still below target over complete, comparable weeks at the review date?

---

### Go Deeper: 19 Expert Checks (When the Core 42 Don't Explain the Drop)

- **Real Drop (2)**: **D01** Did **Bing clicks** drop in the same week? *(If yes → demand drop or site-wide change, not Google-only.)* · **D02** Did Google Trends demand drop in the same country while rankings held?
- **Broken (4)**: **D03** Blocked by `robots.txt`, `noindex`, or failed fetch in URL Inspection? · **D04** Googlebot hitting **5xx** spikes on losing pages? · **D05** Text/links/products missing from Google's **rendered HTML**? · **D06** Dropped pages lost internal links from nav/hubs/related posts?
- **What Dropped (6)**: **D07** Only one search type dropped (Web vs Images vs Video vs News)? · **D08** Discover or Google News drop? · **D09** Drop in **Google Search Generative AI features** report? · **D10** One intent dropped more (informational vs commercial vs transactional)? · **D11** Lost rich results or invalid/mismatched structured data? · **D12** **Control group check**: did *edited* pages drop while similar *unedited* pages held up?
- **Thin/AI Content (5)**: **D13** Scraped, machine-translated, or spun content adding zero value? · **D14** Fake authors, credentials, or fabricated first-hand tests? · **D15** Off-topic content published purely for traffic? · **D16** "Best" lists written without first-hand testing? · **D17** Missing E-E-A-T author details or verifiable sources?
- **Outranked (1)**: **D18** *Needs human read*: outside reader audit across **losing + stable + growing** pages to spot shared editorial weaknesses.
- **Fix Verification (1)**: **D19** *Control group check*: after Google recrawled, did **edited pages** outperform similar **untouched pages**?

---

## 1. Isolate What Dropped & Where (Control-Group Method)

Never jump to conclusions from raw click loss (e.g., mobile losing more absolute clicks may simply reflect higher baseline mobile share).

1. **Exact-URL Window & Inflection Point**:
   - Filter GSC Performance by exact URL; compare the last two complete 28-day windows, then inspect daily trends to pinpoint the inflection date and cross-check ±7 days around it.
2. **Metric Sequence (Which Dropped First?)**:
   - Record the first drop date and sustained decline date for **Position**, **Impressions**, **Clicks**, and **CTR** separately.
   - If position is flat while clicks dropped, check whether **impressions** (demand/SERP shift) or **CTR** (snippet/SERP layout change) moved.
3. **Query Grouping**:
   - Split non-brand queries into **head/primary keyword**, **use-case/scenario queries**, and **long-tail modifiers**; identify which group accounts for the net loss and keep flat/growing queries as controls.
4. **Device & Country Control**:
   - Fix search type, **same country**, and **same query**, then compare **mobile vs desktop**.
   - Only prioritize mobile redesign/performance/UX if desktop holds steady while mobile drops sharply for the exact same market and query.

---

## 2. Off-Site Competition & SERP Diagnosis

Adjust P0/P1 order based on the competitive landscape (if outranked by major brands, elevate brand/backlink gap to P0).

| Priority | Check Area | Concrete Verification |
| :--- | :--- | :--- |
| **P0** | **Competitors** | Fix country, device, and query; compare Top 20 before vs after the drop. Who overtook you, on what date, and did they hold the spot? Test the **exact same input** (e.g., same test image/audio/prompt) on the new Top 5 tools vs your own tool on mobile. |
| **P0** | **Demand & Intent Shift** | Check Google Trends by country; count Top 10 SERP composition (online tool vs download page vs tutorial). Search on mobile and count how many screens a user scrolls before seeing your tool. |
| **P1** | **Google Updates** | Align official Google update dates with peer pages' trajectories. Separate pre-update decline from post-update impact. |
| **P1** | **Brand & Backlinks** | Compare brand search demand and high-quality referring domains to that specific tool URL; check for sudden link loss or broken high-value links. |

---

## 3. On-Site P0 & P1 Checks (Including the Two Most-Missed Causes)

First align **deploy date**, **Google's first crawl of the new version**, and **ranking inflection date** on one timeline, and verify HTTP status, `noindex`, `canonical`, and SSR rendering (with Googlebot UA on Next.js). Also run three high-signal traps caught by veterans:
- **GSC "View Crawled Page" HTML Inspection (Loki Yan)**: CSR/SPA timeout bugs can return **HTTP 200 blank HTML** to Googlebot—completely invisible to Ahrefs/Semrush. Always inspect Google's actual crawled HTML source in GSC URL Inspection.
- **Backlink ↑ While Traffic ↓ Diagnostic**: If referring domains keep rising while organic traffic keeps dropping, **stop buying backlinks immediately**—it indicates a content homogenization / helpful-content penalty, not an authority shortage.
- **Channel-Segmented Session Duration**: Never panic when site-wide average session duration drops if Google organic share surged (searchers often scan 1 page in ~30s and leave). Always segment session duration and funnels by **Channel × Device × Country × Inner Page**.

Then run these two P0 checks:

### P0-A: Internal / Cross-Site Keyword Cannibalization
1. In GSC, select the non-brand query with the largest click loss on the old URL.
2. Keep that query filter, **remove the page filter**, and switch to the **Pages** tab to see every URL receiving impressions/clicks before vs after the drop.
3. Sum clicks across all competing URLs (similar tool pages, homepage, other locale paths, subdomains, and sister sites in the 50-site portfolio) to separate **cannibalization redistribution** from **true net loss**.
4. Run `site:<domain> "<primary keyword>"` to spot overlapping pages.

### P0-B: Tool Completion Rate (Product-Led SEO Funnel)
Track organic search landing users **by device** through the 4-step tool completion funnel:
`Organic Landing → Started Tool → Generation Succeeded → Exported / Downloaded`

- **Leading-indicator rule (don't wait for traffic to drop)**: Even when organic clicks double (e.g., 1,000 → 2,000), if successful exports stay flat (200 → 200, completion rate halving from 20% → 10%) or decline, investigate immediately—traffic growth can mask product regressions until rankings eventually fall.
- **Walk through on a real mobile device** to pinpoint the exact drop-off step:
  1. **Landed, didn't start**: Is the upload/input CTA visible above the fold? Is the tool area slow to hydrate? Does it force login before trying?
  2. **Started, didn't succeed**: Mobile browser compatibility issue? Does a competitor handle the exact same input file/prompt cleanly while ours fails?
  3. **Succeeded, didn't export**: Poor output quality? Surprise paywall only at the download step? Restrictive export resolution/watermark?
- **First-Principles UI/UX & Interaction Fix Loop (from `@yaohongan2025`, never use vague prompts like "make UX better")**:
  1. **Walk Both Sites as a Real User (Not Just Screenshots)**: Experience our live tool page AND Top 3–5 competitors end-to-end on desktop + mobile; list the exact Top 10 UI/UX/interaction flaws (e.g., cramped above-the-fold forms, weak result hierarchy, missing paid-output showcase, mobile truncation/overflow, zero visual feedback).
  2. **Specify Concrete Design Tokens**: Lock exact CSS variables (background, card, heading/body/muted text, primary CTA + hover, accent), modern sans-serif typography, 4px/8px spacing, desktop scale (container 1160–1240px, H1 48–60px, body 16–18px / lh 1.7–1.85, primary button 52–56px), and mobile scale (20–24px padding, H1 32–38px, body 16px, **≥44px tap targets**, zero horizontal overflow).
  3. **Write Explicit Click-to-State Interaction Specs**: Never say "improve interaction"—specify for every control: *"User clicks X → exact loading/visual feedback → exact rendered result state → next step/CTA."*
  4. **IP Boundary**: Adopt competitors' structural/UX principles only—**never** copy competitor source code, images, logos, animation assets, or copy.
  5. **Re-Walk After Implementing**: Verify every interaction on real desktop & mobile viewports until zero dead-ends remain.

### P1: Site-Wide & Internal-Link Controls
- Compare the affected URL against **site-wide**, **same-template**, and **other-locale** trends over the same period.
- Diff historical versions of the **homepage, top navigation, footer, and guides/tutorials** to check whether internal links pointing to this tool page were removed or demoted.

---

## 4. Reusable GSC Google Update Recovery AI Prompt (Evidence-Strict)

Attach pre-update vs. post-update GSC exports (`Pages.csv`, `Queries.csv`, `Chart.csv`)—plus GA4 and Bing Webmaster Tools if available—or connect GSC MCP, then run:

```text
Work through the 61-check Google Update Recovery Checklist in references/traffic-drop-diagnosis.md (7 core sections: 01.1–07.5 + 19 Go-Deeper checks: D01–D19) for my site: [DOMAIN] (brand regex: [BRAND_REGEX]).

Strict Rules:
- Use ONLY returned GSC / GA4 / Bing data and evidence I supply. Never invent numbers.
- State data sources, property, filters, brand regex, and the last complete day (use Pacific dates for Search Console; never treat dotted-line incomplete days as final).
- Because the Dec 8–9 Spam rollout overlapped the Dec 2–18 Core rollout, timing alone cannot identify a cause. Flag urgent issues (security/indexing/5xx/deindexing) immediately. Compare Dec 19–25 vs Nov 25–Dec 1 ONLY when both weeks are final (from Dec 26+); otherwise mark December pending. Check holiday seasonality by country against 2025.

Required Output:
1. One table row per check ID (`01.1`..`07.5`, `D01`..`D19`) with status (`Fine` | `Problem` | `N/A` | `Open`), concrete findings, dates, figures, and example URLs. Leave `"Needs a human read"` and any missing-data checks `Open` and state exactly what is needed.
2. Top 15 Winners vs. Top 15 Losers grouped by URL template/track, plus Top 20 click-losing non-brand queries (with internal/cross-site cannibalization check).
3. Confirmed issues ranked by recoverable impact & commercial tier (L3/L4 first), providing:
   - An **alternative explanation** and **next falsification test** for each major loss
   - A clear decision tag: `[Revert]`, `[Lane A/B Fix]`, `[Fix Product/UX]`, or `[Keep Watching]`
   - A concrete **baseline** and **14-day review date** (ready to log in `keyword_desk.json`) for every fix.
```
