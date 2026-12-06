export const locales = ["en", "pt", "es", "fr", "de", "it", "nl", "pl"] as const;
export type Locale = (typeof locales)[number];
export const defaultLocale: Locale = "en";

export const localeNames: Record<Locale, string> = {
  en: "English",
  pt: "Português",
  es: "Español",
  fr: "Français",
  de: "Deutsch",
  it: "Italiano",
  nl: "Nederlands",
  pl: "Polski",
};

/** The Intl locale for dates and numbers: Portuguese as in Portugal (Intl's "pt" is Brazilian). */
export const formattingLocale = (locale: string) => (locale === "pt" ? "pt-PT" : locale);
