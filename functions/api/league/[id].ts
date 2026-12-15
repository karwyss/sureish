import { handleLeague, type Db } from "../../../src/server/league";

interface Env {
  DB: D1Database;
}

const MAX_BODY = 1024;

export const onRequest: PagesFunction<Env> = async ({ request, params, env }) => {
  let body: Record<string, unknown> | null = null;
  if (request.method === "POST") {
    const raw = await request.text();
    if (raw.length > MAX_BODY) return Response.json({ error: "Request too large." }, { status: 413 });
    try {
      body = JSON.parse(raw);
    } catch {
      return Response.json({ error: "Body must be JSON." }, { status: 400 });
    }
  }
  const reply = await handleLeague(
    env.DB as unknown as Db,
    request.method,
    String(params.id),
    body,
    () => crypto.randomUUID(),
    () => new Date().toISOString(),
  );
  return Response.json(reply.json, { status: reply.status, headers: { "Cache-Control": "no-store" } });
};
