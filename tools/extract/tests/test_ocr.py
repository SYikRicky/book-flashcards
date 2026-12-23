"""Tests of the figure OCR pass; the engine is always a fake."""

import json
import sys
from pathlib import Path

import pytest
from extract import ocr_figures
from extract.ocr import OcrUnavailableError, add_ocr_text, create_ocr
from extract.pipeline import extract_pdf

FIXTURE = Path(__file__).parent / "fixtures" / "sample.pdf"


class FakeOcr:
    """Returns the image's file name as its text and records every call."""

    def __init__(self) -> None:
        """Start with no recorded calls."""
        self.calls: list[str] = []

    def read_text(self, image: Path) -> str:
        """Return a deterministic text for `image`."""
        self.calls.append(image.name)
        return f"labels of {image.name} → ü"


@pytest.fixture
def extraction(tmp_path: Path) -> Path:
    """Write a two-chapter extraction with one readable and two unreadable figures."""
    (tmp_path / "figures").mkdir()
    (tmp_path / "figures" / "figure-1.png").write_bytes(b"png")
    figure = {"type": "figure", "text": "", "page": 1, "bbox": [0.1, 1.5, 2, 3e-07]}
    chapters = {
        1: [
            {
                "type": "paragraph",
                "text": "Zoé’s “text”",
                "page": 1,
                "bbox": [0, 0, 1, 1],
            },
            {**figure, "caption": "Figure 1", "figure_path": "figures/figure-1.png"},
            {**figure, "figure_path": "figures/gone.png"},
            figure,
        ],
        2: [
            {
                "type": "paragraph",
                "text": "No figures.",
                "page": 2,
                "bbox": [0, 0, 1, 1],
            }
        ],
    }
    (tmp_path / "manifest.json").write_text("{}")
    for number, blocks in chapters.items():
        (tmp_path / f"chapter-{number}.json").write_text(
            json.dumps(
                {"number": number, "title": "T", "blocks": blocks},
                ensure_ascii=False,
                indent=2,
            ),
            encoding="utf-8",
        )
    return tmp_path


def read_files(directory: Path) -> dict[str, bytes]:
    """Return the bytes of every chapter file."""
    return {p.name: p.read_bytes() for p in directory.glob("chapter-*.json")}


def test_adds_only_ocr_text(extraction: Path) -> None:
    """The pass adds `ocr_text` to figures with an image and changes nothing else."""
    before = read_files(extraction)
    assert add_ocr_text(extraction, FakeOcr()) == 1
    after = read_files(extraction)

    assert after["chapter-2.json"] == before["chapter-2.json"]
    chapter = json.loads(after["chapter-1.json"])
    assert chapter["blocks"][1].pop("ocr_text") == "labels of figure-1.png → ü"
    restored = json.dumps(chapter, ensure_ascii=False, indent=2).encode()
    assert restored == before["chapter-1.json"]


def test_rerun_is_stable(extraction: Path) -> None:
    """A second pass reads no image and leaves the files byte-identical."""
    add_ocr_text(extraction, FakeOcr())
    first = read_files(extraction)
    again = FakeOcr()
    assert add_ocr_text(extraction, again) == 0
    assert again.calls == []
    assert read_files(extraction) == first


def test_unsupported_platform_exits_with_a_clear_message(
    extraction: Path,
    monkeypatch: pytest.MonkeyPatch,
    capsys: pytest.CaptureFixture[str],
) -> None:
    """Off macOS the command fails, says why, and touches no file."""
    monkeypatch.setattr(sys, "platform", "linux")
    before = read_files(extraction)
    with pytest.raises(OcrUnavailableError):
        create_ocr()
    assert ocr_figures.main([str(extraction)]) == 1
    assert "macOS" in capsys.readouterr().err
    assert read_files(extraction) == before


def test_new_extraction_gets_ocr_text(tmp_path: Path) -> None:
    """A fresh extraction with an engine carries the same field."""
    extract_pdf(FIXTURE, tmp_path, ocr=FakeOcr())
    blocks = json.loads((tmp_path / "chapter-1.json").read_text())["blocks"]
    figures = [b for b in blocks if b["type"] == "figure"]
    assert [f["ocr_text"] for f in figures] == ["labels of figure-1.png → ü"]


class BrokenOcr:
    """Fails on every image."""

    def read_text(self, image: Path) -> str:
        """Raise, as an engine does for an image it cannot read."""
        raise RuntimeError(f"cannot read {image.name}")


def test_ocr_failure_keeps_the_extraction_usable(tmp_path: Path) -> None:
    """An OCR error does not cost the slow extraction: the manifest is already written."""
    with pytest.raises(RuntimeError):
        extract_pdf(FIXTURE, tmp_path, ocr=BrokenOcr())
    assert (tmp_path / "manifest.json").is_file()
