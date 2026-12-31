export const LANGUAGES = ["am", "en", "om", "ti", "so", "gez", "ar", "fr"] as const;
export type BookLanguage = (typeof LANGUAGES)[number];
