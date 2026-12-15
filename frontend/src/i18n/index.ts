import { ticketSurface } from "./ticketSurface";
import { i18nConfig, interpolate, resolveLocale, type Locale } from "./config";
import { forms } from "./forms";
import { planning } from "./planning";
import { design } from "./design";
import { workspace } from "./workspace";
import { quality } from "./quality";
import { reports } from "./reports";

export { i18nConfig, type Locale };
const traditionalChinese = new Map(
  Object.entries({
    ...forms,
    ...planning,
    ...design,
    ...reports,
    ...quality,
    ...workspace,
    ...ticketSurface,
  }),
);

function initialLocale() {
  let saved = null;
  try {
    saved = localStorage.getItem(i18nConfig.storageKey);
  } catch {
    /* private browsing */
  }
  return resolveLocale(
    saved,
    typeof navigator === "undefined"
      ? []
      : (navigator.languages ?? [navigator.language]),
  );
}
let current = initialLocale();
export const locale = () => current;

export function setLocale(value: Locale) {
  current = value;
  document.documentElement.lang = value;
  try {
    localStorage.setItem(i18nConfig.storageKey, value);
  } catch {
    /* still usable for this session */
  }
}

// Only pass UI messages as keys. Keep project content and wire values unchanged.
export function t(key: string, values?: Record<string, string | number>) {
  const message =
    current === "zh-TW" ? (traditionalChinese.get(key) ?? key) : key;
  return values ? interpolate(message, values) : message;
}
