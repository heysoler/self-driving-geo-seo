#!/usr/bin/env python3
"""Batch Self-Driving SEO analyzer for exported Google Search Console .zip files.

Standard library only (Python 3.10+). Supports both Chinese and English GSC CSV headers.
Computes:
- Deduplicated site totals (preferring sc-domain over URL-prefix duplicates)
- 4-week linear growth curve (W4/W1 clicks and impressions multiplier)
- Brand vs non-brand split using per-domain brand regexes
- Track 1 / Track 2 / Track 4 (position 4-15) breakdown & quick-win queues
- HTTP / www host canonicalization leaks
- Cross-site query cannibalization across a multi-site portfolio
"""
from __future__ import annotations

import argparse
import csv
import glob
import io
import json
import os
import re
import zipfile
from collections import defaultdict
from urllib.parse import urlparse

# Optional domain -> brand regex mapping.
# Populate via config/sites.config.json (SITES_CONFIG_PATH) or --brand-map JSON.
DEFAULT_BRAND_REGEX_MAP: dict[str, str] = {}


def load_sites_config_brand_map(config_path: str | None = None) -> dict[str, str]:
    path = config_path or os.environ.get("SITES_CONFIG_PATH", "")
    if not path or not os.path.exists(path):
        return {}
    try:
        with open(path, encoding="utf-8") as f:
            cfg = json.load(f)
        out: dict[str, str] = {}
        for site in cfg.get("sites", []):
            d = (site.get("domain") or "").strip().lower()
            rx = (site.get("brandRegex") or "").strip()
            if d and rx:
                out[d] = rx
        return out
    except Exception:
        return {}

T1_RE = re.compile(
    r"^(/[a-z]{2}(-[a-z]{2})?)?/(alternatives(/|$)|vs(/|$)|solutions(/|$)|m(/|$)|compare(/|$)|hub/[^/]*(-review|-vs-|alternative)[^/]*$|blog/[^/]*(-vs-|alternative|compared)[^/]*$)",
    re.I,
)
T2_RE = re.compile(
    r"^(/[a-z]{2}(-[a-z]{2})?)?/(tools|templates|use-cases|lora|celebrity|generator|calculator|converter|maker|editor)(/|$)",
    re.I,
)


def parse_float(s: str | None) -> float | None:
    raw = (s or "").strip().replace("%", "").replace(",", "")
    if not raw:
        return None
    try:
        return float(raw)
    except ValueError:
        return None


def parse_int(s: str | None) -> int:
    val = parse_float(s)
    return int(round(val)) if val is not None else 0


def read_csv_from_zip(zf: zipfile.ZipFile, names: list[str]) -> list[dict[str, str]]:
    for name in names:
        if name in zf.namelist():
            text = zf.read(name).decode("utf-8-sig")
            return list(csv.DictReader(io.StringIO(text)))
    return []


def extract_domain(filename: str) -> tuple[str, bool]:
    base = os.path.basename(filename)
    m = re.match(r"^(.*?)-Performance-on-Search-\d{4}-\d{2}-\d{2}\.zip$", base)
    raw = m.group(1) if m else base
    is_url_prefix = raw.startswith("https___") or raw.startswith("http___")
    domain = re.sub(r"^https?___", "", raw).rstrip("_").lower()
    return domain, is_url_prefix


