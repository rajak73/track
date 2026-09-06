import sharp, { type OverlayOptions, type Sharp } from "sharp";
import type { TemplateDefinition } from "./templates";

export const REEL_W = 1080;
export const REEL_H = 1920;
export const SQUARE = 1080;

export interface BrandStyle {
  name: string;
  primaryColor: string;
  secondaryColor: string;
  textColor?: string;
  logoBytes?: Buffer | null;
  fontFamily?: string;
  whatsappNumber?: string;
}

export interface FrameSpec {
  text: string;
  subtext?: string;
  cta?: string;
  index: number;
  total: number;
  backgroundBytes?: Buffer | null;
  price?: string;
  aiLabel?: string;
  kind?: "hook" | "body" | "cta";
}

function esc(s: string): string {
  return s.replace(
    /[<>&'"]/g,
    (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", "'": "&apos;", '"': "&quot;" })[c] ?? c,
  );
}

export function wrapText(text: string, maxChars: number, maxLines = 8): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let cur = "";
  for (const w of words) {
    const candidate = cur ? `${cur} ${w}` : w;
    if (candidate.length > maxChars && cur) {
      lines.push(cur);
      cur = w;
    } else cur = candidate;
  }
  if (cur) lines.push(cur);
  if (lines.length > maxLines) {
    const kept = lines.slice(0, maxLines);
    kept[maxLines - 1] = `${kept[maxLines - 1]}…`;
    return kept;
  }
  return lines;
}

function fitFont(text: string, width: number, base: number): { size: number; lines: string[] } {
  let size = base;
  for (let i = 0; i < 6; i++) {
    const charW = size * 0.55;
    const maxChars = Math.max(8, Math.floor(width / charW));
    const lines = wrapText(text, maxChars);
    if (lines.length <= 6 || size <= base * 0.5) return { size, lines };
    size = Math.round(size * 0.85);
  }
  return { size, lines: wrapText(text, 30) };
}

function isHex(c: string): boolean {
  return /^#[0-9a-fA-F]{6}$/.test(c);
}

function textBlock(
  lines: string[],
  x: number,
  y: number,
  size: number,
  color: string,
  weight: number,
  anchor: "middle" | "start",
  font: string,
): string {
  return lines
    .map(
      (l, i) =>
        `<text x="${x}" y="${y + i * size * 1.2}" font-family="${font}" font-size="${size}" font-weight="${weight}" fill="${color}" text-anchor="${anchor}" dominant-baseline="hanging">${esc(l)}</text>`,
    )
    .join("");
}

/** Builds the SVG overlay for a frame according to the template layout. */
export function buildOverlaySvg(
  spec: FrameSpec,
  template: TemplateDefinition,
  brand: BrandStyle,
  w: number,
  h: number,
): string {
  const font =
    brand.fontFamily ?? "Helvetica, Arial, 'Noto Sans', 'Noto Sans Devanagari', sans-serif";
  const primary = isHex(brand.primaryColor) ? brand.primaryColor : "#6d28d9";
  const secondary = isHex(brand.secondaryColor) ? brand.secondaryColor : "#111827";
  const textColor = brand.textColor ?? "#ffffff";
  const base = Math.round(w / 13) * template.defaults.fontScale;
  const pad = Math.round(w * 0.08);
  const parts: string[] = [];
  const bgDefs = `<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${primary}"/><stop offset="1" stop-color="${secondary}"/></linearGradient><linearGradient id="shade" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity="0.75"/></linearGradient></defs>`;
  parts.push(bgDefs);
  if (!spec.backgroundBytes)
    parts.push(
      `<rect width="100%" height="100%" fill="${template.defaults.background === "solid" ? secondary : "url(#g)"}"/>`,
    );
  else parts.push(`<rect width="100%" height="100%" fill="url(#shade)"/>`);

  const layout = template.layout;
  const textW = w - pad * 2;
  if (layout === "BOLD_CENTER" || layout === "QUOTE_CARD" || layout === "CAROUSEL_SLIDE") {
    const { size, lines } = fitFont(
      spec.text,
      textW,
      layout === "CAROUSEL_SLIDE" ? base * 0.9 : base,
    );
    const totalH = lines.length * size * 1.2;
    const y = layout === "CAROUSEL_SLIDE" ? h * 0.22 : h / 2 - totalH / 2;
    if (template.defaults.accentBar)
      parts.push(
        `<rect x="${pad}" y="${y - size * 0.6}" width="${Math.round(w * 0.16)}" height="${Math.round(size * 0.18)}" rx="6" fill="${primary}"/>`,
      );
    parts.push(
      textBlock(
        lines,
        layout === "CAROUSEL_SLIDE" ? pad : w / 2,
        y,
        size,
        textColor,
        800,
        layout === "CAROUSEL_SLIDE" ? "start" : "middle",
        font,
      ),
    );
    if (spec.subtext) {
      const sub = fitFont(spec.subtext, textW, base * 0.5);
      parts.push(
        textBlock(
          sub.lines,
          layout === "CAROUSEL_SLIDE" ? pad : w / 2,
          y + totalH + size * 0.5,
          sub.size,
          textColor,
          400,
          layout === "CAROUSEL_SLIDE" ? "start" : "middle",
          font,
        ),
      );
    }
    if (layout === "CAROUSEL_SLIDE")
      parts.push(
        `<text x="${w - pad}" y="${pad}" font-family="${font}" font-size="${base * 0.5}" font-weight="700" fill="${primary}" text-anchor="end" dominant-baseline="hanging">${spec.index + 1}/${spec.total}</text>`,
      );
  } else if (layout === "LOWER_THIRD") {
    const { size, lines } = fitFont(spec.text, textW, base * 0.85);
    const boxH = lines.length * size * 1.2 + pad;
    const y = h * 0.72 - boxH / 2;
    parts.push(
      `<rect x="${pad / 2}" y="${y - pad / 2}" width="${w - pad}" height="${boxH + pad / 2}" rx="24" fill="#000" fill-opacity="0.55"/>`,
    );
    parts.push(
      `<rect x="${pad / 2}" y="${y - pad / 2}" width="14" height="${boxH + pad / 2}" rx="7" fill="${primary}"/>`,
    );
    parts.push(textBlock(lines, pad, y, size, textColor, 700, "start", font));
  } else if (layout === "SPLIT_BEFORE_AFTER") {
    parts.push(
      `<rect x="0" y="0" width="${w / 2}" height="${h}" fill="#000" fill-opacity="0.35"/>`,
    );
    parts.push(
      `<line x1="${w / 2}" y1="0" x2="${w / 2}" y2="${h}" stroke="${primary}" stroke-width="10"/>`,
    );
    parts.push(
      `<text x="${w / 4}" y="${pad}" font-family="${font}" font-size="${base * 0.6}" font-weight="800" fill="${textColor}" text-anchor="middle" dominant-baseline="hanging">BEFORE</text>`,
    );
    parts.push(
      `<text x="${(w * 3) / 4}" y="${pad}" font-family="${font}" font-size="${base * 0.6}" font-weight="800" fill="${primary}" text-anchor="middle" dominant-baseline="hanging">AFTER</text>`,
    );
    const { size, lines } = fitFont(spec.text, textW, base * 0.8);
    parts.push(textBlock(lines, w / 2, h * 0.7, size, textColor, 800, "middle", font));
  } else if (layout === "PRODUCT_CARD") {
    const cardY = h * 0.62;
    parts.push(
      `<rect x="${pad}" y="${cardY}" width="${w - pad * 2}" height="${h * 0.26}" rx="36" fill="#fff" fill-opacity="0.94"/>`,
    );
    const { size, lines } = fitFont(spec.text, textW - pad, base * 0.7);
    parts.push(textBlock(lines, pad * 1.5, cardY + pad * 0.8, size, secondary, 800, "start", font));
    if (spec.price)
      parts.push(
        `<rect x="${w - pad * 1.5 - 260}" y="${cardY - 50}" width="260" height="100" rx="50" fill="${primary}"/><text x="${w - pad * 1.5 - 130}" y="${cardY - 22}" font-family="${font}" font-size="${base * 0.55}" font-weight="800" fill="#fff" text-anchor="middle" dominant-baseline="hanging">${esc(spec.price)}</text>`,
      );
  } else if (layout === "MEME_TOP_BOTTOM") {
    const [top, bottom] = spec.text.split("|").map((s) => s.trim());
    const t = fitFont(top ?? spec.text, textW, base);
    parts.push(
      textBlock(
        t.lines,
        w / 2,
        pad,
        t.size,
        "#fff",
        900,
        "middle",
        "Impact, 'Arial Black', Helvetica, sans-serif",
      ),
    );
    if (bottom) {
      const b = fitFont(bottom, textW, base);
      parts.push(
        textBlock(
          b.lines,
          w / 2,
          h - pad - b.lines.length * b.size * 1.2,
          b.size,
          "#fff",
          900,
          "middle",
          "Impact, 'Arial Black', Helvetica, sans-serif",
        ),
      );
    }
  }

  if (spec.cta && template.defaults.ctaStyle !== "none") {
    const ctaSize = base * 0.55;
    const ctaW = Math.min(w - pad * 2, spec.cta.length * ctaSize * 0.6 + pad);
    const ctaY = h - pad * 2.2;
    if (template.defaults.ctaStyle === "pill")
      parts.push(
        `<rect x="${w / 2 - ctaW / 2}" y="${ctaY}" width="${ctaW}" height="${ctaSize * 1.9}" rx="${ctaSize}" fill="${primary}"/>`,
      );
    else
      parts.push(
        `<rect x="0" y="${ctaY}" width="${w}" height="${ctaSize * 1.9}" fill="${primary}"/>`,
      );
    parts.push(
      `<text x="${w / 2}" y="${ctaY + ctaSize * 0.45}" font-family="${font}" font-size="${ctaSize}" font-weight="700" fill="#fff" text-anchor="middle" dominant-baseline="hanging">${esc(spec.cta)}</text>`,
    );
  }
  if (template.defaults.showLogo) {
    parts.push(
      `<text x="${pad}" y="${h - pad * 0.9}" font-family="${font}" font-size="${base * 0.4}" font-weight="700" fill="${textColor}" fill-opacity="0.9" dominant-baseline="hanging">${esc(brand.name)}</text>`,
    );
  }
  if (spec.aiLabel) {
    parts.push(
      `<text x="${w - pad}" y="${h - pad * 0.9}" font-family="${font}" font-size="${base * 0.3}" fill="${textColor}" fill-opacity="0.7" text-anchor="end" dominant-baseline="hanging">${esc(spec.aiLabel)}</text>`,
    );
  }
  if (template.defaults.showCaptions && spec.total > 1 && layout !== "CAROUSEL_SLIDE") {
    const segW = (w - pad * 2) / spec.total;
    for (let i = 0; i < spec.total; i++)
      parts.push(
        `<rect x="${pad + i * segW + 4}" y="${pad * 0.6}" width="${segW - 8}" height="8" rx="4" fill="#fff" fill-opacity="${i <= spec.index ? 0.95 : 0.35}"/>`,
      );
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">${parts.join("")}</svg>`;
}

/** Composes a single PNG frame: background (image or gradient) + SVG overlay. */
export async function composeFrame(
  spec: FrameSpec,
  template: TemplateDefinition,
  brand: BrandStyle,
  size: { w: number; h: number } = { w: REEL_W, h: REEL_H },
): Promise<Buffer> {
  const overlay = Buffer.from(buildOverlaySvg(spec, template, brand, size.w, size.h));
  let base: Sharp;
  if (spec.backgroundBytes) {
    base = sharp(spec.backgroundBytes).resize(size.w, size.h, {
      fit: "cover",
      position: "attention",
    });
  } else {
    base = sharp({ create: { width: size.w, height: size.h, channels: 4, background: "#111827" } });
  }
  const composites: OverlayOptions[] = [{ input: overlay, top: 0, left: 0 }];
  if (brand.logoBytes && template.defaults.showLogo) {
    const logo = await sharp(brand.logoBytes)
      .resize(Math.round(size.w * 0.14), Math.round(size.w * 0.14), { fit: "inside" })
      .png()
      .toBuffer();
    composites.push({
      input: logo,
      top: Math.round(size.h * 0.03),
      left: Math.round(size.w * 0.05),
    });
  }
  return base.composite(composites).png({ compressionLevel: 6 }).toBuffer();
}

export async function makeThumbnail(png: Buffer, width = 360): Promise<Buffer> {
  return sharp(png).resize(width).jpeg({ quality: 80 }).toBuffer();
}
