export const i18nConfig = {
  supported: { en: "English", "zh-TW": "繁體中文" },
  fallback: "en",
  storageKey: "agentboard.v2.language",
} as const;
export type Locale = keyof typeof i18nConfig.supported;

export function resolveLocale(
  saved: string | null,
  preferences: readonly string[],
): Locale {
  if (saved && Object.hasOwn(i18nConfig.supported, saved))
    return saved as Locale;
  for (const tag of preferences) {
    if (/^en(-|$)/i.test(tag)) return "en";
    if (/^zh-(hant|tw|hk|mo)(-|$)/i.test(tag)) return "zh-TW";
  }
  return i18nConfig.fallback;
}

export function interpolate(
  message: string,
  values: Record<string, string | number>,
) {
  return message.replace(/\{(\w+)\}/g, (token, key) =>
    Object.hasOwn(values, key) ? String(values[key]) : token,
  );
}
