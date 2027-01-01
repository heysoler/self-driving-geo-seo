# Self-Driving GEO & SEO

<p align="center">
  <strong>English</strong> | <a href="./README.zh-CN.md">简体中文</a>
</p>

An open-source, multi-site **SEO + GEO (Generative Engine Optimization)** toolkit and AI Coding Agent Skill.

It combines a human-gated 4-step operating loop (`Find → Draft → You Publish → 14-Day Watch`) with zero-dependency Python & Node.js CLIs and a Cloudflare Tail Worker for real-time AI crawler telemetry.

---

## System Architecture

```mermaid
flowchart LR
    subgraph S0["Stage 0 · Launch"]
      V["Keyword & Monetization Gate"] --> L["Day-1 GEO Baseline\n(robots.txt, /llms.txt, SSR pricing)"]
    end

    subgraph S1["Step 1 · Find"]
      GSC["packages/gsc-fleet\nGSC Analytics & URL Inspection"]
      GEO["packages/geo-audit\nBare-HTML GEO Readiness"]
      TAIL["packages/cf-ai-crawler-tail\nCloudflare Tail Worker + DO"]
    end

    subgraph S2["Step 2 · Draft"]
      SKILL["skill/self-driving-geo-seo\nLane A (Mechanical/GEO)\nLane B (Copy Alignment)"]
      BRIEF["scripts/gsc_article_brief.py\nPos 1–30 Cannibalization Gate"]
      PRB["scripts/prompt_research_bridge.py\n4-Engine Buyer Prompts"]
    end

    subgraph S3["Step 3 · You Publish"]
      GATE["Human Review & Merge\n(seo/daily-rolling-draft)"]
      IDX["packages/indexnow-fleet\nIncremental IndexNow Push"]
    end

    subgraph S4["Step 4 · 14-Day Watch"]
      WATCH["scripts/watch_guardrail.py\nGooglebot <head> & Traffic Guardrail"]
    end

    S0 --> S1
    GSC --> SKILL
    GEO --> SKILL
    TAIL --> SKILL
    SKILL --> GATE
    BRIEF --> GATE
    PRB --> SKILL
    GATE --> IDX
    GATE --> WATCH
    WATCH -.->|"Alert / Traffic Drop Triage"| S1
```

---

## Repository Layout

```text
self-driving-geo-seo/
├── skill/self-driving-geo-seo/      # Agent Skill (Antigravity / Claude Code / Cursor)
│   ├── SKILL.md                     # Core rules, 4-step loop, guardrails
│   ├── references/                  # 8 battle-tested SEO & GEO playbooks + JSON schema
│   └── scripts/                     # 5 stdlib-only Python 3.10+ CLIs
│       ├── audit_gsc_zips.py        # Offline GSC .zip batch analyzer & cannibalization check
│       ├── weekly_scoreboard.py     # Strict 4-week non-brand linear curve scoreboard
│       ├── gsc_article_brief.py     # GSC-first writing brief + pos 1-30 cannibalization gate
│       ├── prompt_research_bridge.py# Optional bridge to aeo-prompt-research + 4-engine prompts
│       └── watch_guardrail.py       # 14-day post-publish Googlebot HTML & traffic guardrail
├── packages/
│   ├── gsc-fleet/                   # Multi-site Google Search Console OAuth, Analytics & URL Inspection
│   ├── geo-audit/                   # Bare-HTML (no-JS) GEO readiness auditor across all sites
│   ├── indexnow-fleet/              # Concurrent, incremental IndexNow pusher (Bing / Yandex)
│   └── cf-ai-crawler-tail/          # Cloudflare Tail Worker + Durable Object for AI crawler telemetry
├── config/
│   └── sites.config.example.json    # Unified multi-site registry template
└── examples/
    └── keyword_desk.example.json    # Sample 14-day watch ledger
```

---

## Key Capabilities

1. **Agent Skill & 8 Operational Playbooks (`skill/self-driving-geo-seo/`)**
   - **Stage 0 Pre-Domain Vetting & New-Site Launch**: 4 Kill-Switch Red Lines, 3-Pillar monetization gate, staging/`noindex` discipline, Day-1 GEO baseline.
   - **Four Parallel Tracks**: Category/comparison pages (anti-self-ranking), "One Question, One Page" intent tools, Off-site & AI answer visibility, and Position 4–15 quick wins.
   - **Human-Gated Rolling Drafts**: All safe Lane A (mechanical/GEO) and Lane B (copy alignment) fixes are bundled into one daily branch (`seo/daily-rolling-draft`); risky actions (`robots.txt`, `noindex`, URL deletion, new long-form articles) always require explicit human approval.
   - **14-Day Post-Publish Watch**: Verifies live `<head>` with `Googlebot` UA (catching Next.js streaming metadata pitfalls), refuses to write silent zeroes during GSC's 2–3 day lag, and pairs with a 9-area traffic drop diagnosis playbook.

