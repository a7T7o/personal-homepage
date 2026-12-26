#!/usr/bin/env python3
"""Render lightweight page images for every PDF under public/files.

The archive dialog opens page previews instantly instead of waiting for
multi-megabyte PDFs; original PDFs stay available for new-tab viewing/download.
Output: public/files/previews/<pdf-relative-path-without-.pdf>/NN.webp
"""

from __future__ import annotations

import io
import sys
import time
from pathlib import Path

import pymupdf
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
FILES_DIR = ROOT / "public" / "files"
PREVIEW_DIR = FILES_DIR / "previews"
PAGE_WIDTH = 720
WEBP_QUALITY = 50
LQ_WIDTH = 360
LQ_QUALITY = 38


def encode_webp(page: pymupdf.Page, width: int, quality: int) -> bytes:
    scale = width / page.rect.width
    pix = page.get_pixmap(matrix=pymupdf.Matrix(scale, scale), alpha=False)
    image = Image.frombytes("RGB", (pix.width, pix.height), pix.samples)
    buf = io.BytesIO()
    image.save(buf, "WEBP", quality=quality, method=4)
    return buf.getvalue()


def render_pdf(pdf: Path, force: bool = False) -> tuple[int, int]:
    rel = pdf.relative_to(FILES_DIR).with_suffix("")
    out_dir = PREVIEW_DIR / rel
    out_dir.mkdir(parents=True, exist_ok=True)
    doc = pymupdf.open(pdf)
    page_count = doc.page_count
    total_bytes = 0
    try:
        for index, page in enumerate(doc, start=1):
            target = out_dir / f"{index:02d}.webp"
            if target.exists() and not force:
                total_bytes += target.stat().st_size
            else:
                data = encode_webp(page, PAGE_WIDTH, WEBP_QUALITY)
                target.write_bytes(data)
                total_bytes += len(data)
            if index == 1:
                # Tiny first-page placeholder shown while the full page loads.
                lq_target = out_dir / "01-lq.webp"
                if not lq_target.exists() or force:
                    lq_target.write_bytes(encode_webp(page, LQ_WIDTH, LQ_QUALITY))
                total_bytes += lq_target.stat().st_size
    finally:
        doc.close()
    return page_count, total_bytes


def main() -> int:
    force = "--force" in sys.argv
    pdfs = sorted(FILES_DIR.rglob("*.pdf"))
    started = time.time()
    grand_total = 0
    page_total = 0
    for pdf in pdfs:
        pages, size = render_pdf(pdf, force=force)
        page_total += pages
        grand_total += size
        print(f"{pages:3d}p  {size / 1024:7.1f}KB  {pdf.relative_to(FILES_DIR)}")
    print(
        f"done: {len(pdfs)} PDFs, {page_total} pages, "
        f"{grand_total / 1048576:.1f}MB previews, {time.time() - started:.1f}s"
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())