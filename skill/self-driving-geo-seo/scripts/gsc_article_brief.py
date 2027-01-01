#!/usr/bin/env python3
"""GSC-First Article Brief & Internal Link Planner (Self-Driving SEO + GEO).

Standard library only (Python 3.10+). Supports both Chinese and English GSC CSV headers
inside a GSC .zip export or standalone CSV files (Pages.csv / Queries.csv / combined query+page CSV).

Implements Step 1 of references/gsc-article-writing-playbook.md:
- Normalizes URLs (strips query parameters & fragments, removes staging/excluded locales)
- Filters branded queries using per-domain brand regex
- Runs a Hard Cannibalization Check (pos 1-30) for the target topic -> flags STOP/REFRESH
- Builds the Evidence-Based Internal Link Pool:
  1. Conversion/product pages (if supplied or detected)
  2. Page-2 pages (avg position 11-30) on related intents
  3. High-impression, low-CTR pages (>200 impressions, CTR <1%)
- Extracts real GSC question-style H2 & FAQ query candidates
"""
from __future__ import annotations

import argparse
import csv
import io
import json
import os
import re
import sys
import zipfile
from collections import defaultdict
from urllib.parse import urlparse, urlunparse

from audit_gsc_zips import DEFAULT_BRAND_REGEX_MAP, extract_domain, parse_float, parse_int, read_csv_from_zip

STAGING_RE = re.compile(r"/(test|staging|preview|draft|admin|api|wp-admin|cgi-bin)(/|$)", re.I)
LOCALE_PREFIX_RE = re.compile(r"^/([a-z]{2}(?:-[a-z]{2})?)(/|$)", re.I)
QUESTION_RE = re.compile(
    r"^(how|what|why|when|where|which|can|does|do|is|are|should|will|could|would)\b|\?$",
    re.I,
)
STOPWORDS = {
    "a", "an", "the", "and", "or", "for", "to", "of", "in", "on", "with", "by", "from",
    "at", "is", "are", "be", "how", "what", "best", "top", "free", "online", "ai", "app",
    "tool", "tools", "guide", "2025", "2026", "vs", "your", "my",
}


def normalize_url(raw_url: str) -> str:
    raw = (raw_url or "").strip()
    if not raw:
        return ""
    parsed = urlparse(raw)
    path = parsed.path or "/"
    if path != "/" and path.endswith("/"):
        path = path[:-1]
    return urlunparse((parsed.scheme.lower() or "https", parsed.netloc.lower(), path, "", "", ""))


def tokenize(text: str) -> set[str]:
    tokens = set(re.findall(r"[a-z0-9\u4e00-\u9fff]+", (text or "").lower()))
    return {t for t in tokens if len(t) > 1 and t not in STOPWORDS}


def overlap_score(topic_tokens: set[str], text: str) -> tuple[int, float]:
    if not topic_tokens:
        return 0, 0.0
    cand_tokens = tokenize(text)
    if not cand_tokens:
        return 0, 0.0
    inter = topic_tokens & cand_tokens
    return len(inter), round(len(inter) / len(topic_tokens), 3)


def load_csv_file(path: str) -> list[dict[str, str]]:
    with open(path, "r", encoding="utf-8-sig", newline="") as f:
        return list(csv.DictReader(f))


def load_gsc_data(gsc_zip: str | None, queries_csv: str | None, pages_csv: str | None) -> tuple[str, list[dict], list[dict]]:
    domain = ""
    queries_rows: list[dict[str, str]] = []
    pages_rows: list[dict[str, str]] = []

    if gsc_zip:
        domain, _ = extract_domain(gsc_zip)
        with zipfile.ZipFile(gsc_zip) as zf:
            queries_rows = read_csv_from_zip(zf, ["查询数.csv", "Queries.csv"])
            pages_rows = read_csv_from_zip(zf, ["网页.csv", "Pages.csv"])
    if queries_csv:
        queries_rows = load_csv_file(queries_csv)
    if pages_csv:
        pages_rows = load_csv_file(pages_csv)

    return domain, queries_rows, pages_rows


