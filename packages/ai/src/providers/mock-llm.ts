import type { LLMProvider, LLMRequest, LLMResponse, ModelTier } from "../types";
import { estimateTokens, tokenCostUsd } from "../pricing";
import { seededPick, seededFloat, hashString } from "../util";
import type { Scene } from "../tasks/contracts";

/**
 * Deterministic mock LLM. Produces realistic, brand-aware structured output for each
 * task so the full product loop works without API keys. Outputs are seeded by input
 * so tests are stable.
 */
export class MockLLMProvider implements LLMProvider {
  readonly name = "mock";

  isAvailable(): boolean {
    return true;
  }

  modelForTier(tier: ModelTier): string {
    return `mock-llm-${tier}`;
  }

  async complete(req: LLMRequest): Promise<LLMResponse> {
    const started = Date.now();
    const out = generateMock(req.task, req.input as Record<string, unknown>);
    const text = req.json
      ? JSON.stringify(out)
      : typeof out === "string"
        ? out
        : JSON.stringify(out);
    const inputTokens = estimateTokens(req.system + req.prompt);
    const outputTokens = estimateTokens(text);
    return {
      text,
      provider: this.name,
      model: this.modelForTier(req.tier),
      inputTokens,
      outputTokens,
      latencyMs: Date.now() - started + 12,
      costUsd: tokenCostUsd("mock-llm", inputTokens, outputTokens),
    };
  }
}

type Rec = Record<string, unknown>;
const str = (v: unknown, d = ""): string => (typeof v === "string" ? v : d);
const arr = (v: unknown): string[] =>
  Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
const rec = (v: unknown): Rec => (v && typeof v === "object" ? (v as Rec) : {});

const INDUSTRY_PROFILES: Record<
  string,
  {
    sub: string;
    products: { name: string; description: string; price: string }[];
    audiences: string[];
    usps: string[];
    pains: string[];
    voice: string;
    tone: string[];
    vocab: string[];
    ctas: string[];
    price: string;
    visual: string;
    objectives: string[];
  }
