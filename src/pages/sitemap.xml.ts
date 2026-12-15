import type { APIRoute } from "astro";
import { SITE } from "../config/site";
import { pastPuzzles } from "../lib/pack";

const LOCALIZED = ["/", "/sureish/", "/sureish/archive/", "/sureish/endless/", "/sureish/training/", "/how-to-play/"];

const STATIC_PATHS = [
  ...LOCALIZED.flatMap((p) => [p, `/pl${p}`, `/de${p}`]),
  "/blog/",
  "/blog/confidence-calibration/",
  "/blog/how-an-80-percent-interval-works/",
  "/blog/how-to-estimate-better/",
  "/about/",
  "/privacy/",
  "/contact/",
];

export const GET: APIRoute = () => {
  const archive = pastPuzzles().flatMap((p) => p.questions.map((q) => `/sureish/archive/${q.id}/`));
  const urls = [...STATIC_PATHS, ...archive]
    .map((path) => `  <url><loc>${new URL(path, SITE.url).href}</loc></url>`)
    .join("\n");
  const body = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`;
  return new Response(body, { headers: { "Content-Type": "application/xml" } });
};
