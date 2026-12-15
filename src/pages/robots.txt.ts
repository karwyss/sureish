import type { APIRoute } from "astro";
import { SITE } from "../config/site";

export const GET: APIRoute = () =>
  new Response(
    `User-agent: *\nAllow: /\nDisallow: /api/\nDisallow: /clip/\nDisallow: /league/\n\nSitemap: ${new URL("/sitemap.xml", SITE.url).href}\n`,
    { headers: { "Content-Type": "text/plain" } },
  );
