#!/usr/bin/env python3
"""
Prompt Research -> Self-Driving SEO Bridge

Runs JeffLi1993/aeo-prompt-research (or ingests an existing JSON report) and
cross-references discovered search queries + AI search fan-outs against:
  1. $SEO_DATA_DIR/gsc-analytics-latest.json (default: ./data/gsc-analytics-latest.json)
  2. Optional per-site GSC Queries.csv (for strict pos 1-30 Cannibalization Gate)
  3. Self-Driving SEO Four Tracks + Anti-Self-Ranking + 4-Engine GEO Buyer Prompts

Stdlib only (Python 3.10+). Never writes silent zeroes; preserves source & error flags.
"""

from __future__ import annotations

import argparse
import csv
import datetime as dt
import json
import os
import re
import subprocess
import sys
from collections import Counter, defaultdict
from pathlib import Path
from typing import Any
from urllib.parse import urlparse

DATA_DIR = Path(os.environ.get("SEO_DATA_DIR", "./data"))
AEO_REPO_DIR = Path(os.environ.get("AEO_PROMPT_RESEARCH_DIR", "../aeo-prompt-research"))
DEFAULT_CLI = AEO_REPO_DIR / "dist" / "prompt-research.mjs"
DEFAULT_GSC_LATEST = DATA_DIR / "gsc-analytics-latest.json"
DEFAULT_OUT_DIR = DATA_DIR / "prompt-research"

COMPARISON_RE = re.compile(
    r"\b(best|top|vs\.?|versus|alternative|alternatives|compare|comparison|review|reviews|pricing|price|cheaper)\b",
    re.IGNORECASE,
)
AI_SOURCE_HINTS = ("openai", "chatgpt", "claude", "gemini", "perplexity", "ai", "fanout", "fan-out")


def normalize_domain(url_or_domain: str) -> str:
    raw = url_or_domain.strip()
    if "://" not in raw:
        raw = "https://" + raw
    host = (urlparse(raw).hostname or raw).lower()
    return host[4:] if host.startswith("www.") else host


def normalize_query(q: str) -> str:
    return re.sub(r"\s+", " ", q.strip().lower())


def is_ai_fanout_source(source: str) -> bool:
    s = (source or "").lower()
    return any(h in s for h in AI_SOURCE_HINTS)


def run_prompt_research_cli(
    cli_path: Path,
    url: str,
    mode: str,
    country: str,
    language: str,
    max_requests: int | None,
    dry_run: bool,
) -> dict[str, Any]:
    if not cli_path.exists():
        raise FileNotFoundError(
            f"prompt-research CLI not found at {cli_path}. "
            "Clone & build JeffLi1993/aeo-prompt-research first."
        )
    cmd = [
        "node",
        str(cli_path),
        "run",
        url,
        "--mode",
        mode,
        "--country",
        country,
        "--language",
        language,
    ]
    if max_requests is not None:
        cmd.extend(["--max-requests", str(max_requests)])
    if dry_run:
        cmd.append("--dry-run")
    else:
        cmd.extend(["--format", "json"])

    proc = subprocess.run(cmd, capture_output=True, text=True)
    if proc.returncode != 0:
        err_msg = (proc.stderr or proc.stdout or "").strip()
        raise RuntimeError(f"prompt-research CLI exited {proc.returncode}: {err_msg}")

    stdout = proc.stdout.strip()
    if not stdout:
        raise RuntimeError("prompt-research CLI returned empty stdout")
    return json.loads(stdout)


def load_gsc_latest(path: Path) -> dict[str, Any] | None:
    if not path.exists():
        return None
    with path.open("r", encoding="utf-8") as f:
        return json.load(f)


