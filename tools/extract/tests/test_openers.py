"""Opener-based chapter splitting, on hand-built blocks (no book text, D3)."""

from typing import Any

from extract.openers import split_at_openers
from extract.pipeline import split_chapters


def heading(text: str, page: int) -> dict[str, Any]:
    """A heading block."""
    return {
        "type": "heading",
        "text": text,
        "page": page,
        "bbox": [0, 0, 1, 1],
        "level": 1,
    }


def para(text: str, page: int) -> dict[str, Any]:
    """A paragraph block."""
    return {"type": "paragraph", "text": text, "page": page, "bbox": [0, 0, 1, 1]}


def body(page: int, count: int = 4) -> list[dict[str, Any]]:
    """A few body paragraphs on one page."""
    return [para(f"body {page}.{i}", page) for i in range(count)]


def book() -> list[dict[str, Any]]:
    """Front matter, two chapters (one per opener shape) and back matter."""
    return [
        heading("Cover", 1),
        heading("Preface", 3),
        *body(3),
        heading("CHAPTER 1", 5),
        heading("Alpha Things", 5),
        *body(5),
        *body(6),
        heading("CHAPTER 2 Beta Things", 8),
        *body(8),
        heading("Index", 20),
        para("a, 1", 20),
    ]


def test_splits_both_opener_shapes_and_numbers_as_printed() -> None:
    """`CHAPTER n` + title block, and `CHAPTER n Title` in one heading."""
    result = split_at_openers(book())
    assert result is not None
    assert [(c["number"], c["title"]) for c in result.chapters] == [
        (1, "Alpha Things"),
        (2, "Beta Things"),
    ]
    assert result.chapters[0]["blocks"][0]["text"] == "CHAPTER 1"
    assert result.chapters[0]["blocks"][0]["page"] == 5


def test_drops_and_counts_front_and_back_matter() -> None:
    """Blocks before the first opener and from the back-matter marker on are dropped."""
    result = split_at_openers(book())
    assert result is not None
    assert result.dropped_front == 6
    assert result.dropped_back == 2
    assert all(b["page"] < 20 for c in result.chapters for b in c["blocks"])


def test_without_a_marker_the_last_chapter_runs_to_the_end() -> None:
    """No Index/About/Colophon heading: nothing is dropped at the back."""
    blocks = book()[:-2]
    result = split_at_openers(blocks)
    assert result is not None
    assert result.dropped_back == 0
    assert result.chapters[-1]["blocks"][-1] == blocks[-1]


def test_toc_run_of_chapter_entries_is_ignored() -> None:
    """A TOC listing `CHAPTER n` entries back to back is not a set of chapters."""
    toc = [
        heading("Table of Contents", 2),
        heading("CHAPTER 1 Alpha Things", 2),
        heading("CHAPTER 2 Beta Things", 2),
        *body(2, 1),
    ]
    result = split_at_openers(toc + book())
    assert result is not None
    assert [(c["number"], c["title"]) for c in result.chapters] == [
        (1, "Alpha Things"),
        (2, "Beta Things"),
    ]
    assert result.chapters[0]["blocks"][0]["page"] == 5


def test_toc_entries_with_a_page_of_text_between_them_still_lose_to_the_real_opener() -> (
    None
):
    """An entry that is not at the top of its page (text before it) is not an opener."""
    toc = [
        *body(2, 5),
        heading("CHAPTER 1 Alpha Things", 2),
        *body(2, 5),
        heading("CHAPTER 2 Beta Things", 2),
        *body(2, 5),
    ]
    result = split_at_openers(toc + book())
    assert result is not None
    assert [c["blocks"][0]["page"] for c in result.chapters] == [5, 8]


def test_repeated_running_header_and_pages_going_backwards_are_ignored() -> None:
    """`CHAPTER 2` again inside chapter 2 (a running header) does not start a new chapter."""
    blocks = book()
    blocks.insert(-2, heading("CHAPTER 2 Beta Things", 9))
    blocks.insert(-2, para("late", 9))
    result = split_at_openers(blocks)
    assert result is not None
    assert [c["number"] for c in result.chapters] == [1, 2]


def test_non_contiguous_numbers_keep_the_printed_number() -> None:
    """Chapters 3 and 7 stay 3 and 7."""
    blocks = [
        heading("CHAPTER 3 Gamma", 1),
        *body(1),
        heading("CHAPTER 7 Eta", 4),
        *body(4),
    ]
    result = split_at_openers(blocks)
    assert result is not None
    assert [c["number"] for c in result.chapters] == [3, 7]


def test_fewer_than_two_openers_returns_none() -> None:
    """One opener is not enough evidence."""
    assert split_at_openers([heading("CHAPTER 1 Alone", 1), *body(1)]) is None
    assert split_at_openers([heading("Intro", 1), *body(1)]) is None


def test_opener_match_is_uppercase_so_ordinary_headings_do_not_count() -> None:
    """`Chapter 1: ...` style headings stay with the heading-depth strategy."""
    blocks = [
        heading("Chapter 1: A", 1),
        *body(1),
        heading("Chapter 2: B", 2),
        *body(2),
    ]
    assert split_at_openers(blocks) is None


def test_split_chapters_uses_openers_then_falls_back() -> None:
    """The pipeline picks the strategy and records it."""
    chapters, info = split_chapters(book())
    assert info["split_strategy"] == "openers"
    assert [c["number"] for c in chapters] == [1, 2]
    assert (
        info["dropped_front_matter_blocks"] == 6
        and info["dropped_back_matter_blocks"] == 2
    )

    flat = [heading("A", 1), para("x", 1), heading("B", 2), para("y", 2)]
    chapters, info = split_chapters(flat)
    assert info["split_strategy"] == "heading_depth"
    assert [c["title"] for c in chapters] == ["A", "B"]
