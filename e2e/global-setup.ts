import { mkdirSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";

export const E2E_TMP = join(__dirname, ".tmp");

const block = (text: string, page: number) => ({ type: "paragraph", text, page, bbox: [0, 0, 1, 1] });

/** Seeds a clean DB location and a tiny extracted book (original text) for the E2E run. */
export default function globalSetup() {
  rmSync(E2E_TMP, { recursive: true, force: true });
  const dir = join(E2E_TMP, "extracted", "sea-and-sky");
  mkdirSync(dir, { recursive: true });
  const chapters = [
    {
      number: 1,
      title: "Tides",
      blocks: [
        block("The moon's gravity pulls the oceans toward it, which raises a bulge of water called a tide.", 1),
        block("Twice a month the sun and moon line up, and the combined pull produces unusually large spring tides.", 2),
        block("Between those times the pulls partly cancel, so the tidal range shrinks to what sailors call neap tides.", 3),
      ],
    },
    { number: 2, title: "Winds", blocks: [block("Warm air rises, and cooler air flows in beneath it to replace it.", 4)] },
  ];
  const PNG_1X1 = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGP4z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg==", "base64");
  mkdirSync(join(dir, "figures"));
  writeFileSync(join(dir, "figures", "tide chart.png"), PNG_1X1);
  symlinkSync("/etc/hosts", join(dir, "figures", "leak.png"));
  for (const chapter of chapters) writeFileSync(join(dir, `chapter-${chapter.number}.json`), JSON.stringify(chapter));
  writeFileSync(
    join(dir, "manifest.json"),
    JSON.stringify({
      title: "The Sea and the Sky",
      page_count: 4,
      chapters: chapters.map((c) => ({ number: c.number, title: c.title, file: `chapter-${c.number}.json` })),
      dropped_blocks: 0,
      extraction_version: "e2e",
    }),
  );
}