def load_gsc_queries_csv(path: Path | None) -> dict[str, dict[str, Any]]:
    """Load optional per-site GSC Queries.csv for strict pos 1-30 Cannibalization Gate."""
    if not path or not path.exists():
        return {}
    result: dict[str, dict[str, Any]] = {}
    with path.open("r", encoding="utf-8-sig", newline="") as f:
        reader = csv.DictReader(f)
        for row in reader:
            q_raw = (
                row.get("Top queries")
                or row.get("Query")
                or row.get("query")
                or ""
            ).strip()
            if not q_raw:
                continue
            def _num(val: Any) -> float | None:
                if val is None:
                    return None
                s = str(val).strip().replace("%", "").replace(",", "")
                try:
                    return float(s)
                except ValueError:
                    return None

            result[normalize_query(q_raw)] = {
                "query": q_raw,
                "clicks": _num(row.get("Clicks") or row.get("clicks")),
                "impressions": _num(row.get("Impressions") or row.get("impressions")),
                "position": _num(row.get("Position") or row.get("position")),
            }
    return result


def classify_rows(
    report: dict[str, Any],
    domain: str,
    gsc_latest: dict[str, Any] | None,
    gsc_queries: dict[str, dict[str, Any]],
) -> dict[str, Any]:
    rows = report.get("rows") or []
    cannibal_map: dict[str, dict[str, Any]] = {}
    site_summary = None
    site_quick_wins: list[dict[str, Any]] = []

    if gsc_latest:
        for s in gsc_latest.get("siteSummaries") or []:
            if normalize_domain(s.get("domain", "")) == domain:
                site_summary = s
                break
        for qw in gsc_latest.get("quickWins") or []:
            if normalize_domain(qw.get("domain", "")) == domain:
                site_quick_wins.append(qw)
        for c in gsc_latest.get("cannibalization") or []:
            q_norm = normalize_query(c.get("query", ""))
            if q_norm:
                cannibal_map[q_norm] = c

    track4_refresh: list[dict[str, Any]] = []
    track1_comparisons: list[dict[str, Any]] = []
    track2_intent_pages: list[dict[str, Any]] = []
    navigational_brand: list[dict[str, Any]] = []
    unclassified_or_other: list[dict[str, Any]] = []

    intent_counts: Counter[str] = Counter()
    source_counts: Counter[str] = Counter()
    ai_fanout_rows: list[dict[str, Any]] = []

    for row in rows:
        text = (row.get("text") or "").strip()
        if not text:
            continue
        q_norm = normalize_query(text)
        intent = row.get("intent") or "Unclassified"
        topic = row.get("topic") or "Uncategorized"
        source = row.get("source") or "unknown"

        intent_counts[intent] += 1
        source_counts[source] += 1

        gsc_hit = gsc_queries.get(q_norm)
        cannibal_hit = cannibal_map.get(q_norm)

        enriched = {
            "text": text,
            "topic": topic,
            "intent": intent,
            "source": source,
            "is_ai_fanout": is_ai_fanout_source(source),
            "variants_count": len(row.get("variants") or []),
            "gsc_match": gsc_hit,
            "cross_site_cannibalization": cannibal_hit,
        }

        if enriched["is_ai_fanout"]:
            ai_fanout_rows.append(enriched)

        # Gate 1: Hard Cannibalization / Existing GSC Pos 1-30 -> Track 4 / Lane B Refresh
        if cannibal_hit or (
            gsc_hit and gsc_hit.get("position") is not None and gsc_hit["position"] <= 30.0
        ):
            enriched["recommended_lane"] = "Lane B (Refresh Existing URL - Cannibalization Gate)"
            track4_refresh.append(enriched)
            continue

        # Gate 2: Navigational -> Brand/Existing page check
        if intent == "Navigational":
            enriched["recommended_lane"] = "Verify Brand / Navigational Landing Page"
            navigational_brand.append(enriched)
            continue

        # Gate 3: Track 1 (Commercial / Comparison / Alternatives -> Segmented Best X for Y + Track 3 PR)
        if intent == "Commercial" or COMPARISON_RE.search(text):
            enriched["recommended_lane"] = (
                "Track 1 (Segmented Best X for Y - Anti-Self-Ranking) + Track 3 (Off-Site Roundup PR)"
            )
            track1_comparisons.append(enriched)
            continue

        # Gate 4: Track 2 (Tools / Transactional / Informational -> One Question, One Page)
        if intent in ("Tools", "Transactional", "Informational"):
            enriched["recommended_lane"] = (
                "Track 2 (One Question, One Page - Check Existing Routes Before Creating)"
            )
            track2_intent_pages.append(enriched)
            continue

        enriched["recommended_lane"] = "Review Manually"
        unclassified_or_other.append(enriched)

    # Build Top 20 4-Engine GEO Buyer Prompt Set
    # Prioritize: AI fan-out sources first, then Commercial/Tools/Transactional, then higher variant density
    def prompt_score(item: dict[str, Any]) -> tuple[int, int, int]:
        ai_bonus = 2 if item["is_ai_fanout"] else 0
        intent_bonus = {
            "Commercial": 4,
            "Tools": 3,
            "Transactional": 3,
            "Informational": 2,
        }.get(item["intent"], 0)
        return (ai_bonus, intent_bonus, item["variants_count"])

    buyer_candidates = sorted(
        track1_comparisons + track2_intent_pages + track4_refresh,
        key=prompt_score,
        reverse=True,
    )
    seen_buyer: set[str] = set()
    buyer_prompts: list[dict[str, Any]] = []
    for cand in buyer_candidates:
        qn = normalize_query(cand["text"])
        if qn in seen_buyer:
            continue
        seen_buyer.add(qn)
        buyer_prompts.append(cand)
        if len(buyer_prompts) >= 20:
            break

    # Topic rollups
    topic_lanes: dict[str, Counter[str]] = defaultdict(Counter)
    for bucket_name, items in (
        ("Track 4 Refresh", track4_refresh),
        ("Track 1 Comparison/PR", track1_comparisons),
        ("Track 2 Intent Page", track2_intent_pages),
        ("Navigational", navigational_brand),
    ):
        for it in items:
            topic_lanes[it["topic"]][bucket_name] += 1

    return {
        "ok": True,
        "generated_at": dt.datetime.now(dt.timezone.utc).isoformat(),
        "domain": domain,
        "target_url": report.get("url"),
        "page_title": report.get("title"),
        "market": {"gl": report.get("gl"), "hl": report.get("hl")},
        "seeds": report.get("seeds") or [],
        "sources": report.get("sources") or [],
        "errors": report.get("errors") or [],
        "gsc_site_summary": site_summary,
        "gsc_site_quick_wins_top5": site_quick_wins[:5],
        "counts": {
            "total_rows": len(rows),
            "ai_fanout_rows": len(ai_fanout_rows),
            "track4_refresh": len(track4_refresh),
            "track1_comparisons": len(track1_comparisons),
            "track2_intent_pages": len(track2_intent_pages),
            "navigational_brand": len(navigational_brand),
            "unclassified_or_other": len(unclassified_or_other),
        },
        "intent_distribution": dict(intent_counts),
        "source_distribution": dict(source_counts),
        "topic_summary": [
            {"topic": t.get("name"), "count": t.get("count"), "lanes": dict(topic_lanes.get(t.get("name", ""), {}))}
            for t in (report.get("topics") or [])
        ],
        "buyer_prompts_for_4_engine_audit": buyer_prompts,
        "buckets": {
            "track4_refresh": track4_refresh,
            "track1_comparisons": track1_comparisons,
            "track2_intent_pages": track2_intent_pages,
            "navigational_brand": navigational_brand,
            "unclassified_or_other": unclassified_or_other,
        },
    }


