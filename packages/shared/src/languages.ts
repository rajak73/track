export interface LanguageDefinition {
  code: string;
  name: string;
  nativeName: string;
  script:
    | "latin"
    | "devanagari"
    | "tamil"
    | "telugu"
    | "bengali"
    | "gujarati"
    | "kannada"
    | "malayalam"
    | "gurmukhi";
  enabled: boolean; // V1 enabled languages
  regions: string[];
  currencyWord: string; // how currency is naturally spoken e.g. "₹"
}

// V1 ships English, Hindi and Hinglish; the remaining languages are registered so
// that enabling them is a flag flip plus a provider/locale pack, not an architecture change.
export const LANGUAGES: Record<string, LanguageDefinition> = {
  en: {
    code: "en",
    name: "English",
    nativeName: "English",
    script: "latin",
    enabled: true,
    regions: ["IN"],
    currencyWord: "₹",
  },
  hi: {
    code: "hi",
    name: "Hindi",
    nativeName: "हिन्दी",
    script: "devanagari",
    enabled: true,
    regions: ["North", "Central"],
    currencyWord: "₹",
  },
  hinglish: {
    code: "hinglish",
    name: "Hinglish",
    nativeName: "Hinglish",
    script: "latin",
    enabled: true,
    regions: ["North", "West", "Metro"],
    currencyWord: "₹",
  },
  ta: {
    code: "ta",
    name: "Tamil",
    nativeName: "தமிழ்",
    script: "tamil",
    enabled: false,
    regions: ["Tamil Nadu"],
    currencyWord: "₹",
  },
  te: {
    code: "te",
    name: "Telugu",
    nativeName: "తెలుగు",
    script: "telugu",
    enabled: false,
    regions: ["Telangana", "Andhra Pradesh"],
    currencyWord: "₹",
  },
  bn: {
    code: "bn",
    name: "Bengali",
    nativeName: "বাংলা",
    script: "bengali",
    enabled: false,
    regions: ["West Bengal"],
    currencyWord: "₹",
  },
  mr: {
    code: "mr",
    name: "Marathi",
    nativeName: "मराठी",
    script: "devanagari",
    enabled: false,
    regions: ["Maharashtra"],
    currencyWord: "₹",
  },
  gu: {
    code: "gu",
    name: "Gujarati",
    nativeName: "ગુજરાતી",
    script: "gujarati",
    enabled: false,
    regions: ["Gujarat"],
    currencyWord: "₹",
  },
  kn: {
    code: "kn",
    name: "Kannada",
    nativeName: "ಕನ್ನಡ",
    script: "kannada",
    enabled: false,
    regions: ["Karnataka"],
    currencyWord: "₹",
  },
  ml: {
    code: "ml",
    name: "Malayalam",
    nativeName: "മലയാളം",
    script: "malayalam",
    enabled: false,
    regions: ["Kerala"],
    currencyWord: "₹",
  },
  pa: {
    code: "pa",
    name: "Punjabi",
    nativeName: "ਪੰਜਾਬੀ",
    script: "gurmukhi",
    enabled: false,
    regions: ["Punjab"],
    currencyWord: "₹",
  },
};

export const ENABLED_LANGUAGE_CODES = Object.values(LANGUAGES)
  .filter((l) => l.enabled)
  .map((l) => l.code);

export function languageName(code: string): string {
  return LANGUAGES[code]?.name ?? code;
}

export function isLanguageEnabled(code: string): boolean {
  return LANGUAGES[code]?.enabled ?? false;
}