> = {
  beauty: {
    sub: "Ayurvedic skincare",
    products: [
      {
        name: "Kumkumadi Glow Serum",
        description: "Saffron-infused night serum for radiance",
        price: "₹899",
      },
      {
        name: "Neem Purify Face Wash",
        description: "Gentle daily cleanser for oily skin",
        price: "₹349",
      },
      { name: "Rose Hydra Mist", description: "Instant refresh toner mist", price: "₹449" },
    ],
    audiences: [
      "Women 22-35 in metro cities",
      "College students with acne concerns",
      "Working professionals seeking clean beauty",
    ],
    usps: [
      "100% natural, dermatologist tested",
      "Made in India with Ayurvedic actives",
      "No parabens or sulphates",
    ],
    pains: [
      "Pigmentation and dull skin",
      "Acne from pollution and stress",
      "Confusing ingredient lists",
    ],
    voice: "Warm, knowledgeable, big-sister energy",
    tone: ["friendly", "confident", "educational"],
    vocab: ["glow", "clean beauty", "ritual", "nourish"],
    ctas: ["Shop the glow", "DM us for a skin consult", "Order on WhatsApp"],
    price: "₹300 – ₹1,500",
    visual: "Soft pastels, natural light, close-up textures",
    objectives: ["SALES", "ENGAGEMENT"],
  },
  salon: {
    sub: "Unisex salon",
    products: [
      { name: "Keratin Smoothening", description: "Frizz-free hair for 4 months", price: "₹3,999" },
      {
        name: "Bridal Makeup Package",
        description: "HD makeup + hair + draping",
        price: "₹15,000",
      },
      {
        name: "Men's Grooming Combo",
        description: "Haircut, beard styling, cleanup",
        price: "₹799",
      },
    ],
    audiences: [
      "Women 20-40 within 5 km",
      "Brides-to-be and their families",
      "Young professionals",
    ],
    usps: [
      "L'Oréal certified stylists",
      "Hygienic single-use kits",
      "Walk-in and WhatsApp booking",
    ],
    pains: ["Bad haircuts and frizz", "Overpriced bridal packages", "Long waiting times"],
    voice: "Stylish, upbeat, local and approachable",
    tone: ["upbeat", "trendy", "personal"],
    vocab: ["transformation", "glow-up", "makeover"],
    ctas: ["Book on WhatsApp", "Walk in today", "Reserve your slot"],
    price: "₹300 – ₹20,000",
    visual: "Before/after splits, bright salon interiors, bold typography",
    objectives: ["LEADS", "FOOTFALL"],
  },
  restaurant: {
    sub: "Casual dining",
    products: [
      {
        name: "Hyderabadi Dum Biryani",
        description: "Signature slow-cooked biryani",
        price: "₹349",
      },
      {
        name: "Weekend Brunch Buffet",
        description: "Unlimited brunch with live counters",
        price: "₹699",
      },
      { name: "Chai & Samosa Combo", description: "Evening special", price: "₹99" },
    ],
    audiences: ["Families in the neighbourhood", "Office groups nearby", "Food explorers 18-30"],
    usps: ["Fresh ingredients daily", "Family recipes since 1998", "Live kitchen"],
    pains: ["Inconsistent delivery quality", "Crowded weekend waits", "Boring menus"],
    voice: "Warm, indulgent, a little cheeky",
    tone: ["playful", "warm", "mouth-watering"],
    vocab: ["dum", "ghar ka swaad", "cravings"],
    ctas: ["Order on WhatsApp", "Reserve a table", "Visit us this weekend"],
    price: "₹99 – ₹800",
    visual: "Rich food close-ups, steam, warm tones",
    objectives: ["FOOTFALL", "SALES"],
  },
  d2c: {
    sub: "Consumer electronics accessories",
    products: [
      {
        name: "BoltCharge 65W GaN",
        description: "Compact fast charger for laptop + phone",
        price: "₹2,499",
      },
      {
        name: "TangleFree Braided Cable",
        description: "Lifetime warranty USB-C cable",
        price: "₹499",
      },
      { name: "DeskPod Stand", description: "Aluminium laptop stand", price: "₹1,299" },
    ],
    audiences: ["Working professionals 25-40", "Students and gamers", "Remote workers"],
    usps: ["Lifetime warranty", "Ships in 24 hours", "Designed in Bengaluru"],
    pains: ["Chargers that die in months", "Tangled cables", "Slow charging"],
    voice: "Crisp, witty, tech-savvy",
    tone: ["witty", "confident", "minimal"],
    vocab: ["no-nonsense", "built to last", "power up"],
    ctas: ["Shop now", "Grab the launch offer", "Link in bio"],
    price: "₹499 – ₹3,000",
    visual: "Clean product shots, dark backgrounds, motion graphics",
    objectives: ["SALES", "AWARENESS"],
  },
  fitness: {
    sub: "Boutique fitness studio",
    products: [
      {
        name: "12-Week Transformation",
        description: "Personal training + diet plan",
        price: "₹18,000",
      },
      { name: "Morning Yoga Batch", description: "6 AM group yoga", price: "₹2,500/month" },
      { name: "Free Trial Session", description: "One session on us", price: "Free" },
    ],
    audiences: [
      "Professionals 25-45 wanting weight loss",
      "Women seeking strength training",
      "Wedding-prep clients",
    ],
    usps: ["Certified coaches", "Small batches", "Visible results in 30 days"],
    pains: ["No time", "Plateaus", "Gym intimidation"],
    voice: "Motivating, honest, no fluff",
    tone: ["motivational", "direct", "supportive"],
    vocab: ["transformation", "consistency", "gains"],
    ctas: ["Book a free trial", "DM 'FIT' to start", "Join this month"],
    price: "₹2,000 – ₹20,000",
    visual: "Before/after, high-energy clips, bold captions",
    objectives: ["LEADS", "FOOTFALL"],
  },
  saas: {
    sub: "B2B productivity software",
    products: [
      { name: "Starter Plan", description: "For teams up to 10", price: "₹999/month" },
      { name: "Growth Plan", description: "Automation + integrations", price: "₹4,999/month" },
    ],
    audiences: [
      "Founders and ops leads at Indian startups",
      "Agency owners",
      "SMB teams going digital",
    ],
    usps: ["Set up in 10 minutes", "WhatsApp-native workflows", "GST-ready invoicing"],
    pains: ["Manual spreadsheets", "Tool sprawl", "Expensive US tools"],
    voice: "Smart, clear, founder-to-founder",
    tone: ["clear", "confident", "helpful"],
    vocab: ["automate", "ship faster", "ops"],
    ctas: ["Start free trial", "Book a demo", "Try it free"],
    price: "₹999 – ₹10,000/month",
    visual: "Screen recordings, clean UI shots, bold stats",
    objectives: ["LEADS", "AWARENESS"],
  },
};

