# Self-Driving GEO & SEO

<p align="center">
  <a href="./README.md">English</a> | <strong>简体中文</strong>
</p>

一套开源的**多站群 SEO + GEO（生成式引擎优化 / AI 搜索优化）工具箱与 AI Coding Agent Skill**。

它将「**人工把关的四步运营闭环（Find → Draft → You Publish → 14 天 Watch）**」与零依赖的 Python / Node.js CLI 工具、Cloudflare Tail Worker 实时 AI 爬虫遥测深度整合，适用于独立开发者、SaaS 团队与多站矩阵运维。

---

## 系统架构

```mermaid
flowchart LR
    subgraph S0["Stage 0 · 选品与建站"]
      V["选词与变现三支柱门禁"] --> L["Day-1 GEO 基线\n(robots.txt, /llms.txt, SSR 价格表)"]
    end

    subgraph S1["Step 1 · Find 发现机会"]
      GSC["packages/gsc-fleet\nGSC 全站分析与收录巡检"]
      GEO["packages/geo-audit\n无 JS 裸 HTML GEO 体检"]
      TAIL["packages/cf-ai-crawler-tail\nCloudflare Tail Worker + DO"]
    end

    subgraph S2["Step 2 · Draft 安全改稿"]
      SKILL["skill/self-driving-geo-seo\nLane A (技术/GEO 修复)\nLane B (文案/意图对齐)"]
      BRIEF["scripts/gsc_article_brief.py\n第 1–30 名防蚕食门禁"]
      PRB["scripts/prompt_research_bridge.py\n四引擎买家 Prompt 集"]
    end

    subgraph S3["Step 3 · You Publish 人工发布"]
      GATE["人工 Review & 合并\n(单分支 seo/daily-rolling-draft)"]
      IDX["packages/indexnow-fleet\n增量 IndexNow 推送"]
    end

    subgraph S4["Step 4 · 14 天 Watch 护栏"]
      WATCH["scripts/watch_guardrail.py\nGooglebot <head> 校验与流量护栏"]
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
    WATCH -.->|"异常告警 / 流量暴跌 9 维排查"| S1
```

---

## 仓库目录结构

```text
self-driving-geo-seo/
├── skill/self-driving-geo-seo/      # Agent Skill（兼容 Antigravity / Claude Code / Cursor）
│   ├── SKILL.md                     # 核心护栏、四步闭环与操作规范
│   ├── references/                  # 8 份实战 SEO & GEO Playbook + JSON Schema
│   └── scripts/                     # 5 个零第三方依赖的 Python 3.10+ CLI
│       ├── audit_gsc_zips.py        # GSC .zip 批量离线审计与跨站蚕食扫描
│       ├── weekly_scoreboard.py     # 剔除品牌词的 4 周非品牌自然流量趋势记分板
│       ├── gsc_article_brief.py     # 写文前先查 GSC：第 1–30 名防蚕食门禁 + 真实内链清单
│       ├── prompt_research_bridge.py# 可选桥接 aeo-prompt-research，生成四引擎买家 Prompt
│       └── watch_guardrail.py       # 发布后 14 天 Googlebot UA 线上标签与流量回归护栏
├── packages/
│   ├── gsc-fleet/                   # 多站 GSC OAuth 授权、Search Analytics 汇总与 URL 收录巡检
│   ├── geo-audit/                   # 不执行 JS 的裸 HTML GEO 就绪度批量巡检
│   ├── indexnow-fleet/              # 并发 + lastmod 增量 IndexNow 推送器（Bing / Yandex）
│   └── cf-ai-crawler-tail/          # Cloudflare Tail Worker + Durable Object 实时 AI 爬虫遥测
├── config/
│   └── sites.config.example.json    # 统一多站配置模板
└── examples/
    └── keyword_desk.example.json    # 14 天 Watch 台账示例
```

---

## 核心能力

1. **Agent Skill 与 8 份实战 Playbook（`skill/self-driving-geo-seo/`）**
   * **Stage 0 选品与新站冷启动**：4 条红线一票否决、3 支柱变现门禁、开发期 `noindex` 隔离、上线首日 GEO 基线。
   * **四轨并行流量模型**：对比/替代页（反自吹榜单规范）、一问一页长尾工具页、站外与 AI 答案可见度、以及第 4–15 名高曝光低 CTR 机会页（Track 4）。
   * **人工把关的单分支滚动草稿**：所有安全的 Lane A（机械/GEO 修复）和 Lane B（文案对齐）统一合并到 `seo/daily-rolling-draft`；修改 `robots.txt`、`noindex`、删除/重定向有流量页面、发布全新长文必须人工显式批准。
   * **14 天发布后 Watch 护栏**：使用 `Googlebot` UA 实测线上 `<head>`（规避 Next.js 流式 metadata 陷阱），严格区分 GSC 2–3 天数据延迟（`waiting_for_data`，绝不误写 0），并内置 9 维流量下跌诊断手册。

