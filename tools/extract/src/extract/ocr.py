"""Read the label text inside extracted figures and store it on their blocks."""

import json
import sys
from pathlib import Path
from typing import Protocol


class OcrUnavailableError(RuntimeError):
    """Raised when this machine has no supported OCR engine."""


class FigureOcr(Protocol):
    """Reads the text printed inside an image."""

    def read_text(self, image: Path) -> str:
        """Read an image.

        Args:
            image: Path of the PNG to read.

        Returns:
            The recognised labels, one per line; empty when there is no text.
        """
        ...


class AppleVisionOcr:
    """OCR with the Apple Vision framework; local, macOS only."""

    def read_text(self, image: Path) -> str:
        """Read an image with Apple Vision.

        Args:
            image: Path of the PNG to read.

        Returns:
            The recognised labels, one per line; empty when there is no text.
        """
        from ocrmac import ocrmac  # installed on macOS only

        return "\n".join(text for text, _, _ in ocrmac.OCR(str(image)).recognize())


def create_ocr() -> FigureOcr:
    """Create the OCR engine of this machine.

    Returns:
        The Apple Vision engine.

    Raises:
        OcrUnavailableError: If the system is not macOS.
    """
    if sys.platform != "darwin":
        raise OcrUnavailableError(
            f"figure OCR needs Apple Vision, which only exists on macOS (this is {sys.platform})"
        )
    return AppleVisionOcr()


def add_ocr_text(extracted_dir: Path, ocr: FigureOcr) -> int:
    """Add `ocr_text` to the figure blocks of an extraction, changing nothing else.

    Figures that already have the field, or have no image file, are left alone.

    Args:
        extracted_dir: Directory holding `chapter-<n>.json` and `figures/`.
        ocr: Engine that reads the images.

    Returns:
        The number of figures that were read.
    """
    read = 0
    for path in sorted(extracted_dir.glob("chapter-*.json")):
        chapter = json.loads(path.read_text(encoding="utf-8"))
        pending = [
            block
            for block in chapter["blocks"]
            if block["type"] == "figure"
            and "ocr_text" not in block
            and block.get("figure_path")
            and (extracted_dir / block["figure_path"]).is_file()
        ]
        if not pending:
            continue
        for block in pending:
            block["ocr_text"] = ocr.read_text(extracted_dir / block["figure_path"])
        # Replace in one step: the app may read the file, and an extraction is slow to redo.
        partial = path.with_suffix(".json.tmp")
        partial.write_text(
            json.dumps(chapter, ensure_ascii=False, indent=2), encoding="utf-8"
        )
        partial.replace(path)
        read += len(pending)
    return read