def render_markdown(triage: dict[str, Any]) -> str:
    lines: list[str] = []
    domain = triage["domain"]
    lines.append(f"# Prompt Research -> Self-Driving SEO Triage: `{domain}`")
    lines.append("")
    lines.append(f"- **Target URL**: {triage.get('target_url')}")
    lines.append(f"- **Generated At**: {triage.get('generated_at')}")
    lines.append(f"- **Market**: `{triage['market'].get('gl')}` / `{triage['market'].get('hl')}`")
    seeds = [s.get("seed", "") for s in triage.get("seeds") or [] if s.get("seed")]
    if seeds:
        lines.append(f"- **Extracted Seeds**: {', '.join(f'`{s}`' for s in seeds)}")
    gsc = triage.get("gsc_site_summary")
    if gsc:
        lines.append(
            f"- **GSC 28d Baseline**: {gsc.get('clicks')} clicks / "
            f"{gsc.get('impressions')} impr / CTR {gsc.get('ctrPct')}% / pos {gsc.get('position')}"
        )
    else:
        lines.append("- **GSC 28d Baseline**: `waiting_for_data` (domain not found in gsc-analytics-latest.json)")

    c = triage["counts"]
    lines.append("")
    lines.append("## Summary Counts")
    lines.append("")
    lines.append("| Metric | Count |")
    lines.append("| :--- | ---: |")
    lines.append(f"| Total Discovered Queries | {c['total_rows']} |")
    lines.append(f"| AI Search Fan-Outs | {c['ai_fanout_rows']} |")
    lines.append(f"| Track 4 / Lane B (Refresh Existing - Cannibalization Gate) | {c['track4_refresh']} |")
    lines.append(f"| Track 1 + Track 3 (Segmented `Best X for Y` + Off-Site PR) | {c['track1_comparisons']} |")
    lines.append(f"| Track 2 (`One Question, One Page` Candidates) | {c['track2_intent_pages']} |")
    lines.append(f"| Navigational / Brand | {c['navigational_brand']} |")
    lines.append(f"| Unclassified / Other | {c['unclassified_or_other']} |")

    if triage.get("errors"):
        lines.append("")
        lines.append("## Partial Failures / Warnings")
        for err in triage["errors"]:
            lines.append(f"- {err}")

    if triage.get("topic_summary"):
        lines.append("")
        lines.append("## Topic Clusters")
        lines.append("")
        lines.append("| Topic | Queries | Track Split |")
        lines.append("| :--- | ---: | :--- |")
        for t in triage["topic_summary"][:20]:
            split_str = ", ".join(f"{k}: {v}" for k, v in (t.get("lanes") or {}).items()) or "-"
            lines.append(f"| {t['topic']} | {t['count']} | {split_str} |")

    lines.append("")
    lines.append("## Ready-to-Use 4-Engine GEO Buyer Prompt Set (Top 20)")
    lines.append("")
    for idx, p in enumerate(triage.get("buyer_prompts_for_4_engine_audit") or [], 1):
        tag = "AI-FanOut" if p["is_ai_fanout"] else p["source"]
        lines.append(f"{idx}. `{p['text']}` — *{p['intent']}* | topic: `{p['topic']}` | src: `{tag}`")

    def _emit_bucket(title: str, items: list[dict[str, Any]], limit: int = 20) -> None:
        if not items:
            return
        lines.append("")
        lines.append(f"## {title} (showing up to {limit} of {len(items)})")
        lines.append("")
        lines.append("| Query | Intent | Topic | Source | Notes |")
        lines.append("| :--- | :--- | :--- | :--- | :--- |")
        for it in items[:limit]:
            notes = []
            if it.get("gsc_match"):
                gm = it["gsc_match"]
                notes.append(f"GSC pos {gm.get('position')} ({gm.get('impressions')} impr)")
            if it.get("cross_site_cannibalization"):
                doms = [d.get("domain") for d in it["cross_site_cannibalization"].get("domains") or []]
                notes.append(f"Cross-site: {', '.join(doms)}")
            note_str = "; ".join(notes) or "-"
            lines.append(
                f"| {it['text']} | {it['intent']} | {it['topic']} | {it['source']} | {note_str} |"
            )

    _emit_bucket("Track 4 / Lane B: Refresh Existing Pages (Do Not Create Duplicate Pages)", triage["buckets"]["track4_refresh"])
    _emit_bucket("Track 1 + Track 3: Segmented Comparisons & Off-Site Roundup PR", triage["buckets"]["track1_comparisons"])
    _emit_bucket("Track 2: One Question, One Page Candidates (Check Local Routes First)", triage["buckets"]["track2_intent_pages"])

    if triage.get("gsc_site_quick_wins_top5"):
        lines.append("")
        lines.append("## Existing GSC Track 4 Quick Wins on This Domain (Pos 4-15)")
        lines.append("")
        for qw in triage["gsc_site_quick_wins_top5"]:
            lines.append(
                f"- {qw.get('page')} — pos `{qw.get('position')}`, "
                f"`{qw.get('impressions')}` impr, CTR `{qw.get('ctrPct')}%`"
            )

    lines.append("")
    lines.append("> Note: Model search fan-outs reflect what AI engines query when browsing, not raw user chat logs. Always check local routes and GSC pos 1-30 before creating any new URL.")
    return "\n".join(lines) + "\n"