def parse_pages(
    pages_rows: list[dict[str, str]],
    exclude_locales: set[str],
    target_locale: str | None,
) -> list[dict]:
    agg: dict[str, dict] = {}
    for r in pages_rows:
        raw_url = (r.get("热门网页") or r.get("Top pages") or r.get("Page") or r.get("page") or "").strip()
        url = normalize_url(raw_url)
        if not url:
            continue
        parsed = urlparse(url)
        path = parsed.path or "/"
        if STAGING_RE.search(path):
            continue
        m_loc = LOCALE_PREFIX_RE.match(path)
        loc = m_loc.group(1).lower() if m_loc else "en"
        if loc in exclude_locales:
            continue
        if target_locale and loc != target_locale.lower():
            continue

        clicks = parse_int(r.get("点击次数") or r.get("Clicks") or r.get("clicks"))
        impr = parse_int(r.get("展示") or r.get("Impressions") or r.get("impressions"))
        pos = parse_float(r.get("排名") or r.get("Position") or r.get("position"))

        if url not in agg:
            agg[url] = {"url": url, "path": path, "clicks": 0, "impressions": 0, "pos_weighted": 0.0, "pos_impr": 0}
        agg[url]["clicks"] += clicks
        agg[url]["impressions"] += impr
        if pos is not None and impr > 0:
            agg[url]["pos_weighted"] += pos * impr
            agg[url]["pos_impr"] += impr
        elif pos is not None and agg[url]["pos_impr"] == 0:
            agg[url]["pos_weighted"] = pos
            agg[url]["pos_impr"] = 1

    out = []
    for item in agg.values():
        impr = item["impressions"]
        clicks = item["clicks"]
        ctr = round(100.0 * clicks / impr, 2) if impr > 0 else 0.0
        pos = round(item["pos_weighted"] / item["pos_impr"], 1) if item["pos_impr"] > 0 else None
        out.append({
            "url": item["url"],
            "path": item["path"],
            "clicks": clicks,
            "impressions": impr,
            "ctr": ctr,
            "position": pos,
        })
    return out


def parse_queries(queries_rows: list[dict[str, str]], brand_re: re.Pattern[str]) -> list[dict]:
    out = []
    for r in queries_rows:
        q = (r.get("热门查询") or r.get("Top queries") or r.get("Query") or r.get("query") or "").strip()
        if not q or brand_re.search(q):
            continue
        clicks = parse_int(r.get("点击次数") or r.get("Clicks") or r.get("clicks"))
        impr = parse_int(r.get("展示") or r.get("Impressions") or r.get("impressions"))
        pos = parse_float(r.get("排名") or r.get("Position") or r.get("position"))
        ctr = round(100.0 * clicks / impr, 2) if impr > 0 else 0.0
        out.append({
            "query": q,
            "clicks": clicks,
            "impressions": impr,
            "ctr": ctr,
            "position": round(pos, 1) if pos is not None else None,
        })
    return out


