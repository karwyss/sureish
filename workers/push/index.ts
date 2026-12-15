import type { Db } from "../../src/server/league";
import { dueNow, type SubRow } from "../../src/server/push";
import { localParts } from "../../src/server/push";
import { sendPush } from "../../src/server/webpush";

interface Env {
  DB: D1Database;
  VAPID_PUBLIC_KEY: string;
  VAPID_PRIVATE_JWK: string;
  VAPID_SUBJECT: string;
}

/** The free plan allows 50 outbound requests per run. Anyone left over is picked up by the next hourly run. */
const MAX_PER_RUN = 40;
const MESSAGE = "Today's puzzle is ready.";

export default {
  async scheduled(_event: ScheduledController, env: Env): Promise<void> {
    const db = env.DB as unknown as Db;
    const { results } = await db.prepare("SELECT endpoint, p256dh, auth, tz, last_played, last_sent FROM push_subs").bind().all<SubRow>();
    const now = new Date();
    const keys = { publicKey: env.VAPID_PUBLIC_KEY, privateJwk: env.VAPID_PRIVATE_JWK };

    for (const row of dueNow(results, now).slice(0, MAX_PER_RUN)) {
      const result = await sendPush(row, MESSAGE, env.VAPID_SUBJECT, keys).catch(() => null);
      if (!result) continue;
      if (result.gone) {
        await db.prepare("DELETE FROM push_subs WHERE endpoint = ?").bind(row.endpoint).run();
      } else if (result.status >= 200 && result.status < 300) {
        await db.prepare("UPDATE push_subs SET last_sent = ? WHERE endpoint = ?").bind(localParts(row.tz, now).date, row.endpoint).run();
      }
    }
  },
};
