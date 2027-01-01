# GSC-First SEO & GEO Article Writing Playbook (EMD & Tool Sites)

Standard operating reference for drafting new long-form articles (Track 1 comparisons/listicles, Track 2 use-case/how-to guides) and refreshing existing pages across your managed sites (especially Exact Match Domain / tool sites such as `acme-tools.example`).

Adapted from `@asaio87`'s GSC-before-writing internal-link prompt and fused with our GEO Answer-First, Anti-Self-Ranking, Zero-Drift Pricing, and Human-Gated Publish standards.

> **Guardrail Reminder**: Brand-new long-form articles are **never** auto-published without human editorial review. Deliver as a draft (or in `seo/daily-rolling-draft` / editorial review queue) with the full Evidence Table and Self-QA report.

---

## Required Inputs Before Writing a Single Word

1. **Topic & Target Domain** (`[TOPIC]`, `[DOMAIN]`) + target country/language.
2. **GSC Data** (from GSC `.zip` export, CSV, or GSC MCP/API: `query`, `page`, `clicks`, `impressions`, `CTR`, `position`).
   - Pre-process with `scripts/gsc_article_brief.py` whenever a GSC export is available.
3. **Product Facts + Prohibited Claims** (authoritative pricing catalog, real quotas, verified limits; zero guesswork).
4. **Conversion / Money Page URL(s)** (core tool pages, generators, pricing page).
5. **Brand Voice & Excluded Locales / Staging Paths**.

---

## Step 1 — Read GSC Data Before Writing (Cannibalization & Internal Link Plan)

