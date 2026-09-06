export type LayoutKind =
  | "BOLD_CENTER"
  | "LOWER_THIRD"
  | "SPLIT_BEFORE_AFTER"
  | "PRODUCT_CARD"
  | "MEME_TOP_BOTTOM"
  | "CAROUSEL_SLIDE"
  | "QUOTE_CARD";

export interface TemplateDefinition {
  key: string;
  name: string;
  format: string; // ContentFormat this template serves
  description: string;
  layout: LayoutKind;
  credits: number;
  defaults: {
    background: "gradient" | "image" | "solid";
    fontScale: number; // multiplier of base font size
    accentBar: boolean;
    showLogo: boolean;
    showCaptions: boolean;
    ctaStyle: "pill" | "bar" | "none";
  };
  supportsVoiceover: boolean;
}

export const TEMPLATES: TemplateDefinition[] = [
  {
    key: "bold-hook",
    name: "Bold Hook",
    format: "TEMPLATE_REEL",
    description: "Big centred text on brand gradient, fast cuts",
    layout: "BOLD_CENTER",
    credits: 6,
    defaults: {
      background: "gradient",
      fontScale: 1,
      accentBar: true,
      showLogo: true,
      showCaptions: true,
      ctaStyle: "pill",
    },
    supportsVoiceover: true,
  },
  {
    key: "lower-third",
    name: "Lower Third",
    format: "VOICEOVER_REEL",
    description: "B-roll with captions in the lower third",
    layout: "LOWER_THIRD",
    credits: 8,
    defaults: {
      background: "image",
      fontScale: 0.8,
      accentBar: false,
      showLogo: true,
      showCaptions: true,
      ctaStyle: "bar",
    },
    supportsVoiceover: true,
  },
  {
    key: "before-after",
    name: "Before / After",
    format: "TEMPLATE_REEL",
    description: "Split-screen transformation reveal",
    layout: "SPLIT_BEFORE_AFTER",
    credits: 6,
    defaults: {
      background: "image",
      fontScale: 0.9,
      accentBar: true,
      showLogo: true,
      showCaptions: true,
      ctaStyle: "pill",
    },
    supportsVoiceover: true,
  },
  {
    key: "product-card",
    name: "Product Card",
    format: "PRODUCT_REEL",
    description: "Product hero with price tag and CTA",
    layout: "PRODUCT_CARD",
    credits: 8,
    defaults: {
      background: "image",
      fontScale: 0.9,
      accentBar: false,
      showLogo: true,
      showCaptions: true,
      ctaStyle: "pill",
    },
    supportsVoiceover: true,
  },
  {
    key: "slideshow-clean",
    name: "Clean Slideshow",
    format: "SLIDESHOW",
    description: "Image slides with text overlays and music",
    layout: "BOLD_CENTER",
    credits: 6,
    defaults: {
      background: "image",
      fontScale: 0.9,
      accentBar: false,
      showLogo: true,
      showCaptions: true,
      ctaStyle: "bar",
    },
    supportsVoiceover: false,
  },
  {
    key: "meme-classic",
    name: "Classic Meme",
    format: "MEME",
    description: "Top/bottom impact text over image",
    layout: "MEME_TOP_BOTTOM",
    credits: 2,
    defaults: {
      background: "image",
      fontScale: 1,
      accentBar: false,
      showLogo: false,
      showCaptions: false,
      ctaStyle: "none",
    },
    supportsVoiceover: false,
  },
  {
    key: "carousel-edu",
    name: "Educational Carousel",
    format: "CAROUSEL",
    description: "Numbered slides with headline + body",
    layout: "CAROUSEL_SLIDE",
    credits: 4,
    defaults: {
      background: "solid",
      fontScale: 0.8,
      accentBar: true,
      showLogo: true,
      showCaptions: true,
      ctaStyle: "bar",
    },
    supportsVoiceover: false,
  },
  {
    key: "quote-card",
    name: "Quote Card",
    format: "IMAGE",
    description: "Single statement image",
    layout: "QUOTE_CARD",
    credits: 2,
    defaults: {
      background: "gradient",
      fontScale: 1,
      accentBar: true,
      showLogo: true,
      showCaptions: false,
      ctaStyle: "pill",
    },
    supportsVoiceover: false,
  },
];

export function templateFor(format: string, key?: string | null): TemplateDefinition {
  if (key) {
    const t = TEMPLATES.find((x) => x.key === key);
    if (t) return t;
  }
  return (
    TEMPLATES.find((t) => t.format === format) ?? TEMPLATES.find((t) => t.key === "bold-hook")!
  );
}

export function templatesForFormat(format: string): TemplateDefinition[] {
  const exact = TEMPLATES.filter((t) => t.format === format);
  return exact.length ? exact : TEMPLATES.filter((t) => t.key === "bold-hook");
}
