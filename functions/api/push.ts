import type { Db } from "../../src/server/league";
import { handlePush } from "../../src/server/push";

interface Env {
  DB: D1Database;
}

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  const raw = await request.text();
  if (raw.length > 2048) return Response.json({ error: "Request too large." }, { status: 413 });
  let body: Record<string, unknown> | null = null;
  try {
    body = JSON.parse(raw);
  } catch {
    return Response.json({ error: "Body must be JSON." }, { status: 400 });
  }
  const reply = await handlePush(env.DB as unknown as Db, body, () => new Date().toISOString());
  return Response.json(reply.json, { status: reply.status, headers: { "Cache-Control": "no-store" } });
};
