import { calibration } from "./stats";
import { loadStore, saveStore, type Store } from "./storage";

export interface Member {
  name: string;
  day: string | null;
  dayScore: number | null;
  hits30: number | null;
  n30: number | null;
}

async function call(id: string, init?: RequestInit): Promise<{ ok: boolean; status: number; json: Record<string, unknown> }> {
  const res = await fetch(`/api/league/${id}`, init);
  const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  return { ok: res.ok, status: res.status, json };
}

export interface PartySettings {
  questions: number;
  seconds: number;
  hints: boolean;
  difficulty: "easy" | "mixed" | "hard";
}

export interface PartyGame {
  status: "lobby" | "playing";
  settings: PartySettings;
  round: number;
  seed: number;
  hostName: string | null;
}

export interface RoundScore {
  name: string;
  score: number;
  hits: number;
  n: number;
}

export interface PartyState {
  members: Member[];
  game: PartyGame;
  scores: RoundScore[];
}

export const fetchState = async (id: string): Promise<PartyState | null> => {
  const res = await call(id).catch(() => null);
  return res?.ok ? (res.json as unknown as PartyState) : null;
};

/** Host and score actions. Returns an error message, or null on success. */
export async function partyAction(store: Store, id: string, body: Record<string, unknown>): Promise<string | null> {
  const me = store.leagues?.[id];
  if (!me) return "Join the party first.";
  const res = await call(id, { method: "POST", body: JSON.stringify({ ...body, playerId: me.playerId }) }).catch(() => null);
  if (!res) return "The party server did not answer.";
  return res.ok ? null : String(res.json.error ?? "That did not work.");
}

export const fetchMembers = async (id: string): Promise<Member[] | null> => {
  const res = await call(id).catch(() => null);
  return res?.ok ? (res.json.members as Member[]) : null;
};

export async function join(store: Store, id: string, name: string): Promise<string | null> {
  const res = await call(id, { method: "POST", body: JSON.stringify({ action: "join", name }) }).catch(() => null);
  if (!res) return "The league server did not answer. Try again in a minute.";
  if (!res.ok) return String(res.json.error ?? "Could not join the league.");
  store.leagues ??= {};
  store.leagues[id] = { playerId: String(res.json.playerId), name };
  saveStore(store);
  return null;
}

/** Sends today's total and the 30 day hit rate for one league. Does nothing before today's puzzle is finished. */
export async function sendScore(store: Store, id: string, date: string): Promise<boolean> {
  const me = store.leagues?.[id];
  const day = store.days[date];
  if (!me || !day?.done) return false;
  const cal = calibration(store.records, date);
  const res = await call(id, {
    method: "POST",
    body: JSON.stringify({ action: "score", playerId: me.playerId, day: date, dayScore: day.total, hits30: cal.hits, n30: cal.n }),
  }).catch(() => null);
  return Boolean(res?.ok);
}

/** Called after a puzzle is finished, for every league this browser has joined. */
export async function syncAllLeagues(date: string): Promise<void> {
  const store = loadStore();
  await Promise.all(Object.keys(store.leagues ?? {}).map((id) => sendScore(store, id, date)));
}
