"""Convert a PDF with Docling and write per-chapter JSON, figures and a manifest."""

import json
from importlib.metadata import version
from pathlib import Path
from typing import Any

from docling.datamodel.base_models import InputFormat
from docling.datamodel.pipeline_options import PdfPipelineOptions
from docling.document_converter import DocumentConverter, PdfFormatOption
from docling_core.types.doc import DocItemLabel, DoclingDocument

from extract.ocr import FigureOcr, add_ocr_text
from extract.openers import split_at_openers

BLOCK_TYPES = {
    DocItemLabel.SECTION_HEADER: "heading",
    DocItemLabel.TITLE: "heading",
    DocItemLabel.TEXT: "paragraph",
    DocItemLabel.PARAGRAPH: "paragraph",
    DocItemLabel.LIST_ITEM: "paragraph",
    DocItemLabel.PICTURE: "figure",
    DocItemLabel.TABLE: "table",
}


def create_converter() -> DocumentConverter:
    """Build a Docling converter with layout and figure extraction enabled.

    Returns:
        Converter that renders picture images. OCR is off: only born-digital PDFs are
        supported, which avoids extra model downloads.
    """
    options = PdfPipelineOptions(
        do_ocr=False, generate_picture_images=True, images_scale=2.0
    )
    return DocumentConverter(
        format_options={InputFormat.PDF: PdfFormatOption(pipeline_options=options)}
    )


def list_blocks(
    doc: DoclingDocument, out_dir: Path
) -> tuple[list[dict[str, Any]], int]:
    """Convert Docling items into anchored blocks in reading order.

    Args:
        doc: Converted Docling document.
        out_dir: Output directory; figure PNGs are written to `out_dir/figures/`.

    Returns:
        The blocks and the number of blocks dropped for lacking a page anchor.
    """
    blocks: list[dict[str, Any]] = []
    dropped = 0
    for item, _ in doc.iterate_items():
        block_type = BLOCK_TYPES.get(item.label)
        if block_type is None:
            continue
        if not item.prov:
            dropped += 1
            continue
        prov = item.prov[0]
        block: dict[str, Any] = {
            "type": block_type,
            "text": getattr(item, "text", "") or "",
            "page": prov.page_no,
            "bbox": list(prov.bbox.as_tuple()),
        }
        if block_type == "heading":
            block["level"] = getattr(item, "level", 1)
        if block_type == "figure":
            block["caption"] = item.caption_text(doc)
            block["text"] = block["caption"]
            image = item.get_image(doc)
            if image is not None:
                name = f"figure-{len([b for b in blocks if b['type'] == 'figure']) + 1}.png"
                (out_dir / "figures").mkdir(parents=True, exist_ok=True)
                image.save(out_dir / "figures" / name)
                block["figure_path"] = f"figures/{name}"
        blocks.append(block)
    return blocks, dropped


def split_by_heading_depth(blocks: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """Split blocks into chapters at each top-level heading (the fallback strategy).

    Docling has no reliable TOC for most PDFs, so this uses the document's first
    heading level. Blocks before the first heading form no chapter.

    Args:
        blocks: Anchored blocks in reading order.

    Returns:
        Chapters as `{"number", "title", "blocks"}`.
    """
    chapters: list[dict[str, Any]] = []
    top_level = min((b["level"] for b in blocks if b["type"] == "heading"), default=1)
    for block in blocks:
        if block["type"] == "heading" and block["level"] == top_level:
            chapters.append(
                {"number": len(chapters) + 1, "title": block["text"], "blocks": []}
            )
        if chapters:
            chapters[-1]["blocks"].append(block)
    return chapters


def split_chapters(
    blocks: list[dict[str, Any]],
) -> tuple[list[dict[str, Any]], dict[str, Any]]:
    """Split blocks into chapters at printed chapter openers, else by heading depth.

    Args:
        blocks: Anchored blocks in reading order.

    Returns:
        The chapters, and manifest fields: `split_strategy` plus, for the openers
        strategy, `dropped_front_matter_blocks` and `dropped_back_matter_blocks`.
    """
    split = split_at_openers(blocks)
    if split is None:
        return split_by_heading_depth(blocks), {"split_strategy": "heading_depth"}
    return split.chapters, {
        "split_strategy": "openers",
        "dropped_front_matter_blocks": split.dropped_front,
        "dropped_back_matter_blocks": split.dropped_back,
    }


def extract_pdf(
    pdf: Path, out_dir: Path, ocr: FigureOcr | None = None
) -> dict[str, Any]:
    """Extract a PDF into `out_dir`.

    Args:
        pdf: Source PDF path.
        out_dir: Directory for `manifest.json`, `chapter-<n>.json` and `figures/`.
        ocr: Engine that reads the figures' labels; without one, no `ocr_text` is written.

    Returns:
        The manifest that was written.
    """
    out_dir.mkdir(parents=True, exist_ok=True)
    doc = create_converter().convert(pdf).document
    blocks, dropped = list_blocks(doc, out_dir)
    chapters, split_info = split_chapters(blocks)
    for chapter in chapters:
        (out_dir / f"chapter-{chapter['number']}.json").write_text(
            json.dumps(chapter, ensure_ascii=False, indent=2), encoding="utf-8"
        )
    manifest = {
        "title": doc.name or pdf.stem,
        "page_count": len(doc.pages),
        "chapters": [
            {
                "number": c["number"],
                "title": c["title"],
                "file": f"chapter-{c['number']}.json",
            }
            for c in chapters
        ],
        "dropped_blocks": dropped,
        **split_info,
        "extraction_version": f"docling {version('docling')}",
    }
    (out_dir / "manifest.json").write_text(
        json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8"
    )
    # Last, so that an OCR error cannot cost the slow conversion.
    if ocr is not None:
        add_ocr_text(out_dir, ocr)
    return manifest