def main() -> int:
    parser = argparse.ArgumentParser(
        description="Bridge JeffLi1993/aeo-prompt-research reports into Self-Driving SEO."
    )
    src_group = parser.add_mutually_exclusive_group(required=True)
    src_group.add_argument("--url", help="Target public URL to research via prompt-research CLI.")
    src_group.add_argument(
        "--report-json",
        type=Path,
        help="Existing prompt-research JSON report to triage offline (zero API cost).",
    )
    parser.add_argument("--mode", choices=["quick", "standard", "full"], default="standard")
    parser.add_argument("--country", default="us")
    parser.add_argument("--language", default="en")
    parser.add_argument("--max-requests", type=int, default=None)
    parser.add_argument("--dry-run", action="store_true", help="Estimate base calls without spending credits.")
    parser.add_argument("--cli-path", type=Path, default=DEFAULT_CLI)
    parser.add_argument("--gsc-latest", type=Path, default=DEFAULT_GSC_LATEST)
    parser.add_argument("--gsc-queries-csv", type=Path, default=None)
    parser.add_argument("--out-dir", type=Path, default=DEFAULT_OUT_DIR)
    args = parser.parse_args()

    if args.url and args.dry_run:
        est = run_prompt_research_cli(
            args.cli_path,
            args.url,
            args.mode,
            args.country,
            args.language,
            args.max_requests,
            dry_run=True,
        )
        domain = normalize_domain(args.url)
        gsc_latest = load_gsc_latest(args.gsc_latest)
        site_summary = None
        quick_wins = []
        if gsc_latest:
            for s in gsc_latest.get("siteSummaries") or []:
                if normalize_domain(s.get("domain", "")) == domain:
                    site_summary = s
                    break
            quick_wins = [
                qw
                for qw in (gsc_latest.get("quickWins") or [])
                if normalize_domain(qw.get("domain", "")) == domain
            ][:5]
        out = {
            "ok": True,
            "dry_run": True,
            "domain": domain,
            "prompt_research_estimate": est,
            "gsc_site_summary": site_summary,
            "gsc_quick_wins_top5": quick_wins,
        }
        print(json.dumps(out, indent=2, ensure_ascii=False))
        return 0

    if args.report_json:
        with args.report_json.open("r", encoding="utf-8") as f:
            report = json.load(f)
    else:
        report = run_prompt_research_cli(
            args.cli_path,
            args.url,
            args.mode,
            args.country,
            args.language,
            args.max_requests,
            dry_run=False,
        )

    domain = normalize_domain(report.get("url") or args.url or "unknown")
    gsc_latest = load_gsc_latest(args.gsc_latest)
    gsc_queries = load_gsc_queries_csv(args.gsc_queries_csv)

    triage = classify_rows(report, domain, gsc_latest, gsc_queries)
    md = render_markdown(triage)

    args.out_dir.mkdir(parents=True, exist_ok=True)
    stamp = dt.date.today().isoformat()
    safe_domain = re.sub(r"[^a-z0-9.-]+", "_", domain)
    json_path = args.out_dir / f"{safe_domain}-{stamp}-triage.json"
    md_path = args.out_dir / f"{safe_domain}-{stamp}-triage.md"

    json_path.write_text(json.dumps(triage, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    md_path.write_text(md, encoding="utf-8")

    print(
        json.dumps(
            {
                "ok": True,
                "domain": domain,
                "counts": triage["counts"],
                "json_out": str(json_path),
                "md_out": str(md_path),
            },
            indent=2,
            ensure_ascii=False,
        )
    )
    return 0


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except Exception as exc:
        print(json.dumps({"ok": False, "error": str(exc)}, ensure_ascii=False), file=sys.stderr)
        raise SystemExit(1)
