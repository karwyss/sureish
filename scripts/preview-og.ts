import { readFileSync, writeFileSync } from "node:fs";
import { initWasm } from "@resvg/resvg-wasm";
import { init } from "satori/standalone";
import { parseCard } from "../src/server/og-card";
import { renderCard } from "../src/server/og-render";

const read = (p: string) => readFileSync(new URL(p, import.meta.url));
const buf = (b: Buffer) => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer;

await init(buf(read("../node_modules/satori/layout.wasm")));
await initWasm(read("../node_modules/@resvg/resvg-wasm/index_bg.wasm"));
const fonts = {
  mono: buf(read("../public/fonts/jetbrains-mono-latin-700-normal.woff")),
  serif: buf(read("../public/fonts/newsreader-latin-600-normal.woff")),
};

const query = process.argv[2] ?? "";
const out = process.argv[3] ?? "/tmp/og.png";
writeFileSync(out, await renderCard(parseCard(new URLSearchParams(query)), fonts));
console.log("wrote", out);