def analyze_zip(zip_path: str, brand_map: dict[str, str]) -> dict:
    domain, is_url_prefix = extract_domain(zip_path)
    with zipfile.ZipFile(zip_path) as zf:
        chart = read_csv_from_zip(zf, ["图表.csv", "Chart.csv"])
        queries = read_csv_from_zip(zf, ["查询数.csv", "Queries.csv"])
        pages = read_csv_from_zip(zf, ["网页.csv", "Pages.csv"])

    chart_rows = []
    for r in chart:
        dt = r.get("日期") or r.get("Date") or ""
        if dt:
            chart_rows.append({
                "date": dt,
                "clicks": parse_int(r.get("点击次数") or r.get("Clicks")),
                "impressions": parse_int(r.get("展示") or r.get("Impressions")),
                "ctr": parse_float(r.get("点击率") or r.get("CTR")),
                "pos": parse_float(r.get("排名") or r.get("Position")),
            })
    chart_rows.sort(key=lambda x: x["date"])

    total_clicks = sum(r["clicks"] for r in chart_rows)
    total_impr = sum(r["impressions"] for r in chart_rows)
    avg_ctr = round(100.0 * total_clicks / total_impr, 2) if total_impr else 0.0
    pos_weighted = sum((r["pos"] or 0.0) * r["impressions"] for r in chart_rows if r["pos"] is not None)
    avg_pos = round(pos_weighted / total_impr, 1) if total_impr else None

    weeks = []
    if len(chart_rows) >= 7:
        window = chart_rows[max(0, len(chart_rows) - 28):]
        for idx in range(0, len(window), 7):
            chunk = window[idx:idx + 7]
            if chunk:
                weeks.append({
                    "start": chunk[0]["date"],
                    "end": chunk[-1]["date"],
                    "days": len(chunk),
                    "clicks": sum(x["clicks"] for x in chunk),
                    "impressions": sum(x["impressions"] for x in chunk),
                })

    w1_c, w4_c = (weeks[0]["clicks"], weeks[-1]["clicks"]) if weeks else (0, 0)
    w1_i, w4_i = (weeks[0]["impressions"], weeks[-1]["impressions"]) if weeks else (0, 0)
    click_mult = round(w4_c / w1_c, 2) if w1_c > 0 else (None if w4_c == 0 else "new")
    impr_mult = round(w4_i / w1_i, 2) if w1_i > 0 else (None if w4_i == 0 else "new")

    default_brand = re.escape(domain.split(".")[0])
    brand_re = re.compile(brand_map.get(domain, rf"\b{default_brand}\b"), re.I)

    q_parsed = []
    brand_clicks = nb_clicks = nb_clicked_q = 0
    for r in queries:
        q = (r.get("热门查询") or r.get("Top queries") or "").strip()
        c = parse_int(r.get("点击次数") or r.get("Clicks"))
        im = parse_int(r.get("展示") or r.get("Impressions"))
        ctr = parse_float(r.get("点击率") or r.get("CTR")) or 0.0
        pos = parse_float(r.get("排名") or r.get("Position"))
        is_b = bool(brand_re.search(q))
        if is_b:
            brand_clicks += c
        else:
            nb_clicks += c
            if c > 0:
                nb_clicked_q += 1
        q_parsed.append({"query": q, "clicks": c, "impressions": im, "ctr": ctr, "pos": pos, "is_brand": is_b})

    q_total_clicks = brand_clicks + nb_clicks
    nb_share_pct = round(100.0 * nb_clicks / q_total_clicks, 1) if q_total_clicks > 0 else None

    p_parsed = []
    http_leaks = 0
    hosts_seen = set()
    for r in pages:
        url = (r.get("排名靠前的网页") or r.get("Top pages") or "").strip()
        c = parse_int(r.get("点击次数") or r.get("Clicks"))
        im = parse_int(r.get("展示") or r.get("Impressions"))
        ctr = parse_float(r.get("点击率") or r.get("CTR")) or 0.0
        pos = parse_float(r.get("排名") or r.get("Position"))
        pu = urlparse(url)
        if pu.scheme == "http":
            http_leaks += 1
        if pu.netloc:
            hosts_seen.add(pu.netloc.lower())
        p_parsed.append({
            "url": url,
            "path": pu.path.rstrip("/") or "/",
            "clicks": c,
            "impressions": im,
            "ctr": ctr,
            "pos": pos,
        })

    t1 = [p for p in p_parsed if T1_RE.match(p["path"])]
    t2 = [p for p in p_parsed if T2_RE.match(p["path"]) and p not in t1]
    t4 = [p for p in p_parsed if p["path"] != "/" and p not in t1 and p not in t2 and p["pos"] is not None and 4.0 <= p["pos"] <= 15.0]
    pos4_15_pages = sorted(
        [p for p in p_parsed if p["pos"] is not None and 4.0 <= p["pos"] <= 15.0 and p["impressions"] >= 50],
        key=lambda x: (-x["impressions"], x["ctr"]),
    )
    pos4_15_queries = sorted(
        [q for q in q_parsed if not q["is_brand"] and q["pos"] is not None and 4.0 <= q["pos"] <= 15.0 and q["impressions"] >= 50],
        key=lambda x: (-x["impressions"], x["ctr"]),
    )

    return {
        "domain": domain,
        "is_url_prefix": is_url_prefix,
        "zip_file": os.path.basename(zip_path),
        "date_range": [chart_rows[0]["date"], chart_rows[-1]["date"]] if chart_rows else [],
        "total_clicks": total_clicks,
        "total_impr": total_impr,
        "avg_ctr": avg_ctr,
        "avg_pos": avg_pos,
        "weeks": weeks,
        "click_mult": click_mult,
        "impr_mult": impr_mult,
        "nb_share_pct": nb_share_pct,
        "nb_clicked_queries": nb_clicked_q,
        "http_leak_count": http_leaks,
        "hosts_seen": sorted(hosts_seen),
        "t1": {"pages": len(t1), "clicks": sum(p["clicks"] for p in t1), "impr": sum(p["impressions"] for p in t1)},
        "t2": {"pages": len(t2), "clicks": sum(p["clicks"] for p in t2), "impr": sum(p["impressions"] for p in t2)},
        "t4": {"pages": len(t4), "clicks": sum(p["clicks"] for p in t4), "impr": sum(p["impressions"] for p in t4)},
        "pos4_15_pages_top": pos4_15_pages[:10],
        "pos4_15_queries_top": pos4_15_queries[:10],
    }


