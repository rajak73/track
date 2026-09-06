export const DEFAULT_TIMEZONE = "Asia/Kolkata";
export const DEFAULT_CURRENCY = "INR";
export const DEFAULT_REGION = "IN";

export const INDUSTRIES = [
  { key: "beauty", label: "Beauty & Skincare" },
  { key: "fashion", label: "Fashion & Apparel" },
  { key: "salon", label: "Salon & Grooming" },
  { key: "fitness", label: "Fitness & Wellness" },
  { key: "restaurant", label: "Restaurant & Cafe" },
  { key: "d2c", label: "D2C Consumer Brand" },
  { key: "saas", label: "SaaS / Startup" },
  { key: "agency", label: "Marketing Agency" },
  { key: "education", label: "Education & Coaching" },
  { key: "realestate", label: "Real Estate" },
  { key: "healthcare", label: "Healthcare & Clinics" },
  { key: "other", label: "Other" },
] as const;
export type IndustryKey = (typeof INDUSTRIES)[number]["key"];

export const INDIAN_CITIES = [
  "Mumbai",
  "Delhi",
  "Bengaluru",
  "Hyderabad",
  "Chennai",
  "Kolkata",
  "Pune",
  "Ahmedabad",
  "Jaipur",
  "Surat",
  "Lucknow",
  "Chandigarh",
  "Kochi",
  "Indore",
  "Bhopal",
  "Nagpur",
  "Coimbatore",
  "Visakhapatnam",
  "Guwahati",
  "Patna",
];

export const INDIAN_REGIONS = [
  "North",
  "South",
  "East",
  "West",
  "Central",
  "North-East",
  "Metro",
  "Pan-India",
];

export const CONTENT_FORMAT_META: Record<
  string,
  { label: string; description: string; isVideo: boolean; baseCredits: number; tier: 1 | 2 | 3 | 4 }
> = {
  TEXT_POST: {
    label: "Text post",
    description: "Caption-led post, no creative render",
    isVideo: false,
    baseCredits: 1,
    tier: 1,
  },
  IMAGE: {
    label: "Image",
    description: "Single branded image",
    isVideo: false,
    baseCredits: 2,
    tier: 1,
  },
  CAROUSEL: {
    label: "Carousel",
    description: "Multi-slide swipeable image post",
    isVideo: false,
    baseCredits: 4,
    tier: 1,
  },
  MEME: {
    label: "Meme",
    description: "Template meme with brand twist",
    isVideo: false,
    baseCredits: 2,
    tier: 1,
  },
  SLIDESHOW: {
    label: "Slideshow Reel",
    description: "Images + text + music rendered as video",
    isVideo: true,
    baseCredits: 6,
    tier: 2,
  },
  TEMPLATE_REEL: {
    label: "Template Reel",
    description: "Branded template with text overlays",
    isVideo: true,
    baseCredits: 8,
    tier: 2,
  },
  PRODUCT_REEL: {
    label: "Product Reel",
    description: "Product media composed into a reel",
    isVideo: true,
    baseCredits: 8,
    tier: 2,
  },
  SCREEN_RECORDING_REEL: {
    label: "Screen Recording Reel",
    description: "Screen capture with captions",
    isVideo: true,
    baseCredits: 8,
    tier: 2,
  },
  VOICEOVER_REEL: {
    label: "Voiceover Reel",
    description: "TTS voiceover over assets",
    isVideo: true,
    baseCredits: 12,
    tier: 3,
  },
  AI_UGC: {
    label: "AI UGC",
    description: "AI presenter (requires consent)",
    isVideo: true,
    baseCredits: 40,
    tier: 4,
  },
  GENERATIVE_VIDEO: {
    label: "Generative Video",
    description: "Fully generated AI video",
    isVideo: true,
    baseCredits: 60,
    tier: 4,
  },
};

export const CREDIT_TO_INR = 5; // 1 credit ≈ ₹5 retail
export const USD_TO_INR = 84;