function profileFor(industry: string) {
  return INDUSTRY_PROFILES[industry] ?? INDUSTRY_PROFILES.d2c!;
}

function brandName(input: Rec): string {
  const brain = rec(input.brain);
  return str(brain.brandName) || str(input.name) || "your brand";
}

const HOOK_TEMPLATES = [
  "POV: you finally found {product} that actually works",
  "Stop scrolling if you're in {city} 👀",
  "Nobody tells you this about {topic}…",
  "3 mistakes {audience} make with {topic}",
  "We tried the {trend} trend — here's what happened",
  "{price} vs ₹5,000 — can you tell the difference?",
  "Before you spend on {topic}, watch this",
  "This is your sign to try {product} today",
];

const CTA_LOCAL: Record<string, string[]> = {
  en: ["Order on WhatsApp", "Book your slot today", "Link in bio", "DM us to know more"],
  hinglish: [
    "WhatsApp pe order karo",
    "Aaj hi slot book karo",
    "Link bio mein hai",
    "DM karo details ke liye",
  ],
  hi: [
    "व्हाट्सएप पर ऑर्डर करें",
    "आज ही स्लॉट बुक करें",
    "लिंक बायो में है",
    "जानकारी के लिए DM करें",
  ],
};

const HINGLISH_MAP: [RegExp, string][] = [
  [/\bstop scrolling\b/gi, "ruk jao, scroll mat karo"],
  [/\bnobody tells you\b/gi, "koi nahi batata"],
  [/\bthis is your sign\b/gi, "yeh hai tumhara sign"],
  [/\bwatch this\b/gi, "yeh dekho"],
  [/\bhere's what happened\b/gi, "dekho kya hua"],
  [/\bwe tried\b/gi, "humne try kiya"],
  [/\bactually works\b/gi, "sach mein kaam karta hai"],
  [/\bfinally found\b/gi, "finally mil gaya"],
  [/\bbefore you spend\b/gi, "paise kharch karne se pehle"],
  [/\bmistakes\b/gi, "galtiyan"],
  [/\bmake with\b/gi, "karte hain"],
  [/\btoday\b/gi, "aaj"],
  [/\bfree\b/gi, "free"],
  [/\bbook now\b/gi, "abhi book karo"],
  [/\border now\b/gi, "abhi order karo"],
  [/\bcan you tell the difference\b/gi, "farak pata chalega?"],
  [/\byou're in\b/gi, "tum ho"],
  [/\bif\b/gi, "agar"],
  [/\bwith\b/gi, "ke saath"],
  [/\bfor\b/gi, "ke liye"],
  [/\band\b/gi, "aur"],
  [/\byour\b/gi, "apna"],
  [/\bwhy\b/gi, "kyun"],
  [/\bhow\b/gi, "kaise"],
  [/\bbest\b/gi, "sabse best"],
  [/\bsecret\b/gi, "raaz"],
];

const HINDI_MAP: [RegExp, string][] = [
  [/\bstop scrolling\b/gi, "रुकिए, स्क्रॉल मत कीजिए"],
  [/\bnobody tells you\b/gi, "कोई नहीं बताता"],
  [/\bthis is your sign\b/gi, "यही सही मौका है"],
  [/\bwatch this\b/gi, "यह देखिए"],
  [/\bhere's what happened\b/gi, "देखिए क्या हुआ"],
  [/\bwe tried\b/gi, "हमने आज़माया"],
  [/\bactually works\b/gi, "सच में काम करता है"],
  [/\bfinally found\b/gi, "आख़िरकार मिल गया"],
  [/\bbefore you spend\b/gi, "पैसे खर्च करने से पहले"],
  [/\bmistakes\b/gi, "गलतियाँ"],
  [/\btoday\b/gi, "आज"],
  [/\bfree\b/gi, "मुफ़्त"],
  [/\bbook now\b/gi, "अभी बुक करें"],
  [/\border now\b/gi, "अभी ऑर्डर करें"],
  [/\bcan you tell the difference\b/gi, "क्या आप फ़र्क बता सकते हैं?"],
  [/\bwith\b/gi, "के साथ"],
  [/\bfor\b/gi, "के लिए"],
  [/\band\b/gi, "और"],
  [/\byour\b/gi, "अपना"],
  [/\bwhy\b/gi, "क्यों"],
  [/\bhow\b/gi, "कैसे"],
  [/\bbest\b/gi, "सबसे अच्छा"],
  [/\bsecret\b/gi, "राज़"],
  [/\bpov\b/gi, "सोचिए"],
];

function localizeText(text: string, lang: string): string {
  const map = lang === "hi" ? HINDI_MAP : lang === "hinglish" ? HINGLISH_MAP : null;
  if (!map) return text;
  let out = text.replace(/\$(\d+)/g, (_, n) => `₹${Number(n) * 80}`);
  for (const [re, rep] of map) out = out.replace(re, rep);
  return out;
}

function fill(template: string, vars: Record<string, string>): string {
  return template.replace(/\{(\w+)\}/g, (_, k: string) => vars[k] ?? k);
}

function makeScenes(
  seed: string,
  hook: string,
  brand: string,
  product: string,
  cta: string,
  count: number,
  lang: string,
): Scene[] {
  const middles = [
    `Here's the problem most people face with ${product.toLowerCase()}`,
    `What makes ${brand} different: quality you can actually feel`,
    `Real customers, real results — no filters`,
    `Step 1: try it. Step 2: notice the difference in 7 days`,
    `Made for Indian skin, weather and budgets`,
    `Limited slots this week — don't wait`,
  ];
  const scenes: Scene[] = [
    {
      index: 0,
      durationSec: 3,
      onScreenText: hook,
      voiceover: hook,
      visual: "Fast cut, face-to-camera or product hero shot",
    },
  ];
  for (let i = 1; i < count - 1; i++) {
    const text = localizeText(seededPick(seed, middles, i), lang);
    scenes.push({
      index: i,
      durationSec: 4,
      onScreenText: text,
      voiceover: text,
      visual: i % 2 ? "B-roll of product/service in use" : "Text overlay on brand background",
    });
  }
  scenes.push({
    index: count - 1,
    durationSec: 3,
    onScreenText: cta,
    voiceover: cta,
    visual: "CTA end card with logo and WhatsApp number",
  });
  return scenes;
}

function hashtagsFor(industry: string, city: string, lang: string): string[] {
  const base: Record<string, string[]> = {
    beauty: ["#skincare", "#glowup", "#cleanbeauty", "#indianskincare"],
    salon: ["#salon", "#hairtransformation", "#bridalmakeup", "#haircare"],
    restaurant: ["#foodie", "#biryani", "#weekendbrunch", "#indianfood"],
    d2c: ["#madeinindia", "#tech", "#gadgets", "#d2c"],
    fitness: ["#fitness", "#transformation", "#gym", "#fitindia"],
    saas: ["#startup", "#productivity", "#saas", "#founders"],
  };
  const tags = [...(base[industry] ?? ["#trending", "#reels"])];
  if (city) tags.push(`#${city.replace(/\s+/g, "").toLowerCase()}`);
  if (lang === "hinglish" || lang === "hi") tags.push("#desi", "#india");
  tags.push("#reels", "#trending");
  return tags.slice(0, 8);
}

export function generateMock(task: string, input: Rec): unknown {
  const seed = `${task}:${JSON.stringify(input).slice(0, 400)}`;
  switch (task) {
    case "brand_extract": {
      const industry = str(input.industry, "d2c");
      const p = profileFor(industry);
      const name = str(input.name, "The Brand");
      const desc =
        str(input.description) ||
        str(input.pageText).slice(0, 300) ||
        `${name} is a ${p.sub.toLowerCase()} brand serving Indian customers with ${p.usps[0]?.toLowerCase()}.`;
      return {
        brandDescription: desc,
        industry,
        subIndustry: p.sub,
        products: p.products,
        targetAudiences: p.audiences,
        personas: p.audiences
          .slice(0, 2)
          .map((a, i) => ({ name: i === 0 ? "Priya, 28" : "Rahul, 33", description: a })),
        usps: p.usps,
        painPoints: p.pains,
        brandVoice: p.voice,
        brandTone: p.tone,
        vocabulary: p.vocab,
        ctas: p.ctas,
        priceRange: p.price,
        visualStyle: p.visual,
        contentObjectives: p.objectives,
        competitors: [],
        brandSafetyRules: [
          "No medical claims",
          "No competitor bashing",
          "Disclose AI-generated visuals",
        ],
      };
    }
    case "trend_classify": {
      const title =
        `${str(input.title)} ${str(input.description)} ${arr(input.hashtags).join(" ")}`.toLowerCase();
      const cat = /skin|glow|makeup|hair|beauty/.test(title)
        ? "beauty"
        : /food|biryani|recipe|cafe|chai/.test(title)
          ? "food"
          : /gym|workout|fitness|yoga/.test(title)
            ? "fitness"
            : /startup|founder|productivity|saas|tool/.test(title)
              ? "business"
              : /salon|haircut|keratin/.test(title)
                ? "beauty"
                : "lifestyle";
      const industries =
        cat === "beauty"
          ? ["beauty", "salon"]
          : cat === "food"
            ? ["restaurant"]
            : cat === "fitness"
              ? ["fitness"]
              : cat === "business"
                ? ["saas", "agency", "d2c"]
                : ["d2c", "fashion"];
      const hookType = /pov/.test(title)
        ? "POV"
        : /mistake|wrong/.test(title)
          ? "MISTAKES"
          : /before|after|transformation/.test(title)
            ? "TRANSFORMATION"
            : /vs|comparison/.test(title)
              ? "COMPARISON"
              : /secret|nobody/.test(title)
                ? "CURIOSITY"
                : "STORY";
      return {
        category: cat,
        subCategory: hookType.toLowerCase(),
        industries,
        language: /\b(hai|kya|nahi|yeh|kar)\b/.test(title) ? "hinglish" : "en",
        hookType,
        commercialIntent: Number(seededFloat(seed + "c", 0.35, 0.9).toFixed(2)),
        brandSafety: Number(seededFloat(seed + "s", 0.7, 0.98).toFixed(2)),
        adaptability: Number(seededFloat(seed + "a", 0.5, 0.95).toFixed(2)),
      };
    }
    case "opportunity_generate": {
      const brain = rec(input.brain);
      const trend = rec(input.trend);
      const industry = str(brain.industry, "d2c");
      const p = profileFor(industry);
      const products =
        Array.isArray(brain.products) && brain.products.length
          ? (brain.products as { name: string; price?: string }[])
          : p.products;
      const product = seededPick(seed, products);
      const city = str(brain.location) || "your city";
      const lang = str(input.language, "en");
      const audience = seededPick(
        seed + "aud",
        arr(brain.targetAudiences).length ? arr(brain.targetAudiences) : p.audiences,
      );
      const trendHook = str(trend.hook) || str(trend.title);
      const template = trendHook
        ? `${trendHook.replace(/[.!?]*$/, "")} — ${brandName(input)} edition`
        : seededPick(seed, HOOK_TEMPLATES);
      const hook = localizeText(
        fill(template, {
          product: product.name,
          city,
          topic: p.sub.toLowerCase(),
          audience: audience.split(" ")[0]?.toLowerCase() ?? "people",
          trend: str(trend.title, "this"),
          price: product.price ?? "₹499",
        }),
        lang,
      );
      const objective = str(input.objective, "ENGAGEMENT");
      const ctas = CTA_LOCAL[lang] ?? CTA_LOCAL.en!;
      return {
        title: `${str(trend.format, "Reel").replace(/_/g, " ").toLowerCase()}: ${product.name} × ${str(trend.title, "trend").slice(0, 40)}`,
        hook,
        concept: `Adapt the "${str(trend.title, "trend")}" ${str(trend.format, "reel").toLowerCase().replace(/_/g, " ")} for ${brandName(input)}: open with the hook, show ${product.name} solving "${seededPick(seed + "pain", p.pains)}", close with a ${objective.toLowerCase()} CTA. Keep it under 20 seconds with on-screen captions in ${lang === "hi" ? "Hindi" : lang === "hinglish" ? "Hinglish" : "English"}.`,
        reason: `${str(trend.title, "This trend")} is ${str(trend.trendStatus, "rising").toLowerCase()} in ${str(trend.region, "India")} with strong ${str(trend.category, "niche")} relevance for ${industry} brands. ${product.name} maps naturally onto the format.`,
        cta: seededPick(seed + "cta", ctas),
        targetAudience: audience,
      };
    }
    case "script_generate": {
      const brain = rec(input.brain);
      const opp = rec(input.opportunity);
      const industry = str(brain.industry, "d2c");
      const p = profileFor(industry);
      const lang = str(opp.language, "en");
      const products =
        Array.isArray(brain.products) && brain.products.length
          ? (brain.products as { name: string }[])
          : p.products;
      const product = seededPick(seed, products).name;
      const hook =
        str(opp.hook) ||
        localizeText(seededPick(seed, HOOK_TEMPLATES).replace("{product}", product), lang);
      const cta = str(opp.cta) || seededPick(seed, CTA_LOCAL[lang] ?? CTA_LOCAL.en!);
      const count = Math.max(3, Math.min(6, Number(input.sceneCount ?? 5)));
      const scenes = makeScenes(seed, hook, brandName(input), product, cta, count, lang);
      const caption = localizeText(
        `${hook}\n\n${str(opp.concept).split(":")[1]?.trim() || `Meet ${product} from ${brandName(input)}.`} ${cta} 👇`,
        lang,
      );
      return {
        hook,
        caption,
        script: scenes,
        cta,
        hashtags: hashtagsFor(industry, str(brain.location), lang),
      };
    }
    case "localize": {
      const src = rec(input.source);
      const lang = str(input.targetLanguage, "hinglish");
      const region = str(input.region, "North India");
      const scenes = (Array.isArray(src.script) ? (src.script as Scene[]) : []).map((s) => ({
        ...s,
        onScreenText: localizeText(s.onScreenText, lang),
        voiceover: localizeText(s.voiceover ?? "", lang),
      }));
      const ctas = CTA_LOCAL[lang] ?? CTA_LOCAL.en!;
      const cta = seededPick(seed, ctas);
      return {
        hook: localizeText(str(src.hook), lang),
        caption: localizeText(str(src.caption), lang),
        script: scenes,
        cta,
        hashtags: [
          ...arr(src.hashtags).slice(0, 5),
          "#desi",
          lang === "hi" ? "#हिंदी" : "#hinglish",
        ],
        culturalNotes: [
          `Adapted for ${region} audience: conversational ${lang === "hi" ? "Hindi" : "Hinglish"} instead of literal translation`,
          "Dollar/generic prices converted to rupee context",
          `CTA localized to "${cta}" (WhatsApp-first behaviour)`,
          "Kept product names in English as commonly spoken",
        ],
      };
    }
    case "hooks_generate": {
      const brain = rec(input.brain);
      const industry = str(brain.industry, "d2c");
      const p = profileFor(industry);
      const lang = str(input.language, "en");
      const count = Number(input.count ?? 5);
      const hooks: string[] = [];
      for (let i = 0; i < count; i++) {
        const t = HOOK_TEMPLATES[(hashString(seed) + i) % HOOK_TEMPLATES.length]!;
        hooks.push(
          localizeText(
            fill(t, {
              product: p.products[i % p.products.length]!.name,
              city: str(brain.location) || "your city",
              topic: p.sub.toLowerCase(),
              audience: "people",
              trend: str(input.concept, "this").slice(0, 30),
              price: p.products[0]!.price,
            }),
            lang,
          ),
        );
      }
      return { hooks };
    }
    case "caption_rewrite": {
      const lang = str(input.language, "en");
      const caption = localizeText(
        `${str(input.hook)}\n\n${str(input.body) || "Here's why everyone's talking about it."} ${str(input.cta) || "DM us to know more"} 👇`,
        lang,
      );
      return {
        caption,
        hashtags: hashtagsFor(
          str(rec(input.brain).industry, "d2c"),
          str(rec(input.brain).location),
          lang,
        ),
      };
    }
    case "language_detect": {
      const t = str(input.text).toLowerCase();
      return {
        language: /[ऀ-ॿ]/.test(t)
          ? "hi"
          : /\b(hai|kya|nahi|yeh|kar|karo|mein)\b/.test(t)
            ? "hinglish"
            : "en",
      };
    }
    case "chat": {
      // The in-app assistant. Without an AI key there is no real answer to give, so the reply
      // says so plainly instead of failing schema validation and showing a generic error.
      const asked = str(input.message).slice(0, 120);
      return {
        message: `I'm running without an AI provider in this environment, so I can't answer properly yet.${
          asked ? ` You asked: "${asked}".` : ""
        } Once an AI key is configured I'll be able to help.`,
      };
    }
    default:
      return { ok: true, note: `mock output for ${task}` };
  }
}