def main() -> None:
    parser = argparse.ArgumentParser(description="Analyze exported GSC .zip files with Self-Driving SEO rules.")
    parser.add_argument("--input-dir", required=True, help="Directory containing GSC Performance .zip exports")
    parser.add_argument("--out-json", help="Optional path to write full structured JSON output")
    parser.add_argument("--brand-map", help="Optional JSON file mapping domain -> brand regex")
    parser.add_argument("--sites-config", help="Optional path to sites.config.json (or set SITES_CONFIG_PATH)")
    args = parser.parse_args()

    brand_map = dict(DEFAULT_BRAND_REGEX_MAP)
    brand_map.update(load_sites_config_brand_map(args.sites_config))
    if args.brand_map:
        with open(args.brand_map, encoding="utf-8") as f:
            brand_map.update(json.load(f))

    zips = sorted(glob.glob(os.path.join(args.input_dir, "*.zip")))
    if not zips:
        raise SystemExit(f"No .zip files found in {args.input_dir}")

    by_domain: dict[str, dict] = {}
    for zp in zips:
        res = analyze_zip(zp, brand_map)
        d = res["domain"]
        if d not in by_domain or (by_domain[d]["is_url_prefix"] and not res["is_url_prefix"]):
            by_domain[d] = res

    sites = sorted(by_domain.values(), key=lambda x: (-x["total_clicks"], -x["total_impr"]))

    # Cross-site cannibalization scan
    q_map: dict[str, dict[str, dict]] = defaultdict(dict)
    for s in sites:
        zp = os.path.join(args.input_dir, s["zip_file"])
        with zipfile.ZipFile(zp) as zf:
            for r in read_csv_from_zip(zf, ["查询数.csv", "Queries.csv"]):
                q = (r.get("热门查询") or r.get("Top queries") or "").strip().lower()
                im = parse_int(r.get("展示") or r.get("Impressions"))
                if im >= 30 and q:
                    q_map[q][s["domain"]] = {
                        "clicks": parse_int(r.get("点击次数") or r.get("Clicks")),
                        "impr": im,
                        "pos": parse_float(r.get("排名") or r.get("Position")),
                    }
    overlaps = sorted(
        [(q, ds) for q, ds in q_map.items() if len(ds) >= 2],
        key=lambda x: -sum(v["impr"] for v in x[1].values()),
    )

    if args.out_json:
        os.makedirs(os.path.dirname(os.path.abspath(args.out_json)), exist_ok=True)
        with open(args.out_json, "w", encoding="utf-8") as f:
            json.dump({"sites": sites, "cross_site_overlaps": overlaps[:50]}, f, ensure_ascii=False, indent=2)

    print(f"Analyzed {len(sites)} unique domains (from {len(zips)} zip exports)")
    print(f"{'Domain':<28} {'Clicks':>7} {'Impr':>8} {'CTR%':>6} {'Pos':>5} {'NB%':>6} {'W4/W1c':>7} {'W4/W1i':>7} {'HTTP':>4} {'Hosts':>5}")
    print("-" * 100)
    for s in sites:
        nb = f"{s['nb_share_pct']:.0f}%" if s["nb_share_pct"] is not None else "-"
        cm = str(s["click_mult"]) if s["click_mult"] is not None else "-"
        im = str(s["impr_mult"]) if s["impr_mult"] is not None else "-"
        pos = f"{s['avg_pos']:.1f}" if s["avg_pos"] is not None else "-"
        print(f"{s['domain']:<28} {s['total_clicks']:>7} {s['total_impr']:>8} {s['avg_ctr']:>6.2f} {pos:>5} {nb:>6} {cm:>7} {im:>7} {s['http_leak_count']:>4} {len(s['hosts_seen']):>5}")

    if overlaps:
        print("\n=== Top Cross-Site Query Overlaps ===")
        for q, ds in overlaps[:15]:
            summary = ", ".join(
                f"{d}({v['clicks']}c/{v['impr']}i/p{v['pos']})"
                for d, v in sorted(ds.items(), key=lambda kv: -kv[1]["impr"])
            )
            print(f"  {q}: {summary}")


if __name__ == "__main__":
    main()
