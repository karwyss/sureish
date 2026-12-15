import { SITE } from "../config/site";
import { localDateString, puzzleNumber } from "./daily";
import { formatterFor } from "./slider-math";
import type { Question } from "./types";

const W = 1080;
const H = 1920;
const INK = "#1b2430";
const PAPER = "#f3eee2";
const BRICK = "#b5452b";

const params = new URLSearchParams(location.search);
const date = params.get("date") ?? localDateString(new Date());
const index = Math.min(5, Math.max(1, Number(params.get("q") ?? 1) || 1));
const root = document.getElementById("clip") as HTMLElement;

function wrap(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const lines: string[] = [];
  let line = "";
  for (const word of text.split(" ")) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = word;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);
  return lines;
}

function draw(canvas: HTMLCanvasElement, q: Question, number: number): void {
  const ctx = canvas.getContext("2d") as CanvasRenderingContext2D;
  ctx.fillStyle = PAPER;
  ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 8;
  ctx.strokeRect(4, 4, W - 8, H - 8);

  ctx.fillStyle = INK;
  ctx.textBaseline = "top";
  ctx.font = '700 48px "JetBrains Mono Variable", monospace';
  ctx.fillText("SUREISH", 80, 100);
  ctx.textAlign = "right";
  ctx.fillText(`#${number}`, W - 80, 100);
  ctx.textAlign = "left";
  ctx.font = '400 40px "JetBrains Mono Variable", monospace';
  ctx.fillText(`Question ${index} of 5`, 80, 190);

  ctx.font = '600 92px "Newsreader Variable", serif';
  const lines = wrap(ctx, q.text, W - 160);
  lines.forEach((l, i) => ctx.fillText(l, 80, 420 + i * 108));

  const top = 420 + lines.length * 108 + 160;
  const x0 = 100;
  const x1 = W - 100;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(x0, top + 40);
  ctx.lineTo(x1, top + 40);
  ctx.stroke();
  ctx.lineWidth = 2;
  for (let i = 0; i <= 10; i++) {
    const x = x0 + ((x1 - x0) * i) / 10;
    ctx.beginPath();
    ctx.moveTo(x, top + 40);
    ctx.lineTo(x, top + 64);
    ctx.stroke();
  }
  ctx.strokeStyle = BRICK;
  ctx.lineWidth = 6;
  ctx.strokeRect(x0 + (x1 - x0) * 0.3, top + 14, (x1 - x0) * 0.4, 52);
  ctx.fillStyle = INK;
  ctx.fillRect(x0 + (x1 - x0) * 0.3 - 8, top - 16, 16, 112);
  ctx.fillRect(x0 + (x1 - x0) * 0.7 - 8, top - 16, 16, 112);

  ctx.font = '400 40px "JetBrains Mono Variable", monospace';
  ctx.textAlign = "left";
  ctx.fillText(formatterFor(q)(q.min), x0, top + 120);
  ctx.textAlign = "right";
  ctx.fillText(`${formatterFor(q)(q.max)} ${q.unit}`, x1, top + 120);
  ctx.textAlign = "left";

  ctx.font = '700 56px "JetBrains Mono Variable", monospace';
  ctx.fillText("Set a range you are", 80, H - 360);
  ctx.fillText("80% sure holds.", 80, H - 290);
  ctx.font = '400 40px "JetBrains Mono Variable", monospace';
  ctx.fillText(new URL(SITE.url).host, 80, H - 160);
}

async function main(): Promise<void> {
  const [questions, schedule]: [Question[], string[][]] = await Promise.all([
    fetch("/data/questions.json").then((r) => r.json()),
    fetch("/data/schedule.json").then((r) => r.json()),
  ]);
  const number = puzzleNumber(SITE.launchDate, date);
  const ids = schedule[(number - 1) % schedule.length];
  const q = questions.find((x) => x.id === ids?.[index - 1]);
  if (!q) {
    root.textContent = "No question for that date. Use ?date=YYYY-MM-DD&q=1 to 5.";
    return;
  }
  await Promise.all([
    document.fonts.load('600 92px "Newsreader Variable"'),
    document.fonts.load('700 48px "JetBrains Mono Variable"'),
    document.fonts.load('400 40px "JetBrains Mono Variable"'),
  ]);

  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  canvas.setAttribute("role", "img");
  canvas.setAttribute("aria-label", `Question ${index}: ${q.text}`);
  draw(canvas, q, number);

  const save = document.createElement("button");
  save.className = "btn";
  save.type = "button";
  save.textContent = "Download PNG";
  save.addEventListener("click", () =>
    canvas.toBlob((blob) => {
      if (!blob) return;
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `sureish-${date}-q${index}.png`;
      a.click();
      URL.revokeObjectURL(a.href);
    }),
  );
  root.replaceChildren(save, canvas);
}

main();