def build_brief(
    topic: str,
    domain: str,
    pages: list[dict],
    queries: list[dict],
    conversion_urls: list[str],
    top_n: int = 12,
) -> dict:
    topic_tokens = tokenize(topic)
    norm_conv = {normalize_url(u) for u in conversion_urls if u.strip()}

    # 1. Cannibalization check (existing URLs or main queries in pos 1-30)
    cannibal_pages = []
    for p in pages:
        if p["position"] is None or p["position"] > 30 or p["impressions"] <= 0:
            continue
        slug_text = p["path"].replace("/", " ").replace("-", " ").replace("_", " ")
        hits, ratio = overlap_score(topic_tokens, slug_text)
        if hits >= max(2, len(topic_tokens) - 1) or (len(topic_tokens) >= 2 and ratio >= 0.6):
            cannibal_pages.append({**p, "token_overlap": hits, "overlap_ratio": ratio})
    cannibal_pages.sort(key=lambda x: (-x["overlap_ratio"], x["position"] or 999, -x["impressions"]))

    cannibal_queries = []
    for q in queries:
        if q["position"] is None or q["position"] > 30 or q["impressions"] <= 0:
            continue
        hits, ratio = overlap_score(topic_tokens, q["query"])
        if hits >= max(2, len(topic_tokens) - 1) or (len(topic_tokens) >= 2 and ratio >= 0.65):
            cannibal_queries.append({**q, "token_overlap": hits, "overlap_ratio": ratio})
    cannibal_queries.sort(key=lambda x: (-x["overlap_ratio"], -x["impressions"]))

    cannibal_verdict = "STOP_AND_REFRESH" if cannibal_pages else ("CAUTION_CHECK_EXISTING_URL" if cannibal_queries else "CLEAR_TO_WRITE")

    # 2. Internal link candidates
    conv_candidates = []
    page2_candidates = []
    low_ctr_candidates = []

    for p in pages:
        slug_text = p["path"].replace("/", " ").replace("-", " ").replace("_", " ")
        hits, ratio = overlap_score(topic_tokens, slug_text)
        enriched = {**p, "topic_overlap": hits, "overlap_ratio": ratio}
        if p["url"] in norm_conv:
            conv_candidates.append(enriched)
        if p["position"] is not None and 11.0 <= p["position"] <= 30.0 and p["impressions"] >= 20:
            page2_candidates.append(enriched)
        if p["impressions"] > 200 and p["ctr"] < 1.0:
            low_ctr_candidates.append(enriched)

    page2_candidates.sort(key=lambda x: (-x["topic_overlap"], -x["impressions"], x["position"]))
    low_ctr_candidates.sort(key=lambda x: (-x["topic_overlap"], -x["impressions"], x["ctr"]))

    # 3. Question-style H2 & FAQ query candidates (related to topic)
    related_queries = []
    for q in queries:
        hits, ratio = overlap_score(topic_tokens, q["query"])
        if hits >= 1:
            related_queries.append({**q, "topic_overlap": hits, "is_question": bool(QUESTION_RE.search(q["query"]))})

    question_h2_faq = sorted(
        [q for q in related_queries if q["is_question"]],
        key=lambda x: (-x["topic_overlap"], -x["impressions"]),
    )[:top_n]
    anchor_query_pool = sorted(
        related_queries,
        key=lambda x: (-x["topic_overlap"], -x["impressions"]),
    )[: top_n * 2]

    return {
        "topic": topic,
        "domain": domain,
        "topic_tokens": sorted(topic_tokens),
        "cannibalization_check": {
            "verdict": cannibal_verdict,
            "rule": "If an existing URL already gets impressions for main queries in positions 1-30, STOP and refresh that URL instead.",
            "matching_pages_pos_1_30": cannibal_pages[:8],
            "matching_queries_pos_1_30": cannibal_queries[:10],
        },
        "internal_link_candidates": {
            "conversion_pages": conv_candidates,
            "page2_pos_11_30": page2_candidates[:top_n],
            "high_impr_low_ctr": low_ctr_candidates[:top_n],
        },
        "question_h2_and_faq_queries": question_h2_faq,
        "natural_anchor_query_pool": anchor_query_pool,
    }


def render_markdown(brief: dict) -> str:
    c = brief["cannibalization_check"]
    lines = [
        f"# GSC Pre-Writing Brief: `{brief['topic']}` ({brief['domain'] or 'unknown-domain'})",
        "",
        f"## 1. Cannibalization Verdict: **{c['verdict']}**",
        f"> {c['rule']}",
        "",
    ]
    if c["matching_pages_pos_1_30"]:
        lines.append("### Existing Pages in Positions 1–30 (Consider Refreshing Instead)")
        lines.append("| URL | Pos | Impr | Clicks | CTR | Overlap |")
        lines.append("| :--- | :---: | :---: | :---: | :---: | :---: |")
        for p in c["matching_pages_pos_1_30"]:
            lines.append(f"| `{p['url']}` | {p['position']} | {p['impressions']} | {p['clicks']} | {p['ctr']}% | {p['overlap_ratio']} |")
        lines.append("")
    if c["matching_queries_pos_1_30"]:
        lines.append("### Matching Non-Brand Queries in Positions 1–30")
        lines.append("| Query | Pos | Impr | Clicks | CTR |")
        lines.append("| :--- | :---: | :---: | :---: | :---: |")
        for q in c["matching_queries_pos_1_30"]:
            lines.append(f"| {q['query']} | {q['position']} | {q['impressions']} | {q['clicks']} | {q['ctr']}% |")
        lines.append("")

    il = brief["internal_link_candidates"]
    lines.append("## 2. Evidence-Based Internal Link Pool (Pick 4–8 Real URLs)")
    if il["conversion_pages"]:
        lines.append("### Priority 1: Conversion / Product Pages")
        for p in il["conversion_pages"]:
            lines.append(f"- `{p['url']}` (pos {p['position']}, {p['impressions']} impr, {p['ctr']}% CTR)")
        lines.append("")

    lines.append("### Priority 2: Page-2 Pages (Avg Position 11–30)")
    lines.append("| URL | Pos | Impr | Clicks | CTR | Topic Hits |")
    lines.append("| :--- | :---: | :---: | :---: | :---: | :---: |")
    for p in il["page2_pos_11_30"]:
        lines.append(f"| `{p['url']}` | {p['position']} | {p['impressions']} | {p['clicks']} | {p['ctr']}% | {p['topic_overlap']} |")
    lines.append("")

    lines.append("### Priority 3: High-Impression, Low-CTR Pages (>200 Impr, CTR <1%)")
    lines.append("| URL | Pos | Impr | Clicks | CTR | Topic Hits |")
    lines.append("| :--- | :---: | :---: | :---: | :---: | :---: |")
    for p in il["high_impr_low_ctr"]:
        lines.append(f"| `{p['url']}` | {p['position']} | {p['impressions']} | {p['clicks']} | {p['ctr']}% | {p['topic_overlap']} |")
    lines.append("")

    lines.append("## 3. Question-Style H2 & FAQ Query Candidates (Real GSC Queries)")
    if brief["question_h2_and_faq_queries"]:
        for q in brief["question_h2_and_faq_queries"]:
            lines.append(f"- **{q['query']}** (pos {q['position']}, {q['impressions']} impr, {q['clicks']} clicks)")
    else:
        lines.append("- *(No direct question-pattern queries matched; pull from Natural Anchor Query Pool below.)*")
    lines.append("")

    lines.append("## 4. Natural Anchor Query Pool (Top Topic-Related Non-Brand Queries)")
    for q in brief["natural_anchor_query_pool"][:15]:
        lines.append(f"- `{q['query']}` (pos {q['position']}, {q['impressions']} impr)")
    lines.append("")
    return "\n".join(lines)


