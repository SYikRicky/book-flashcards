import { mkdirSync, readdirSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";
import { makePng } from "./png";

export const E2E_TMP = join(__dirname, ".tmp");

const FILLER = " Harbour masters copy these observations into almanacs so that every stretch of coast keeps its own local tables for sailors to consult.";
/** Pads a sentence with original filler to about `length` characters: card quotas follow text length (D43), so the fixtures need real-sized passages. */
const block = (text: string, page: number, length = 1300) => ({ type: "paragraph", text: `${text}${FILLER.repeat(Math.ceil((length - text.length) / FILLER.length))}`, page, bbox: [0, 0, 1, 1] });

/** Seeds a clean DB location and a tiny extracted book (original text) for the E2E run. */
export default function globalSetup() {
  mkdirSync(E2E_TMP, { recursive: true });
  // The web server already has this run's database open (see playwright.config.ts): only drop old runs' files.
  for (const name of readdirSync(E2E_TMP)) {
    if (name.startsWith("flashcards-") && !name.startsWith(basename(process.env.E2E_DB ?? ""))) rmSync(join(E2E_TMP, name), { force: true });
  }
  rmSync(join(E2E_TMP, "extracted"), { recursive: true, force: true });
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
        block("Tides also run higher in narrow bays, where the funnel shape squeezes the arriving water upward.", 4),
        {
          type: "figure",
          text: "Figure 1: Tide height over one month",
          caption: "Figure 1: Tide height over one month",
          figure_path: "figures/tide chart.png",
          page: 2,
          bbox: [0, 0, 1, 1],
        },
      ],
    },
    {
      number: 2,
      title: "Winds",
      blocks: [
        "Warm air rises, and cooler air flows in beneath it to replace it.",
        "Wind is simply air moving from high pressure toward low pressure.",
        "The Coriolis effect bends moving air to the right in the northern hemisphere.",
        "Sea breezes blow inland by day because land warms faster than water.",
        "At night the pattern reverses and a land breeze blows out to sea.",
        "Trade winds blow steadily toward the equator from the northeast and southeast.",
        "Sailors once planned whole voyages around these reliable winds.",
        "A strong wind shear can tear apart a young storm before it grows.",
        "Jet streams are narrow rivers of fast air high above the weather.",
        "Where warm and cold air masses meet, a front forms and the weather often turns unsettled.",
      ].map((text, i) => block(text, 5 + i)),
    },
  ];
  mkdirSync(join(dir, "figures"));
  writeFileSync(join(dir, "figures", "tide chart.png"), makePng(320, 180));
  symlinkSync("/etc/hosts", join(dir, "figures", "leak.png"));
  for (const chapter of chapters) writeFileSync(join(dir, `chapter-${chapter.number}.json`), JSON.stringify(chapter));
  writeFileSync(
    join(dir, "manifest.json"),
    JSON.stringify({
      title: "The Sea and the Sky",
      page_count: 14,
      chapters: chapters.map((c) => ({ number: c.number, title: c.title, file: `chapter-${c.number}.json` })),
      dropped_blocks: 0,
      extraction_version: "e2e",
    }),
  );
}