1. **Normalize & Filter**:
   - Strip query parameters (`?utm_*`, `?ref=*`, fragments `#*`) and unify trailing slashes.
   - Exclude non-target locales, test/staging URLs (`/test`, `/staging`, `/preview`, `/admin`, `/api`), and branded queries (using the site's brand regex; on EMDs, keep spaced generic queries as non-brand).
2. **Hard Cannibalization Gate (STOP Rule)**:
   - If an existing URL on the site **already gets impressions for this topic's main queries—especially in positions 1–30**:
   - **STOP.** Do **not** write a competing new article.
   - Recommend **refreshing/upgrading that existing URL** instead (Lane B / Track 4 refresh), citing the exact URL and its GSC metrics (`clicks`, `impressions`, `CTR`, `position`).
3. **Evidence-Based Internal Link Selection (4–8 Links)**:
   Every internal link target **must be a real URL from the GSC data or verified live sitemap**—never invent a URL. Prioritize in this order:
   1. **Conversion / product pages** when topically relevant (core tool/generator/pricing URLs).
   2. **Page-2 pages (`avg position 11–30`)** on related queries — these gain the highest ranking lift from fresh contextual links.
   3. **High-impression, low-CTR pages (`> 200 impressions`, `CTR < 1%`)** on related intents.
4. **Anchor Text Rules**:
   - Derive anchor text from the target page's **real ranking queries**, phrased naturally inside the sentence.
   - **No repeated exact-match anchors** across the article.
   - **Never link two pages that compete for the same search intent.**

---

## Step 2 — Structure (SEO + GEO Unified Architecture)

1. **Classify Intent First**: `how-to`, `listicle`, `comparison`, or `use-case guide`. Match the page structure that actually ranks on Google and gets cited by Perplexity/ChatGPT.
2. **Top TL;DR Block** (tailored by intent):
   - `how-to`: 2–3 sentence actionable summary.
   - `listicle`: all listed items up front with links.
   - `comparison`: clear verdict on **who should pick what** (no self-ranking `#1` / `Best overall` hype).
3. **Answer-First Block (2–4 sentences immediately after TL;DR)**:
   - Directly answer the main query with concrete definition, pricing/free tier, key limits, and ideal use case (satisfies both Google featured snippets and AI crawler bare-HTML extraction).
4. **Tight Intro**: 2–3 short paragraphs max. Zero scene-setting or historical fluff.
5. **Format-Specific Early Payoff**:
   - **How-to**: put concrete steps *before* background/theory.
   - **Listicles / Segmented `Best X for Y (2026)`**:
     - Include a transparent **Disclosure** block if our own product is included.
     - Name every tool early, each with an official link, an **honest drawback**, and an image placeholder.
     - Render a **semantic SSR comparison `<table>`** (verifiable in bare HTML with `GPTBot` UA) with reproducible criteria (free quota, resolution, watermark, pricing, verified date).
     - Never self-rank `#1` / `Best overall` / `ranks first`; state competitors' genuine strengths objectively.
   - **Comparisons**: give the verdict early, followed by scenario-based breakdown and SSR comparison table.
6. **Keyword, Heading & FAQ Alignment**:
   - Place the primary keyword in the **H1** and within the **first 100 words**.
   - Use **question-style H2s** where they match real GSC queries (or verified AI-referral prompts from `collect-ai-referrals.mjs`).
   - End with a short, **decision-focused conclusion** (never rephrase the intro), followed by **concise FAQs pulled from real GSC queries** (ready for `FAQPage` JSON-LD).

---

## Step 3 — Voice & Anti-AI-Slop Rules

- **Style**: Simple words, short paragraphs, varied sentence rhythm, specific numbers, concrete examples, and honest tradeoffs.
- **Explicitly Banned Phrases** (zero tolerance):
  - `"in today's fast-paced world"`
  - `"let's dive in"`
  - `unlock`, `harness`, `delve`, `seamless`, `robust`, `powerful`, `cutting-edge`, `game-changer`
  - `"it's important to note"`
  - `"whether you're a..."`
- **Structural Anti-Repetition**:
  - Do not open consecutive sections the same way.
  - Do not repeat the exact same boilerplate template for every list item.
  - No fake hedging unless uncertainty is genuine.
  - No conclusion that merely summarizes/rephrases the intro.
  - **No em dashes (`—`)** unless the target site's style guide explicitly allows them.

---

## Step 4 — Fact Safety (Zero Hallucination)

- Use **only** provided product facts and the live authoritative pricing catalog (zero drift with SSR pricing `<table>`).
- **Never invent** pricing, features, quotas, testimonials, user reviews, benchmarks, or awards.
- **A free trial is NOT "free".** Always distinguish free tier, free trial, credit-based free allowance, and watermarked free output.
- **Source competitor claims** (with official links & verified date) or soften unverified details.
- **Missing a fact? Flag it** in `Fact-check notes`—never guess.

---

## Required Output Bundle & Mandatory Self-QA

Every drafted article must return all five sections below:

1. **Article (Markdown)** with 4–8 inline internal links and image placeholders.
2. **Metadata**:
   - `Meta title` (≤ 60 chars)
   - `Meta description` (≤ 155 chars)
3. **Internal Link Evidence Table**:
   ```markdown
   | Anchor | Target URL | GSC Evidence (Query, Pos, Impr) | Reason |
   | :--- | :--- | :--- | :--- |
   ```
4. **Asset / Image Queue & Fact-Check Notes** (listing required screenshots/diagrams and any flagged missing facts).
5. **Mandatory Self-QA Checklist** (fix any failing item *before* returning):
   - [ ] Cannibalization check passed (no existing page in pos 1–30 competing for the same main query).
   - [ ] TL;DR + 2–4 sentence Answer-First block exist at top; primary keyword in H1 and first 100 words.
   - [ ] Intent matches target SERP/AI format; question-style H2s & FAQs pulled from real GSC/AI queries.
   - [ ] 4–8 internal links present; **100% verified from GSC/live sitemap**; natural query-derived anchors; no repeated exact-match anchors; no competing-intent cross-links.
   - [ ] Zero banned AI-slop phrases; no em dashes (unless allowed); varied section openings; decision-focused conclusion.
   - [ ] Zero invented facts; free trial never called "free"; Disclosure + objective competitor tradeoffs + SSR `<table>` if comparison/listicle.
   - [ ] Meta title ≤ 60 chars, meta description ≤ 155 chars.

---

## Reusable Prompt Template (Copy-Paste / Subagent Ready)

```text
You are an SEO & GEO writer. Write one article on [TOPIC] for [DOMAIN], using the attached GSC brief/export to plan cannibalization checks and internal links.

INPUTS:
- Topic: [TOPIC]
- Domain & Target Country/Language: [DOMAIN] / [COUNTRY-LANG]
- GSC Data / Brief: [ATTACH GSC EXPORT OR gsc_article_brief.py OUTPUT]
- Product Facts & Prohibited Claims: [FACTS]
- Conversion Page URL(s): [URLS]
- Brand Voice / Style Notes: [NOTES]

Follow all rules in references/gsc-article-writing-playbook.md:
1. Read GSC data first -> normalize URLs, strip params, ignore excluded locales/staging/brand queries. If an existing URL already has impressions for this topic's main queries in positions 1-30, STOP and recommend refreshing that URL with its metrics instead.
2. Plan 4-8 internal links strictly from real GSC URLs (priority: conversion pages -> page-2 pos 11-30 -> high-impr >200 & CTR <1%). Use natural query-derived anchors, no repeated exact-match anchors, no competing-intent links.
3. Match intent (how-to / listicle / comparison / use-case guide). Include intent-matched TL;DR + 2-4 sentence Answer-First block, <=3 short intro paragraphs, early payoff, primary keyword in H1 & first 100 words, real-query question H2s, decision-focused conclusion, and real-query FAQs. For listicles/comparisons, follow Anti-Self-Ranking (Disclosure, objective competitor drawbacks/strengths, SSR comparison table, zero #1/Best overall self-praise).
4. Enforce Voice & Anti-AI-Slop (banned phrases list, no em dashes unless allowed) and Fact Safety (zero invented facts; free trial is not "free"; flag missing facts).
5. Output: Markdown article + Meta title (<=60 chars) & description (<=155 chars) + Internal Link Evidence Table + Asset/Image Queue & Fact-Check Notes + Self-QA (fix any failures before returning).
```
