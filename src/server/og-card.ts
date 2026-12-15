import { SITE } from "../config/site";

export interface Card {
  n: number;
  s: number;
  m: string;
}

/** Reads n (puzzle number), s (score) and m (five 0/1 marks). Anything else gives the default card. */
export function parseCard(params: URLSearchParams): Card | null {
  const n = Number(params.get("n"));
  const s = Number(params.get("s"));
  const m = params.get("m") ?? "";
  if (!Number.isInteger(n) || n < 1 || n > 9999) return null;
  if (!Number.isInteger(s) || s < 0 || s > 500) return null;
  if (!/^[01]{5}$/.test(m)) return null;
  return { n, s, m };
}

export function cardQuery(card: Card): string {
  return `n=${card.n}&s=${card.s}&m=${card.m}`;
}

const INK = "#1b2430";
const PAPER = "#f3eee2";
const BRICK = "#b5452b";
const OLIVE = "#5c6b3a";

type Node = { type: string; props: { style?: Record<string, unknown>; children?: unknown } };

const box = (style: Record<string, unknown>, children?: unknown): Node => ({
  type: "div",
  props: { style: { display: "flex", ...style }, children },
});

const text = (style: Record<string, unknown>, value: string): Node => box(style, value);

const mono = "JetBrains Mono";
const serif = "Newsreader";

export function cardTree(card: Card | null): Node {
  const host = new URL(SITE.url).host;
  const frame = {
    boxSizing: "border-box",
    width: 1080,
    height: 1350,
    background: PAPER,
    color: INK,
    border: `8px solid ${INK}`,
    padding: 72,
    flexDirection: "column",
    justifyContent: "space-between",
  };

  if (!card) {
    return box(frame, [
      text({ fontFamily: mono, fontSize: 48 }, "SUREISH"),
      box({ flexDirection: "column" }, [
        text({ fontFamily: serif, fontSize: 150, lineHeight: 1.05 }, "How sure are you?"),
        text({ fontFamily: serif, fontSize: 52, marginTop: 40 }, "Five numbers a day. Set a range you are 80% sure holds."),
      ]),
      text({ fontFamily: mono, fontSize: 36 }, host),
    ]);
  }

  const inside = [...card.m].filter((c) => c === "1").length;
  const marks = [...card.m].map((c) =>
    box({
      width: 150,
      height: 150,
      background: c === "1" ? OLIVE : PAPER,
      border: `8px solid ${c === "1" ? OLIVE : BRICK}`,
    }),
  );

  return box(frame, [
    box({ justifyContent: "space-between", fontFamily: mono, fontSize: 48 }, [
      text({}, "SUREISH"),
      text({}, `#${card.n}`),
    ]),
    box({ flexDirection: "column" }, [
      text({ fontFamily: mono, fontSize: 230, fontWeight: 700, lineHeight: 1 }, `${card.s}`),
      text({ fontFamily: mono, fontSize: 64, marginTop: 8 }, "out of 500"),
      box({ gap: 24, marginTop: 72 }, marks),
      text({ fontFamily: serif, fontSize: 52, marginTop: 32 }, `${inside} of 5 ranges held the true value`),
    ]),
    box({ flexDirection: "column", gap: 12, fontFamily: mono, fontSize: 36 }, [
      text({}, "Set an 80% range. Five questions a day."),
      text({}, host),
    ]),
  ]);
}
