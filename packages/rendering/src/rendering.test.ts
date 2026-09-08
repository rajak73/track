import { describe, expect, it } from "vitest";
import sharp from "sharp";
import { composeFrame, wrapText, buildOverlaySvg } from "./compose";
import { templateFor, templatesForFormat } from "./templates";
import { ffmpegAvailable, ffmpegDiagnosis, renderSlideshow } from "./ffmpeg";

const brand = { name: "Aura Skin", primaryColor: "#e11d48", secondaryColor: "#1f2937" };

describe("templates", () => {
  it("resolves templates per format with fallback", () => {
    expect(templateFor("CAROUSEL").key).toBe("carousel-edu");
    expect(templateFor("TEXT_POST").key).toBe("bold-hook");
    expect(templatesForFormat("MEME")[0]?.layout).toBe("MEME_TOP_BOTTOM");
  });
});

describe("compose", () => {
  it("wraps text and renders frames for every layout", async () => {
    expect(wrapText("one two three four five", 9)).toEqual(["one two", "three", "four five"]);
    for (const layout of [
      "bold-hook",
      "lower-third",
      "before-after",
      "product-card",
      "meme-classic",
      "carousel-edu",
      "quote-card",
    ]) {
      const t = templateFor("X", layout);
      const svg = buildOverlaySvg(
        {
          text: "Stop scrolling if you're in Mumbai | bottom",
          cta: "Order on WhatsApp",
          index: 0,
          total: 3,
          price: "₹899",
          aiLabel: "AI-generated",
        },
        t,
        brand,
        540,
        960,
      );
      expect(svg).toContain("<svg");
      const png = await composeFrame(
        { text: "Hello ₹500 वाला ऑफ़र", cta: "Book now", index: 1, total: 3 },
        t,
        brand,
        { w: 270, h: 480 },
      );
      const meta = await sharp(png).metadata();
      expect(meta.width).toBe(270);
    }
  }, 30000);

  it("renders a slideshow mp4 with ffmpeg when available", async () => {
    if (!(await ffmpegAvailable())) return;
    const t = templateFor("SLIDESHOW");
    const frames = [];
    for (let i = 0; i < 2; i++)
      frames.push({
        png: await composeFrame({ text: `Scene ${i}`, index: i, total: 2 }, t, brand, {
          w: 180,
          h: 320,
        }),
        durationSec: 0.5,
      });
    const out = await renderSlideshow({ frames, width: 180, height: 320, fps: 12 });
    expect(out.bytes.subarray(4, 8).toString()).toBe("ftyp");
    expect(out.durationSec).toBe(1);
  }, 60000);
});

/**
 * A render that fails must say which of two very different things went wrong. "Install ffmpeg"
 * sent an operator to fix something already installed, when the real cause was a host too busy to
 * answer a 10-second probe — which is exactly what happened on a loaded machine during the pilot
 * dry run.
 */
describe("ffmpeg diagnosis", () => {
  it("reports the resolved binary when it answers", async () => {
    const d = await ffmpegDiagnosis();
    // This machine has ffmpeg, so the happy path is the one under test here.
    expect(d.ok).toBe(true);
    expect(d.reason).toMatch(/resolved at/);
  });

  it("never tells someone to install what is already there", async () => {
    const d = await ffmpegDiagnosis();
    if (d.ok) return;
    // The only case that may say "install" is a binary that could not be found at all.
    expect(d.reason).toMatch(/did not answer|No ffmpeg binary was found/);
  });

  it("caches a successful probe rather than spawning one per render", async () => {
    const started = Date.now();
    for (let i = 0; i < 5; i++) expect(await ffmpegAvailable()).toBe(true);
    // Five real spawns would take far longer than this on any machine.
    expect(Date.now() - started).toBeLessThan(2000);
  });
});
