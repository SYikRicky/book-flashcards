"""Add OCR text to the figures of an existing extraction: `python -m extract.ocr_figures`."""

import argparse
import sys
from pathlib import Path

from extract.ocr import OcrUnavailableError, add_ocr_text, create_ocr


def main(argv: list[str] | None = None) -> int:
    """Run the OCR pass.

    Args:
        argv: Argument list; defaults to `sys.argv[1:]`.

    Returns:
        Process exit code.
    """
    parser = argparse.ArgumentParser(
        prog="extract.ocr_figures", description="Add ocr_text to extracted figures."
    )
    parser.add_argument("extracted_dir", type=Path)
    args = parser.parse_args(argv)
    if not (args.extracted_dir / "manifest.json").is_file():
        parser.error(
            f"{args.extracted_dir} is not an extracted book (no manifest.json)"
        )
    try:
        ocr = create_ocr()
    except OcrUnavailableError as error:
        print(error, file=sys.stderr)
        return 1
    print(
        f"{add_ocr_text(args.extracted_dir, ocr)} figures read -> {args.extracted_dir}"
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
