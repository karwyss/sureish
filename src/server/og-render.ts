import { Resvg } from "@resvg/resvg-wasm";
import satori from "satori/standalone";
import { cardTree, type Card } from "./og-card";

export interface CardFonts {
  mono: ArrayBuffer;
  serif: ArrayBuffer;
}

/** The caller must have run init() for satori and initWasm() for resvg before this. */
export async function renderCard(card: Card | null, fonts: CardFonts): Promise<Uint8Array> {
  const svg = await satori(cardTree(card) as never, {
    width: 1080,
    height: 1350,
    fonts: [
      { name: "JetBrains Mono", data: fonts.mono, weight: 700, style: "normal" },
      { name: "Newsreader", data: fonts.serif, weight: 600, style: "normal" },
    ],
  });
  return new Resvg(svg, { fitTo: { mode: "width", value: 1080 } }).render().asPng();
}
