import { initWasm } from "@resvg/resvg-wasm";
import resvgWasm from "@resvg/resvg-wasm/index_bg.wasm";
import { init as initSatori } from "satori/standalone";
import layoutWasm from "satori/layout.wasm";
import { parseCard } from "../src/server/og-card";
import { renderCard, type CardFonts } from "../src/server/og-render";

interface Env {
  ASSETS: { fetch: (request: Request | string) => Promise<Response> };
}

const ready = Promise.all([initSatori(layoutWasm), initWasm(resvgWasm)]);
let fonts: Promise<CardFonts> | undefined;

function loadFonts(env: Env, origin: string): Promise<CardFonts> {
  fonts ??= (async () => {
    const get = async (file: string) => (await env.ASSETS.fetch(`${origin}/fonts/${file}`)).arrayBuffer();
    const [mono, serif] = await Promise.all([
      get("jetbrains-mono-latin-700-normal.woff"),
      get("newsreader-latin-600-normal.woff"),
    ]);
    return { mono, serif };
  })();
  return fonts;
}

export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  const url = new URL(request.url);
  const card = parseCard(url.searchParams);
  await ready;
  const png = await renderCard(card, await loadFonts(env, url.origin));
  return new Response(png, {
    headers: {
      "Content-Type": "image/png",
      "Cache-Control": "public, max-age=86400",
    },
  });
};
