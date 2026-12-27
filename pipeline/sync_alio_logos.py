#!/usr/bin/env python3
"""
Batch-sync official public institution CI logos directly from ALIO
(https://www.alio.go.kr/organ/organDisclosureList.do -> /organ/findOrganApbaList.json).

Features:
- Queries all pages of ALIO's public institution list (~356 institutions).
- Matches ALIO `apbaId` against `organization.alio_institution_code` (with normalized-name fallback).
- Downloads official ALIO CI images in parallel, trims excess white/transparent borders,
  converts clean white backgrounds to transparent, and normalizes into crisp horizontal WebP
  assets suitable for wide rectangular CI slots (max 320x96).
- Preserves any existing manually curated logos for organizations not present on ALIO
  (e.g., non-ALIO entities) so 100% coverage is never lost.
- Outputs `site/assets/logos/manifest.json` mapping string `organizationId` -> relative URL.
"""

from __future__ import annotations

import argparse
import concurrent.futures
import json
import os
import re
import sqlite3
import ssl
import sys
import urllib.parse
import urllib.request
from io import BytesIO
from pathlib import Path
from typing import Any

from PIL import Image

REPO_ROOT = Path(__file__).resolve().parent.parent
DEFAULT_DB = REPO_ROOT / "data" / "apply_helper.db"
DEFAULT_OUT_DIR = REPO_ROOT / "site" / "assets" / "logos"

ALIO_API_URL = "https://www.alio.go.kr/organ/findOrganApbaList.json"
ALIO_REFERER = "https://www.alio.go.kr/organ/organDisclosureList.do"
USER_AGENT = (
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) "
    "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36"
)


def make_ssl_context() -> ssl.SSLContext:
    ctx = ssl.create_default_context()
    ctx.check_hostname = False
    ctx.verify_mode = ssl.CERT_NONE
    return ctx


def normalize_name(name: str) -> str:
    s = re.sub(r"\(주\)|㈜|\(재\)|\(사\)|주식회사|재단법인|사단법인", "", name or "")
    return re.sub(r"\s+", "", s).strip().lower()


def fetch_alio_page(page_no: int, ctx: ssl.SSLContext) -> dict[str, Any]:
    payload = json.dumps(
        {
            "apbaType": [],
            "jidtDptm": [],
            "area": [],
            "apbaNa": "",
            "apba_id": "",
            "pageNo": page_no,
        }
    ).encode("utf-8")
    req = urllib.request.Request(
        ALIO_API_URL,
        data=payload,
        headers={
            "User-Agent": USER_AGENT,
            "Referer": ALIO_REFERER,
            "Content-Type": "application/json;charset=UTF-8",
            "X-Requested-With": "XMLHttpRequest",
        },
        method="POST",
    )
    with urllib.request.urlopen(req, context=ctx, timeout=20) as resp:
        return json.loads(resp.read().decode("utf-8"))


def fetch_all_alio_institutions(ctx: ssl.SSLContext) -> list[dict[str, Any]]:
    first = fetch_alio_page(1, ctx)
    inner = first.get("data") or first
    ol = inner.get("organList") or {}
    page_meta = ol.get("page") or {}
    total_pages = int(page_meta.get("totalPage") or 1)
    items: list[dict[str, Any]] = list(ol.get("result") or [])

    if total_pages > 1:
        with concurrent.futures.ThreadPoolExecutor(max_workers=8) as pool:
            futures = {
                pool.submit(fetch_alio_page, p, ctx): p for p in range(2, total_pages + 1)
            }
            for fut in concurrent.futures.as_completed(futures):
                data = fut.result()
                d_inner = data.get("data") or data
                items.extend((d_inner.get("organList") or {}).get("result") or [])

    # Deduplicate by apbaId while keeping entries that have a logo
    by_code: dict[str, dict[str, Any]] = {}
    for item in items:
        code = (item.get("apbaId") or "").strip()
        if not code:
            continue
        prev = by_code.get(code)
        if not prev or (not prev.get("logo") and item.get("logo")):
            by_code[code] = item
    return list(by_code.values())


def build_alio_logo_url(item: dict[str, Any]) -> str | None:
    sub = (item.get("submissionNo") or "").strip()
    logo = (item.get("logo") or "").strip()
    if len(sub) < 8 or not logo:
        return None
    encoded_logo = urllib.parse.quote(logo, safe="/")
    return f"https://www.alio.go.kr/upload/report/{sub[:4]}/{sub[4:6]}/{sub[6:8]}/{sub}/{encoded_logo}"


