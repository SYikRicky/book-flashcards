"""Generate the public-domain 2-page fixture PDF (original text, CC0)."""

from pathlib import Path

from reportlab.lib.pagesizes import A4
from reportlab.pdfgen import canvas

OUT = Path(__file__).parent / "sample.pdf"
W, H = A4

PARA = [
    "Spaced repetition schedules reviews just before a memory is forgotten.",
    "Each successful recall lengthens the interval before the next review,",
    "so effort is spent where it is needed most. This fixture text is original",
    "and released under CC0 for use in automated tests.",
]


def draw_paragraph(c: canvas.Canvas, y: float) -> None:
    """Draw the sample paragraph starting at height y."""
    c.setFont("Helvetica", 11)
    for line in PARA:
        c.drawString(72, y, line)
        y -= 16


def main() -> None:
    """Write sample.pdf with two chapters and one figure."""
    c = canvas.Canvas(str(OUT), pagesize=A4)
    c.setTitle("Sample Book")
    c.setFont("Helvetica-Bold", 22)
    c.drawString(72, H - 90, "Chapter 1: The Forgetting Curve")
    draw_paragraph(c, H - 130)
    # Figure: a decaying-curve plot drawn with vector/raster-like shapes.
    c.setStrokeColorRGB(0.1, 0.2, 0.7)
    c.setFillColorRGB(0.85, 0.9, 1)
    c.rect(120, H - 480, 340, 250, fill=1)
    c.setLineWidth(2.5)
    path = c.beginPath()
    path.moveTo(135, H - 245)
    for i in range(1, 31):
        x = 135 + i * 10
        path.lineTo(x, H - 245 - 190 * (1 - 0.88**i))
    c.drawPath(path, stroke=1, fill=0)
    c.setFillColorRGB(0, 0, 0)
    c.setFont("Helvetica-Oblique", 10)
    c.drawString(
        120, H - 500, "Figure 1: Retention falls quickly, then levels off over time."
    )
    c.showPage()
    c.setFont("Helvetica-Bold", 22)
    c.drawString(72, H - 90, "Chapter 2: Active Recall")
    draw_paragraph(c, H - 130)
    c.showPage()
    c.save()


if __name__ == "__main__":
    main()