2. **多站 GSC 监控与收录巡检（`packages/gsc-fleet/`）**
   * `auth-oauth.mjs`：一次 OAuth 登录解锁账号下所有已验证的 Search Console 站点。
   * `fetch-gsc-analytics.mjs`：自动拉取全站 28 天数据、识别 Track 4 Quick Wins 与跨站词蚕食，并同步 `keyword_desk.json`。
   * `inspect-fleet.mjs`：支持 OAuth 与 Service Account 的全量 / 增量 URL Inspection API 巡检。

3. **裸 HTML GEO 就绪度批量体检（`packages/geo-audit/`）**
   * 不执行任何 JavaScript，直接检测 `/robots.txt`（识别 Cloudflare Managed `robots.txt` 静默拦截）、`GPTBot`/`CCBot` 边缘放行状态、`/llms.txt` 与 `/llms-full.txt`（拦截 SPA 软 404），以及 `/pricing` 页的 SSR 语义化价格 `<table>`。
   * 默认本地直连探测，可选 `--ssh-host <alias>` 从远端节点探测。

4. **多站增量 IndexNow 推送（`packages/indexnow-fleet/`）**
   * 并发抓取各站 `sitemap.xml`，基于 `lastmod` 增量比对，仅推送新增或变更的 URL，避免全量重复推送触发 403 限流。

5. **Cloudflare 边缘实时 AI 爬虫遥测（`packages/cf-ai-crawler-tail/`）**
   * 基于 Cloudflare Tail Worker + SQLite Durable Object（`AiCrawlerBufferDO`），在边缘跳过普通人类浏览器流量，聚合 `OAI-SearchBot`、`ChatGPT-User`、`PerplexityBot`、`ClaudeBot`、`DeepSeekBot`、`GrokBot`、`CCBot` 及 `/llms.txt` 等机器文件访问，每分钟批量 POST 上报到你的接收端。

---

## 输出报告示例

`npm run geo:audit` 生成的裸 HTML GEO 体检汇总示例：

```markdown
| 站点 | 域名 | GEO 分数 | GPTBot | CCBot | robots.txt | 首页裸字数 | Pricing 明文 / Table | /llms.txt | 问题标签 |
|---|---|---:|---|---|---|---|---|---|---|
| widget-studio | widget-studio.example | 55 | 200 | 403 | CF-Managed | 320 | 无价 / 无 table | 404 | cf-managed-robots, thin-ssr, no-llms |
| acme-tools | acme-tools.example | 100 | 200 | 200 | 200 OK | 1,480 | $9+ / <table> 正常 | 200 / 200 | clean |
```

`npm run gsc:analytics:update` 生成的 Track 4 高 ROI 机会页示例：

```markdown
| 站点 | 页面 | 曝光 | 点击 | CTR | 平均排名 | 机会分 |
|---|---|---:|---:|---:|---:|---:|
| acme-tools.example | /tools/pdf-merger | 9,200 | 140 | 1.52% | 8.4 | 742 |
| widget-studio.example | /templates/invoice-maker | 4,650 | 48 | 1.03% | 11.2 | 518 |
```

---

## 快速开始

### 1. 环境要求
* **Node.js >= 20**（根目录全部 CLI 零 npm 依赖）
* **Python >= 3.10**（Skill 下所有脚本仅用标准库）

### 2. 初始化配置

```bash
cp .env.example .env
cp config/sites.config.example.json config/sites.config.json
mkdir -p data credentials
cp examples/keyword_desk.example.json data/keyword_desk.json
```

在 `config/sites.config.json` 中填入你自己的域名与品牌词正则。

### 3. 常用命令

```bash
# 一次性完成 Google Search Console OAuth 授权
npm run gsc:auth -- ./credentials/client_secret.json

# 拉取全站 28 天 GSC 数据、Track 4 机会页、跨站蚕食并同步 14 天 Watch 台账
npm run gsc:analytics:update

# 运行全站增量 URL 收录巡检
npm run gsc:inspect

# 运行全站裸 HTML GEO 就绪度体检
npm run geo:audit

# 预演增量 IndexNow 推送（不实际发送）
INDEXNOW_KEY=your-32-hex-key npm run indexnow:dry-run

# 运行 14 天发布后 HTML & 流量回归护栏
python3 skill/self-driving-geo-seo/scripts/watch_guardrail.py --keyword-desk ./data/keyword_desk.json
```

### 4. 作为 AI Coding Agent Skill 安装

将 `skill/self-driving-geo-seo/` 复制或软链接到你的 Agent Skills 目录（例如 `~/.gemini/config/skills/self-driving-geo-seo` 或 `.claude/skills/self-driving-geo-seo`）。

---

## 致谢

* 四步 Self-Driving SEO 闭环（`Find → Draft → You Publish → Watch`）、四轨分类与单分支滚动草稿规范改编自 [`KylonAI/self-driving-seo`](https://github.com/KylonAI/self-driving-seo)。
* `prompt_research_bridge.py` 可选对接外部开源项目 [`JeffLi1993/aeo-prompt-research`](https://github.com/JeffLi1993/aeo-prompt-research)。

## 开源协议

MIT — 详见 [LICENSE](./LICENSE)。