def is_border_white(im: Image.Image) -> bool:
    """Check if the image corners are predominantly solid white/near-white."""
    rgba = im.convert("RGBA")
    w, h = rgba.size
    samples = [
        rgba.getpixel((0, 0)),
        rgba.getpixel((w - 1, 0)),
        rgba.getpixel((0, h - 1)),
        rgba.getpixel((w - 1, h - 1)),
    ]
    white_corners = sum(
        1 for r, g, b, a in samples if a > 200 and r > 235 and g > 235 and b > 235
    )
    return white_corners >= 3


def trim_and_normalize_logo(raw: bytes, max_w: int = 320, max_h: int = 96) -> Image.Image:
    im = Image.open(BytesIO(raw))
    # Handle palette/CMYK/grayscale cleanly
    if im.mode == "CMYK":
        im = im.convert("RGB")
    rgba = im.convert("RGBA")

    # If the image has a white matte background, gently remove edge-connected near-white background
    # via flood-fill from the borders so interior white shapes inside emblems stay intact!
    if is_border_white(rgba):
        rgba = flood_remove_white_bg(rgba, thresh=242)

    bbox = rgba.getbbox()
    if bbox:
        rgba = rgba.crop(bbox)

    w, h = rgba.size
    if w == 0 or h == 0:
        raise ValueError("Empty logo after trimming")

    # Resize to fit neatly inside (max_w, max_h) without upscaling tiny images aggressively
    scale = min(max_w / w, max_h / h)
    if scale > 2.0:
        scale = 2.0
    if scale < 1.0 or (w < 120 and h < 48):
        new_w = max(1, int(round(w * scale)))
        new_h = max(1, int(round(h * scale)))
        rgba = rgba.resize((new_w, new_h), Image.Resampling.LANCZOS)

    return rgba


def flood_remove_white_bg(im: Image.Image, thresh: int = 242) -> Image.Image:
    """Remove border-connected near-white background pixels while preserving white fills inside marks."""
    w, h = im.size
    px = im.load()
    visited = bytearray(w * h)
    stack: list[tuple[int, int]] = []

    def is_bg(x: int, y: int) -> bool:
        r, g, b, a = px[x, y]
        if a < 16:
            return True
        return r >= thresh and g >= thresh and b >= thresh and abs(r - g) < 12 and abs(g - b) < 12

    for x in range(w):
        if is_bg(x, 0):
            stack.append((x, 0))
            visited[x] = 1
        if is_bg(x, h - 1):
            stack.append((x, h - 1))
            visited[(h - 1) * w + x] = 1
    for y in range(h):
        if is_bg(0, y) and not visited[y * w]:
            stack.append((0, y))
            visited[y * w] = 1
        if is_bg(w - 1, y) and not visited[y * w + (w - 1)]:
            stack.append((w - 1, y))
            visited[y * w + (w - 1)] = 1

    while stack:
        x, y = stack.pop()
        r, g, b, _ = px[x, y]
        px[x, y] = (r, g, b, 0)
        if x > 0:
            idx = y * w + (x - 1)
            if not visited[idx] and is_bg(x - 1, y):
                visited[idx] = 1
                stack.append((x - 1, y))
        if x + 1 < w:
            idx = y * w + (x + 1)
            if not visited[idx] and is_bg(x + 1, y):
                visited[idx] = 1
                stack.append((x + 1, y))
        if y > 0:
            idx = (y - 1) * w + x
            if not visited[idx] and is_bg(x, y - 1):
                visited[idx] = 1
                stack.append((x, y - 1))
        if y + 1 < h:
            idx = (y + 1) * w + x
            if not visited[idx] and is_bg(x, y + 1):
                visited[idx] = 1
                stack.append((x, y + 1))

    return im


def download_and_save(
    org_id: int,
    org_name: str,
    url: str,
    out_dir: Path,
    ctx: ssl.SSLContext,
) -> tuple[int, str | None, tuple[int, int] | None, str | None]:
    try:
        req = urllib.request.Request(
            url,
            headers={"User-Agent": USER_AGENT, "Referer": ALIO_REFERER},
        )
        with urllib.request.urlopen(req, context=ctx, timeout=15) as resp:
            raw = resp.read()
        if len(raw) < 100:
            return org_id, None, None, f"too small ({len(raw)}B)"
        im = trim_and_normalize_logo(raw)
        out_path = out_dir / f"{org_id}.webp"
        im.save(out_path, format="WEBP", quality=90, method=6)
        # Clean up any legacy png/svg for this org_id so no stale duplicate stays
        for old_ext in ("png", "svg", "jpg", "jpeg"):
            old_file = out_dir / f"{org_id}.{old_ext}"
            if old_file.exists():
                old_file.unlink()
        return org_id, f"./assets/logos/{org_id}.webp", im.size, None
    except Exception as exc:
        return org_id, None, None, f"{org_name}: {exc}"


