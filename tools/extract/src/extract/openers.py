"""Split a block stream at printed chapter openers (`CHAPTER <n> <Title>`)."""

import re
from dataclasses import dataclass
from typing import Any

Block = dict[str, Any]

# Uppercase on purpose: the printed opener is `CHAPTER 5`, while ordinary headings such as
# "Chapter 1: Intro" are left to the heading-depth strategy.
OPENER = re.compile(r"^\s*CHAPTER\s+(\d+)\b[\s:.\-–—]*(.*)$")
BACK_MATTER = re.compile(r"^\s*(Index|About the Authors?|Colophon)\s*$")
MIN_BODY_BLOCKS = 3
MAX_TITLE_LENGTH = 120


@dataclass
class OpenerSplit:
    """Chapters found at openers and how many blocks were dropped around them."""

    chapters: list[dict[str, Any]]
    dropped_front: int
    dropped_back: int


def _is_opener(block: Block) -> bool:
    return block["type"] == "heading" and OPENER.match(block["text"]) is not None


def _starts_page(blocks: list[Block], index: int) -> bool:
    """True if no body block (anything but a heading) precedes `blocks[index]` on its page."""
    page = blocks[index]["page"]
    return not any(b["page"] == page and b["type"] != "heading" for b in blocks[:index])


def _title(blocks: list[Block], index: int) -> str:
    """The title part of the opener, or the next short heading/text block on the same page."""
    block = blocks[index]
    match = OPENER.match(block["text"])
    title = (match.group(2) if match else "").strip()
    if title or index + 1 >= len(blocks):
        return title
    following = blocks[index + 1]
    short_text = (
        following["type"] == "paragraph" and len(following["text"]) <= MAX_TITLE_LENGTH
    )
    if following["page"] == block["page"] and (
        following["type"] == "heading" or short_text
    ):
        return following["text"].strip()
    return ""


def split_at_openers(blocks: list[Block]) -> OpenerSplit | None:
    """Split blocks at chapter openers, or return None if fewer than two are found.

    A `CHAPTER <n>` heading counts as an opener when it begins its page (no body text before it
    on that page), is the only `CHAPTER` heading on that page (a table of contents lists several
    per page), has at least `MIN_BODY_BLOCKS` body blocks before the next candidate, is on a page
    no earlier than the previous opener, and is the first such opener for that number. The chapter number is the
    printed one. The last chapter ends at an `Index`, `About the Author` or `Colophon` heading.

    Args:
        blocks: Anchored blocks in reading order.

    Returns:
        The chapters (`{"number", "title", "blocks"}`) and the dropped block counts, or None.
    """
    candidates = [i for i, b in enumerate(blocks) if _is_opener(b)]
    if len(candidates) < 2:
        return None
    marker = next(
        (
            i
            for i in range(candidates[-1] + 1, len(blocks))
            if blocks[i]["type"] == "heading" and BACK_MATTER.match(blocks[i]["text"])
        ),
        len(blocks),
    )

    per_page: dict[int, int] = {}
    for index in candidates:
        per_page[blocks[index]["page"]] = per_page.get(blocks[index]["page"], 0) + 1

    accepted: list[int] = []
    seen: set[int] = set()
    last_page = 0
    for position, index in enumerate(candidates):
        end = candidates[position + 1] if position + 1 < len(candidates) else marker
        body = sum(1 for b in blocks[index + 1 : end] if b["type"] != "heading")
        number = int(OPENER.match(blocks[index]["text"]).group(1))  # type: ignore[union-attr]
        page = blocks[index]["page"]
        if (
            body >= MIN_BODY_BLOCKS
            and per_page[page] == 1
            and _starts_page(blocks, index)
            and page >= last_page
            and number not in seen
        ):
            accepted.append(index)
            seen.add(number)
            last_page = page
    if len(accepted) < 2:
        return None

    chapters = []
    for position, start in enumerate(accepted):
        end = accepted[position + 1] if position + 1 < len(accepted) else marker
        number = int(OPENER.match(blocks[start]["text"]).group(1))  # type: ignore[union-attr]
        chapters.append(
            {
                "number": number,
                "title": _title(blocks, start),
                "blocks": blocks[start:end],
            }
        )
    return OpenerSplit(
        chapters, dropped_front=accepted[0], dropped_back=len(blocks) - marker
    )