def main() -> int:
    ap = argparse.ArgumentParser(description="Generate a GSC-first pre-writing SEO/GEO brief and internal link plan.")
    ap.add_argument("--topic", required=True, help="Target article topic or primary keyword")
    ap.add_argument("--gsc-zip", help="Path to exported GSC .zip file")
    ap.add_argument("--queries-csv", help="Optional standalone Queries.csv / 查询数.csv")
    ap.add_argument("--pages-csv", help="Optional standalone Pages.csv / 网页.csv")
    ap.add_argument("--domain", help="Override domain name (auto-detected from --gsc-zip if omitted)")
    ap.add_argument("--brand-regex", help="Override brand regex to exclude branded queries")
    ap.add_argument("--target-locale", help="Keep only a single locale prefix (e.g. en, es, ru)")
    ap.add_argument("--exclude-locales", default="", help="Comma-separated locale prefixes to exclude (e.g. zh,ja,ko)")
    ap.add_argument("--conversion-url", action="append", default=[], help="Conversion/product URL (repeatable)")
    ap.add_argument("--top-n", type=int, default=12, help="Max rows per candidate table")
    ap.add_argument("--format", choices=["markdown", "json"], default="markdown", help="Output format")
    ap.add_argument("--out", help="Write output to file instead of stdout")
    args = ap.parse_args()

    if not args.gsc_zip and not (args.queries_csv or args.pages_csv):
        ap.error("Provide --gsc-zip or at least one of --queries-csv / --pages-csv")

    auto_domain, q_rows, p_rows = load_gsc_data(args.gsc_zip, args.queries_csv, args.pages_csv)
    domain = (args.domain or auto_domain or "").lower()
    default_brand = re.escape(domain.split(".")[0]) if domain else r"$^"
    brand_pattern = args.brand_regex or DEFAULT_BRAND_REGEX_MAP.get(domain, rf"\b{default_brand}\b")
    brand_re = re.compile(brand_pattern, re.I)

    exclude_locales = {x.strip().lower() for x in args.exclude_locales.split(",") if x.strip()}
    pages = parse_pages(p_rows, exclude_locales=exclude_locales, target_locale=args.target_locale)
    queries = parse_queries(q_rows, brand_re=brand_re)

    brief = build_brief(
        topic=args.topic,
        domain=domain,
        pages=pages,
        queries=queries,
        conversion_urls=args.conversion_url,
        top_n=args.top_n,
    )

    output = json.dumps(brief, ensure_ascii=False, indent=2) if args.format == "json" else render_markdown(brief)
    if args.out:
        with open(args.out, "w", encoding="utf-8") as f:
            f.write(output)
    else:
        sys.stdout.write(output + ("\n" if not output.endswith("\n") else ""))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
