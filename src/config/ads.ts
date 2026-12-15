import { SITE } from "./site";

/**
 * Slots switched to true show ads as soon as both AdSense ids in site.ts are real.
 * With the placeholder ids nothing is shown in production, so nothing breaks before approval.
 * Ads never sit next to the slider or between the slider and the Lock in button.
 *
 * showPlaceholders draws a labelled empty box for each placement that would show,
 * so you can judge the layout. It is always on in `npm run dev`.
 */
export const ADS = {
  client: SITE.adsensePublisherId,
  unit: SITE.adsenseUnitId,
  showPlaceholders: false,
  bottomAnchor: false,
  perQuestion: true,
  belowResult: true,
  afterPuzzle: true,
  practiceResult: true,
  homeInline: true,
  archiveInline: true,
  articleInline: true,
} as const;

export type AdPlacement = Exclude<keyof typeof ADS, "client" | "unit" | "showPlaceholders">;

/** Reserved heights in px, so a slot never shifts the page when an ad loads. */
export const AD_HEIGHT: Record<AdPlacement, number> = {
  bottomAnchor: 50,
  perQuestion: 250,
  belowResult: 250,
  afterPuzzle: 250,
  practiceResult: 250,
  homeInline: 250,
  archiveInline: 250,
  articleInline: 280,
};

/** The AdSense script is loaded as soon as the publisher id is set. Slots also need the unit id. */
export const publisherReady = !ADS.client.includes("PLACEHOLDER");
export const adsReady = !ADS.client.includes("PLACEHOLDER") && !ADS.unit.includes("PLACEHOLDER");

export function adMode(placement: AdPlacement, dev: boolean): "live" | "placeholder" | "none" {
  if (ADS[placement] && adsReady) return "live";
  if (ADS[placement] && (dev || ADS.showPlaceholders)) return "placeholder";
  return "none";
}

/** Markup of one live unit. The page script pushes it once Google's script is loaded. */
export function adUnitHtml(): string {
  return `<ins class="adsbygoogle" style="display:block" data-ad-client="${ADS.client}" data-ad-slot="${ADS.unit}" data-ad-format="auto" data-full-width-responsive="true"></ins>`;
}