2. **Multi-Site GSC Fleet Monitor (`packages/gsc-fleet/`)**
   - One-time OAuth helper (`auth-oauth.mjs`) unlocking all verified Search Console properties.
   - Automated 28-day lag-adjusted analytics collector (`fetch-gsc-analytics.mjs`) with Track 4 quick-win detection, cross-site cannibalization detection, and automatic `keyword_desk.json` watch sync.
   - Full & incremental URL Inspection API monitor (`inspect-fleet.mjs`) supporting OAuth and Service Accounts.

3. **Bare-HTML GEO Readiness Auditor (`packages/geo-audit/`)**
   - Probes `/robots.txt` (detecting Cloudflare Managed `robots.txt` AI bot blocks), `GPTBot` / `CCBot` edge crawlability, `/llms.txt` & `/llms-full.txt` (rejecting SPA soft-404s), and bare-HTML SSR pricing `<table>` visibility without executing JavaScript.
   - Runs locally by default, with optional `--ssh-host <alias>` remote probing.

4. **Incremental IndexNow Fleet Pusher (`packages/indexnow-fleet/`)**
   - Concurrently diffs sitemap `lastmod` timestamps across all configured sites and pushes only new/changed URLs to IndexNow / Yandex (avoiding 403 throttling).

5. **Real-Time AI Crawler Telemetry (`packages/cf-ai-crawler-tail/`)**
   - Cloudflare Tail Worker + SQLite Durable Object (`AiCrawlerBufferDO`) classifying `OAI-SearchBot`, `ChatGPT-User`, `PerplexityBot`, `ClaudeBot`, `DeepSeekBot`, `GrokBot`, `CCBot`, and machine-discovery files, flushing 1 batched POST per minute to your own ingest endpoint.

---

## Sample Audit Output

Example summary produced by `npm run geo:audit` (bare-HTML, zero JS execution):

```markdown
| Site | Domain | Score | GPTBot | CCBot | robots.txt | Home Words | Pricing SSR / Table | /llms.txt | Flags |
|---|---|---:|---|---|---|---|---|---|---|
| widget-studio | widget-studio.example | 55 | 200 | 403 | CF-Managed | 320 | No $ / No table | 404 | cf-managed-robots, thin-ssr, no-llms |
| acme-tools | acme-tools.example | 100 | 200 | 200 | 200 OK | 1,480 | $9+ / <table> OK | 200 / 200 | clean |
```

Example Track 4 Quick Wins produced by `npm run gsc:analytics:update`:

```markdown
| Site | Page | Impressions | Clicks | CTR | Avg Pos | Opportunity Score |
|---|---|---:|---:|---:|---:|---:|
| acme-tools.example | /tools/pdf-merger | 9,200 | 140 | 1.52% | 8.4 | 742 |
| widget-studio.example | /templates/invoice-maker | 4,650 | 48 | 1.03% | 11.2 | 518 |
```

---

## Quick Start

### 1. Prerequisites
- **Node.js >= 20** (zero npm dependencies required for the root CLIs)
- **Python >= 3.10** (stdlib only for all skill scripts)

### 2. Configure Your Sites & Environment

```bash
cp .env.example .env
cp config/sites.config.example.json config/sites.config.json
mkdir -p data credentials
cp examples/keyword_desk.example.json data/keyword_desk.json
```

Edit `config/sites.config.json` with your own domains and brand regexes.

### 3. Run the Tools

```bash
# Authenticate Google Search Console once (Desktop/Web OAuth client JSON from Google Cloud)
npm run gsc:auth -- ./credentials/client_secret.json

# Pull 28-day GSC analytics, Track 4 quick wins, cannibalization & sync 14-day watch desk
npm run gsc:analytics:update

# Run incremental URL Inspection across accessible GSC properties
npm run gsc:inspect

# Audit GEO readiness (robots.txt, GPTBot/CCBot, /llms.txt, bare-HTML pricing tables)
npm run geo:audit

# Dry-run incremental IndexNow sitemap diff
INDEXNOW_KEY=your-32-hex-key npm run indexnow:dry-run

# Run 14-day post-publish HTML & traffic guardrail
python3 skill/self-driving-geo-seo/scripts/watch_guardrail.py --keyword-desk ./data/keyword_desk.json
```

### 4. Install as an AI Coding Agent Skill

Copy or symlink `skill/self-driving-geo-seo/` into your agent's skills directory (for example `~/.gemini/config/skills/self-driving-geo-seo` or `.claude/skills/self-driving-geo-seo`).

---

## Credits & Acknowledgments

- The 4-step Self-Driving SEO loop (`Find → Draft → You Publish → Watch`), Four Tracks, and rolling-draft guardrails are adapted from [`KylonAI/self-driving-seo`](https://github.com/KylonAI/self-driving-seo).
- `prompt_research_bridge.py` optionally integrates with [`JeffLi1993/aeo-prompt-research`](https://github.com/JeffLi1993/aeo-prompt-research) as an external CLI.

## License

MIT — see [LICENSE](./LICENSE).
