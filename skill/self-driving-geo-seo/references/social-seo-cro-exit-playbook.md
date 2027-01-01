# Social SEO, Conversion/Payments & M&A Exit Playbook

Operational extension to `self-driving-seo` synthesized from the 7th GeFei Overseas Summit (Dec 2026: Scarlett 嘉哥, Susu 苏苏, Ting 听, Buwan 不晚, Waffo Eric, Galen 船长, 颜姣 Iris, 虹安). Covers the three growth pillars beyond on-site SEO: **Social-to-GEO Search Traffic**, **Conversion / Pricing / Payments**, and **Day-1 Exit Readiness**.

---

## Part 1 — Social SEO & Social-to-GEO Playbook (Scarlett 嘉哥)

### Why Social Search & GEO Are Now One Funnel
- **Google #1 CTR Compression**: Google AI Overviews cut #1 organic CTR from **3.7% → 1.6% (-58%)**; AI vs. Google SERP overlap is ~20%.
- **What Actually Drives AI Brand Recommendations** (Ahrefs 75,000-brand study, Spearman *r*):
  1. **YouTube video mentions**: `r = 0.737` (#1 signal)
  2. **All-web brand mentions** (even unlinked plain text): `r = 0.66–0.71`
  3. **Branded anchor backlinks**: `r = 0.51–0.63`
  4. **Domain Rating (DR)**: `r = 0.266` (weak for ChatGPT)
  5. **Total official site page count**: `r = 0.194` (bulk on-site AI articles barely move AI citations)
- **Where AI Citations Come From** (Meltwater, 9.5M citations): **62.5%** from third-party communities/UGC/reviews (**UGC 47.5% + Reviews 15%**), only **18.7%** from official brand sites.
- **4-Quadrant AI Traffic Allocation**:
  - *Visual entertainment / novelty*: 80% FYP / 20% Search.
  - *Visual productivity / creation* (AI video, PPT, product photos): **50% FYP + 50% Search**.
  - *Workflow pain-point utilities* (PDF/bank statement to Excel, invoices, calendars): **80% Search / 20% FYP (goldmine)**.
  - *High-ticket vertical B2B*: **90% YouTube + LinkedIn deep search** (feeds AI shortlist selection).

### 6-Step Social SEO Execution SOP
1. **Pick 1 Proven Site + Clean Account Infra**:
   - Start with **1 brand site** that already has verified landing-page conversion (never scatter across a multi-account matrix upfront).
   - Register official accounts with **corporate email** (`1 account = 1 isolated fingerprint browser/device + 1 clean residential IP`, language & timezone set to target market e.g. US Eastern). Warm up 1–2 days browsing niche peers before posting.
2. **Build Profile as an "Entity Home" + Bind in GSC**:
   - Identical `@Handle` across all platforms; `Display Name` = `BrandName | Core Category Keyword`.
   - **4-Element Bio** (zero slogans): Who you are + pain point solved + target audience + core category keyword + UTM website link.
   - Turn on **2 indexing switches**: (a) Instagram Professional account → *"Allow public photos and videos to be shown in search engine results"*; (b) **Bind official YouTube / TikTok / IG / X properties in Google Search Console** (Platform Properties API, opened Dec 2026) to claim extra brand-SERP slots and unify website + social GSC data.
3. **Build Initial 15–20 High-Intent Test Keywords**:
   - 3 buckets: `How to ...` (from highest-converting GSC pages), `xxx alternative` / `free alternative to xxx` (top 3–5 incumbents), and `Best AI tools for ...` (matches LLM citation structure).
   - **Pass filter**: Rising search volume (`+100%–300%+` in TikTok Creator Search Insights) + clear **Content Gap** (`Content Gap` tag, OR ≥5 of top 10 results are >3 months old / low quality / off-topic). Also mine `how to <action> a..z` autocomplete, `Others searched for`, and competitor top-comment questions.
4. **Low-Cost Validation via 5-Slide Carousels (24h–4w vs. 3–12m on Google)**:
   - Carousels cost 1/10 of video, earn higher save rates, and return TikTok **Search Query data within 3–4 hours**.
   - **5-Slide Template**: P1 Cover (large centered target keyword + outcome hook) → P2–P4 (3-step real UI workflow / before-after) → P5 (soft CTA: search brand / bio link).
   - **6 Keyword Placements**: (1) spoken in first 3s (ASR for video), (2) centered cover text (OCR), (3) caption line 1, (4) exact hashtags, (5) in-image/demo text, (6) immediate **self-posted pinned comment** with keyword + context.
   - **Posting Rules**: Always toggle **`AI-generated content`** when AI visuals are used (hiding it risks throttling; checking it does not). Post at target timezone peaks (US East lunch / ~8 PM).
   - **Thresholds**: **Winner** = `Search` traffic source + **Save Rate ≥ 2%–3%**. **Kill switch** = 3–5 consecutive 0-view posts → stop and fix IP/environment/timezone.
5. **Scale Winners → Search Domination + YouTube Chapters (GEO)**:
   - Unlike Google (where multi-page targeting causes cannibalization), social search rewards **4–5 angles per winner keyword** (beginner tutorial, vs. incumbent, pitfalls, real case, free method) + **quarterly refresh** (`in 2027` + new UI screenshots every 3–6 months). When modeling viral posts, change **>50% of visuals**. Pin top 3 converting posts on profile.
   - Upgrade validated winner keywords to **3–8 min YouTube walkthroughs with keyword-rich `Chapters` timestamps** (~**30.4%** of software Google AI Overviews cite YouTube, half deep-linking directly to Chapters).
   - **Dual-End Synergy**: Validate paying keywords in 2 weeks via Social SEO first → then promote winners into official-site deep SEO pages and YouTube videos.
6. **Review 4 KPIs → Automate Only After 20 Manual Posts**:
   - Track only: (1) Search traffic share, (2) Save rate (≥2%–3%), (3) Bio link clicks, (4) GA4 UTM signups/payments + GSC brand-keyword lift + GenAI referral clicks.

---

## Part 2 — Conversion, Pricing, Payments & First \$1,000 Ad Test

### Conversion Stage Gates & Segmentation Discipline
- **Traffic Gate ("Cycling Method", Susu)**: Do **not** over-optimize conversion below **~300 daily UV** (minimum readable order sample at 0.5% Order/UV). Push to 300 UV → clear baselines (Signup **40%–50%**, Order/UV **0.5%**) → push to 1,000 UV → optimize again.
- **Channel & Device Slicing (Avoid Simpson's Paradox)**: Never rely on site-wide averages (tool vs. tutorial pages differ **6×**; ~80% of AI tool traffic is mobile; Google organic surges naturally lower avg session duration). Always slice by **Device × Country × Channel × Inner Page**.
- **2-Cohort Session Replay Rule**: Only watch PostHog replays for (a) Tier-1 users who reached Checkout without paying, and (b) users who claimed free credits without generating.

### High-Leverage CRO & Product-Led SEO Fixes
1. **Zero-Friction Hero & Retention Hooks (Ting / GeFei)**:
   - First screen = **1 task, 1 primary button**, zero clutter. Fix LCP + CLS first (eliminates up to ~40% bounce).
   - **No-login free trial** + **1-click clickable sample inputs** (zero upload needed to experience value in <10s).
   - During 10s+ waits, show curated prompt/template gallery; beside outputs, place **next-step hooks** (upscale / resize / animate).
   - For large client-side WASM/AI models (~25MB): set **45s timeout**, show **5s loading notice** (*"First load ~25MB, slow network ~1 min"*), render original image immediately, and test selfie + pet + illustration inputs.
2. **Avoid the "Free Tier Too Generous" Trap (`33 orders, $0 paid`)**:
   - Never make the free tier satisfy 100% of the user's publishing need (e.g., watermark-free 720p 15s export when TikTok only needs 720p). Use **partial delivery** (watermarked/low-res preview or free slow queue vs. paid fast/HD queue) or unlock 1 client-side HD export via social share.
3. **Paid Ad Landing Rule & Google One Tap (Susu)**:
   - **Remove "Claim Free Credits" popups on paid ad traffic** (ad visitors intend to pay; freebie popups tank paid conversion).
   - Add **Google One Tap** (+30%–40% signup), preserve user prompts across login redirects, compress large images client-side before 10MB API uploads, and audit non-English error messages.
4. **3-Layer Pricing Architecture (Susu / Buwan)**:
   - Calculate true API cost multipliers before setting credit costs.
   - **Tier Spread**: `Tier 2 = 2–3× Tier 1`; `Tier 3 = 3–5× Tier 2`. Show concrete output counts (*"X videos / Y images"*), not abstract credits alone. Optimize **total revenue**, not order count (`$19.9 × 60 > $9.9 × 100`).
   - Put **`Buy Now` above the fold on mobile** + payment security badges + pre/post-purchase FAQs.

### Payments, Market Localization & Chargeback Redlines (Waffo)
- **Top Converting Markets**: **US** (20% traffic → 30% revenue) and **Japan** (6% traffic → 8% revenue, **62% payment conversion**, high retention).
- **Local Wallets & Fraud Guards**:
  - Japan: **JPY + Apple/Google Pay + PayPay (80%+ success) + BNPL (PayDay/Atone)**.
  - India: **Ban \$0 free trials** (virtual credit card abuse).
  - Add local wallets whenever a country exceeds **5% of orders** (MY Touch 'n Go, ID Dana, BR PIX).
- **Unit Economics & Redlines**:
  - Card processors charge **~\$0.50 fixed fee/tx** → push card orders **>\$20** (\$20+ orders = ~80% of revenue); route \$2–\$3 micro-orders to local wallets.
  - **Chargeback rate strictly ≤ 0.1%** (issue instant no-questions refunds on disputes). Never single-source on Stripe; plan Month-2 retention hooks pre-launch (~50% Month-2 subscription churn).

### First \$1,000 72-Hour Ad Validation (Galen 船长)
- **Only run after Signup → Paid clears category gate** (ToC >0.5%–1.5%, Prosumer >5%–8%, SMB >10%–15%).
- **Budget Split**: **\$300 Google Search + \$300 Meta Feed** (outcome-focused copy) → judge strictly by **CAC**, not CPC/signup cost. Remaining \$400 = \$200 scale-verify winner + \$100 new copy + \$100 reserve.
- **2 Hard Redlines**: (1) GA4/GTM must optimize on **`First Purchase`**, never Signup; (2) scale budgets by **max +20% per step** (never 2× overnight).

---

## Part 3 — Day-1 M&A Exit & Asset Readiness (颜姣 Iris / Valunity)

- **Target Scale & Multiples**: Tool sites / vertical SaaS at **\$10k–\$100k/mo (\$300k–\$5M ARR)** exit on **Acquire.com / Empire Flippers** at **3–5× annual net profit (median 3.9×)**, mostly all-cash in **30–90 days** (~90% of sub-\$5M deals are **asset acquisitions**).
- **Day-1 "Build to Be Sellable" Checklist** (from \$10k/mo+):
  1. House domains, codebases, databases, and payment accounts under a **clean standalone corporate entity** ready for bundled asset transfer.
  2. **Never sign ROFR (Right of First Refusal) or shareholder veto clauses** in equity agreements.
  3. Track and optimize **Repurchase / Retention Rate** (first metric buyers inspect) and keep ops founder-independent.
  4. **Timing**: Sell on the upswing ("when you least want to let go") before the 12–18 month category window closes (closing takes 3–6 months).
