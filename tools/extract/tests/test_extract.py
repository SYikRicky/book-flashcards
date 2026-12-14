"""Extraction tests against the public-domain fixture."""

import json
from pathlib import Path

import pytest
from extract.pipeline import extract_pdf

FIXTURE = Path(__file__).parent / "fixtures" / "sample.pdf"


@pytest.fixture(scope="module")
def out(tmp_path_factory: pytest.TempPathFactory) -> Path:
    """Run extraction once and return the output directory."""
    path = tmp_path_factory.mktemp("extracted")
    extract_pdf(FIXTURE, path)
    return path


def test_splits_into_two_chapters(out: Path) -> None:
    """Each top-level heading yields one chapter file listed in the manifest."""
    manifest = json.loads((out / "manifest.json").read_text())
    assert [c["title"] for c in manifest["chapters"]] == [
        "Chapter 1: The Forgetting Curve",
        "Chapter 2: Active Recall",
    ]
    assert manifest["page_count"] == 2
    assert manifest["extraction_version"].startswith("docling ")
    assert (out / "chapter-1.json").exists() and (out / "chapter-2.json").exists()


def test_every_block_has_page_and_bbox(out: Path) -> None:
    """All blocks carry a page anchor and a 4-number bbox."""
    for n, page in ((1, 1), (2, 2)):
        chapter = json.loads((out / f"chapter-{n}.json").read_text())
        assert chapter["blocks"]
        for block in chapter["blocks"]:
            assert block["page"] == page
            assert len(block["bbox"]) == 4


def test_figure_has_png_and_caption(out: Path) -> None:
    """The figure is saved as a PNG and cites its caption."""
    figures = [
        b
        for b in json.loads((out / "chapter-1.json").read_text())["blocks"]
        if b["type"] == "figure"
    ]
    assert len(figures) == 1
    assert "Figure 1" in figures[0]["caption"]
    assert (out / figures[0]["figure_path"]).read_bytes().startswith(b"\x89PNG")
