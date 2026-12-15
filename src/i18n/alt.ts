import { LANGS, langPath, type Lang } from "./dict";

/** The same site path in every language, for hreflang links and the language switcher. */
export function alternatesFor(path: string): Record<Lang, string> {
  return Object.fromEntries(LANGS.map((l) => [l, langPath(l, path)])) as Record<Lang, string>;
}