def main() -> int:
    parser = argparse.ArgumentParser(description="Sync all ALIO official CI logos.")
    parser.add_argument("--db", type=Path, default=DEFAULT_DB)
    parser.add_argument("--out-dir", type=Path, default=DEFAULT_OUT_DIR)
    parser.add_argument("--workers", type=int, default=12)
    args = parser.parse_args()

    args.out_dir.mkdir(parents=True, exist_ok=True)
    ctx = make_ssl_context()

    print("1. Fetching ALIO institution list...")
    alio_items = fetch_all_alio_institutions(ctx)
    print(f"   Fetched {len(alio_items)} ALIO institutions.")

    alio_by_code = {
        (item.get("apbaId") or "").strip(): item
        for item in alio_items
        if (item.get("apbaId") or "").strip()
    }
    alio_by_name = {
        normalize_name(item.get("apbaNa") or ""): item
        for item in alio_items
        if item.get("apbaNa")
    }

    conn = sqlite3.connect(str(args.db))
    cur = conn.cursor()
    orgs = cur.execute(
        "SELECT id, name, alio_institution_code FROM organization ORDER BY id"
    ).fetchall()

    # Load existing manifest to preserve non-ALIO fallbacks (e.g. Koscom)
    manifest_path = args.out_dir / "manifest.json"
    existing_manifest: dict[str, str] = {}
    if manifest_path.exists():
        existing_manifest = json.loads(manifest_path.read_text(encoding="utf-8"))

    tasks: list[tuple[int, str, str]] = []
    unmatched: list[tuple[int, str, str | None]] = []
    updated_codes: list[tuple[str, int]] = []

    for org_id, name, alio_code in orgs:
        item = alio_by_code.get((alio_code or "").strip())
        if not item:
            item = alio_by_name.get(normalize_name(name))
            if item and not alio_code:
                updated_codes.append((item["apbaId"], org_id))
        if not item:
            unmatched.append((org_id, name, alio_code))
            continue
        url = build_alio_logo_url(item)
        if not url:
            unmatched.append((org_id, name, alio_code))
            continue
        tasks.append((org_id, name, url))

    if updated_codes:
        cur.executemany(
            "UPDATE organization SET alio_institution_code = ? WHERE id = ?",
            updated_codes,
        )
        conn.commit()
        print(f"   Backfilled alio_institution_code for {len(updated_codes)} org(s).")
    conn.close()

    print(f"2. Downloading & normalizing {len(tasks)} ALIO official CI logos ({args.workers} workers)...")
    manifest: dict[str, str] = {}
    ok_count = 0
    errors: list[str] = []
    ratios: list[float] = []

    with concurrent.futures.ThreadPoolExecutor(max_workers=args.workers) as pool:
        futures = [
            pool.submit(download_and_save, oid, name, url, args.out_dir, ctx)
            for oid, name, url in tasks
        ]
        for fut in concurrent.futures.as_completed(futures):
            oid, rel_url, dims, err = fut.result()
            if rel_url and dims:
                manifest[str(oid)] = rel_url
                ok_count += 1
                ratios.append(dims[0] / max(1, dims[1]))
            else:
                errors.append(f"#{oid} {err}")

    # Preserve existing non-ALIO curated logos for any org that failed or is not in ALIO
    preserved = 0
    for oid_str, rel_url in existing_manifest.items():
        if oid_str not in manifest:
            fname = rel_url.split("/")[-1]
            if (args.out_dir / fname).exists():
                manifest[oid_str] = rel_url
                preserved += 1

    sorted_manifest = {k: manifest[k] for k in sorted(manifest.keys(), key=int)}
    manifest_path.write_text(
        json.dumps(sorted_manifest, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )

    total_bytes = sum(
        p.stat().st_size for p in args.out_dir.iterdir() if p.is_file() and p.name != "manifest.json"
    )
    avg_ratio = sum(ratios) / len(ratios) if ratios else 0.0
    print(f"3. Done!")
    print(f"   - ALIO downloaded OK : {ok_count}/{len(tasks)}")
    print(f"   - Preserved non-ALIO : {preserved}")
    print(f"   - Total in manifest  : {len(sorted_manifest)}/{len(orgs)}")
    print(f"   - Total asset size   : {total_bytes / 1024:.1f} KB ({total_bytes / (1024*1024):.2f} MB)")
    print(f"   - Avg aspect ratio   : {avg_ratio:.2f}:1 (width:height)")
    if unmatched:
        print(f"   - Unmatched on ALIO ({len(unmatched)}): {unmatched[:10]}")
    if errors:
        print(f"   - Download errors ({len(errors)}): {errors[:10]}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
