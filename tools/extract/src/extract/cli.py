"""Command-line interface for the extraction pipeline."""

import argparse
import sys
from pathlib import Path

from extract.ocr import OcrUnavailableError, create_ocr
from extract.pipeline import extract_pdf


def main(argv: list[str] | None = None) -> int:
    """Run the extractor.

    Args:
        argv: Argument list; defaults to `sys.argv[1:]`.

    Returns:
        Process exit code.
    """
    parser = argparse.ArgumentParser(
        prog="extract", description="PDF to per-chapter JSON."
    )
    parser.add_argument("pdf", type=Path)
    parser.add_argument("--out", type=Path, required=True, help="Output directory.")
    args = parser.parse_args(argv)
    try:
        ocr = create_ocr()
    except OcrUnavailableError as error:
        print(f"figures get no ocr_text: {error}", file=sys.stderr)
        ocr = None
    manifest = extract_pdf(args.pdf, args.out, ocr)
    print(
        f"{len(manifest['chapters'])} chapters, {manifest['dropped_blocks']} dropped blocks -> {args.out}"
    )
    return 0
