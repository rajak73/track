import * as cheerio from "cheerio";

export interface BrandSourceResult {
  sourceType: string;
  ref: string;
  title?: string;
  description?: string;
  text: string;
  images: string[];
  links: Record<string, string>;
  colors: string[];
  products: { name: string; description: string; price: string }[];
  metadata: Record<string, unknown>;
}

export interface BrandSourceAdapter {
  readonly type: string;
  isAvailable(): boolean;
  extract(ref: string, opts?: { signal?: AbortSignal }): Promise<BrandSourceResult>;
}

const PRIVATE_HOST = /^(localhost|127\.|10\.|192\.168\.|169\.254\.|0\.0\.0\.0|::1|\[)/;

/** Fetches a public website and extracts text, meta, social links, colors and product-like blocks. */
export class WebsiteSourceAdapter implements BrandSourceAdapter {
  readonly type = "WEBSITE";
  isAvailable(): boolean {
    return true;
  }
  async extract(ref: string, opts?: { signal?: AbortSignal }): Promise<BrandSourceResult> {
    const url = new URL(ref.startsWith("http") ? ref : `https://${ref}`);
    if (PRIVATE_HOST.test(url.hostname) || !/^https?:$/.test(url.protocol))
      throw new Error("Blocked host");
    const res = await fetch(url, {
      headers: { "user-agent": "GrowthOS-BrandBot/1.0 (+https://growthos.in)" },
      signal: opts?.signal ?? AbortSignal.timeout(12000),
      redirect: "follow",
    });
    if (!res.ok) throw new Error(`Fetch failed ${res.status}`);
    const html = (await res.text()).slice(0, 1_500_000);
    return parseWebsiteHtml(html, url.toString());
  }
}

export function parseWebsiteHtml(html: string, ref: string): BrandSourceResult {
  const $ = cheerio.load(html);
  $("script, style, noscript, svg, iframe").remove();
  const title =
    $("meta[property='og:site_name']").attr("content") ?? $("title").first().text().trim();
  const description =
    $("meta[name='description']").attr("content") ??
    $("meta[property='og:description']").attr("content") ??
    "";
  const text = $("body").text().replace(/\s+/g, " ").trim().slice(0, 12000);
  const images = new Set<string>();
  const og = $("meta[property='og:image']").attr("content");
  if (og) images.add(og);
  $("img[src]")
    .slice(0, 20)
    .each((_, el) => {
      const src = $(el).attr("src");
      if (src && /^https?:/.test(src)) images.add(src);
    });
  const links: Record<string, string> = {};
  $("a[href]").each((_, el) => {
    const href = $(el).attr("href") ?? "";
    if (/instagram\.com/.test(href) && !links.instagram) links.instagram = href;
    if (/youtube\.com|youtu\.be/.test(href) && !links.youtube) links.youtube = href;
    if (/facebook\.com/.test(href) && !links.facebook) links.facebook = href;
    if (/linkedin\.com/.test(href) && !links.linkedin) links.linkedin = href;
    if (/wa\.me|api\.whatsapp\.com/.test(href) && !links.whatsapp) links.whatsapp = href;
  });
  const colors = Array.from(
    new Set((html.match(/#[0-9a-fA-F]{6}\b/g) ?? []).map((c) => c.toLowerCase())),
  )
    .filter((c) => !["#ffffff", "#000000"].includes(c))
    .slice(0, 6);
  const products: BrandSourceResult["products"] = [];
  $("[class*='product'], [itemtype*='Product']")
    .slice(0, 12)
    .each((_, el) => {
      const name = $(el).find("h1,h2,h3,h4,[class*='title'],[class*='name']").first().text().trim();
      const price =
        $(el)
          .text()
          .match(/₹\s?[\d,]+(?:\.\d+)?|Rs\.?\s?[\d,]+/)?.[0] ?? "";
      if (name && name.length < 80) products.push({ name, description: "", price });
    });
  return {
    sourceType: "WEBSITE",
    ref,
    title,
    description,
    text,
    images: Array.from(images).slice(0, 12),
    links,
    colors,
    products,
    metadata: { lang: $("html").attr("lang") ?? null },
  };
}

/** Instagram public profile data requires Graph API (business discovery). Without credentials we return handle-derived context. */
export class InstagramProfileAdapter implements BrandSourceAdapter {
  readonly type = "INSTAGRAM";
  isAvailable(): boolean {
    return true;
  }
  async extract(ref: string): Promise<BrandSourceResult> {
    const handle = ref
      .replace(/^@/, "")
      .replace(/https?:\/\/(www\.)?instagram\.com\//, "")
      .replace(/\/.*$/, "");
    return {
      sourceType: "INSTAGRAM",
      ref: `@${handle}`,
      title: handle,
      description: "",
      text: `Instagram handle @${handle}`,
      images: [],
      links: { instagram: `https://instagram.com/${handle}` },
      colors: [],
      products: [],
      metadata: { handle, provider: process.env.META_APP_ID ? "graph-pending-token" : "mock" },
    };
  }
}

/** Manual text/description input adapter. */
export class ManualTextAdapter implements BrandSourceAdapter {
  readonly type = "MANUAL";
  isAvailable(): boolean {
    return true;
  }
  async extract(ref: string): Promise<BrandSourceResult> {
    return {
      sourceType: "MANUAL",
      ref: "manual",
      text: ref,
      images: [],
      links: {},
      colors: [],
      products: [],
      metadata: {},
    };
  }
}

function futureAdapter(type: string, envKeys: string[]): BrandSourceAdapter {
  return {
    type,
    isAvailable: () => envKeys.every((k) => Boolean(process.env[k])),
    async extract(): Promise<BrandSourceResult> {
      throw new Error(`${type} adapter requires credentials: ${envKeys.join(", ")}`);
    },
  };
}

export const SHOPIFY_ADAPTER = futureAdapter("SHOPIFY", ["SHOPIFY_API_KEY", "SHOPIFY_API_SECRET"]);
export const WOOCOMMERCE_ADAPTER = futureAdapter("WOOCOMMERCE", [
  "WOOCOMMERCE_KEY",
  "WOOCOMMERCE_SECRET",
]);
export const GBP_ADAPTER = futureAdapter("GOOGLE_BUSINESS_PROFILE", ["GOOGLE_BUSINESS_CLIENT_ID"]);
export const WHATSAPP_CATALOG_ADAPTER = futureAdapter("WHATSAPP_CATALOG", [
  "WHATSAPP_ACCESS_TOKEN",
]);
export const PDF_CATALOGUE_ADAPTER: BrandSourceAdapter = {
  type: "PDF",
  isAvailable: () => false,
  async extract() {
    throw new Error(
      "PDF catalogue parsing is scheduled for V1.1 (requires pdf text extraction dependency)",
    );
  },
};

export const BRAND_SOURCE_ADAPTERS: BrandSourceAdapter[] = [
  new WebsiteSourceAdapter(),
  new InstagramProfileAdapter(),
  new ManualTextAdapter(),
  SHOPIFY_ADAPTER,
  WOOCOMMERCE_ADAPTER,
  GBP_ADAPTER,
  WHATSAPP_CATALOG_ADAPTER,
  PDF_CATALOGUE_ADAPTER,
];

export function getBrandSourceAdapter(type: string): BrandSourceAdapter | undefined {
  return BRAND_SOURCE_ADAPTERS.find((a) => a.type === type);
}
