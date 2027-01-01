# Cloudflare AI Crawler Tail Worker

A zero-overhead Cloudflare Tail Worker + SQLite Durable Object (`AiCrawlerBufferDO`) that monitors AI search bots, AI user-triggered fetchers, and machine-discovery files (`/llms.txt`, `/llms-full.txt`, `/robots.txt`, `/sitemap.xml`, `/.well-known/mcp/server-card.json`) across any number of Cloudflare Workers sites.

## How It Works

1. Attach this worker as a `tail_consumers` target on each Cloudflare Workers site you want to monitor.
2. Normal human browser requests are skipped immediately at the edge.
3. Matched AI/search bot requests (`OAI-SearchBot`, `ChatGPT-User`, `GPTBot`, `PerplexityBot`, `Claude-SearchBot`, `ClaudeBot`, `DeepSeekBot`, `GrokBot`, `CCBot`, etc.) are aggregated in memory and buffered inside a singleton Durable Object.
4. Once per `FLUSH_INTERVAL_MS` (default 60s), the Durable Object flushes a single batched `POST` with `Authorization: Bearer <INGEST_TOKEN>` to your `INGEST_URL`.

## Setup

```bash
cd packages/cf-ai-crawler-tail
cp wrangler.jsonc.example wrangler.jsonc
# 1. Fill in your Cloudflare account_id and INGEST_URL in wrangler.jsonc
# 2. Set the bearer secret:
npx wrangler secret put INGEST_TOKEN
# 3. Deploy:
npm run deploy
```

Then attach it to any Cloudflare Workers site's `wrangler.jsonc`:

```jsonc
{
  "tail_consumers": [
    { "service": "ai-crawler-tail" }
  ]
}
```
