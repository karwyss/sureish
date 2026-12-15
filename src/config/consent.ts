/**
 * "none": no consent banner is rendered and analytics stays in denied mode in the EEA, UK and Switzerland.
 * "funding-choices": loads Google's CMP (TCF 2.2) from your AdSense account. See README, "Consent".
 */
export const CONSENT = {
  provider: "none" as "none" | "funding-choices",
};
