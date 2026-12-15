import { SITE } from "../config/site";
import { daysBetween, localDateString } from "./daily";
import { b64uToBytes } from "../server/webpush";
import { saveStore, type Store } from "./storage";
import { el } from "./ui";
import { DICT, currentLang } from "../i18n/dict";

const P = DICT[currentLang()].pwa;

/** Sessions are distinct days with a visit. Push is offered from the third session, install from the fourth. */
export const PUSH_FROM_SESSION = 3;
export const INSTALL_FROM_SESSION = 4;
const INSTALL_SNOOZE_DAYS = 30;

interface InstallEvent extends Event {
  prompt(): Promise<void>;
}

let deferred: InstallEvent | null = null;

export function registerPwa(): void {
  if ("serviceWorker" in navigator) {
    window.addEventListener("load", () => navigator.serviceWorker.register("/sw.js").catch(() => {}));
  }
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    deferred = e as InstallEvent;
  });
}

const isStandalone = () => matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;
const isIos = () => /iphone|ipad|ipod/i.test(navigator.userAgent);

export function installOffer(store: Store): HTMLElement | null {
  if (isStandalone() || store.visitDates.length < INSTALL_FROM_SESSION) return null;
  const today = localDateString(new Date());
  if (store.installDismissedOn && daysBetween(store.installDismissedOn, today) < INSTALL_SNOOZE_DAYS) return null;

  const dismiss = el("button", { class: "btn quiet", type: "button" }, P.notNow);
  dismiss.addEventListener("click", () => {
    store.installDismissedOn = today;
    saveStore(store);
    box.remove();
  });
  const box = el("section", { class: "offer" }, el("h2", {}, P.installTitle));

  if (deferred) {
    const install = el("button", { class: "btn", type: "button" }, P.install);
    install.addEventListener("click", async () => {
      await deferred?.prompt();
      deferred = null;
      box.remove();
    });
    box.append(el("div", { class: "actions" }, install, dismiss));
    return box;
  }
  if (isIos()) {
    box.append(el("p", {}, P.ios), el("div", { class: "actions" }, dismiss));
    return box;
  }
  return null;
}

export function pushConfigured(): boolean {
  return !SITE.vapidPublicKey.includes("PLACEHOLDER");
}

export async function sendPlayed(store: Store, day: string): Promise<void> {
  const endpoint = store.pushEndpoint;
  if (!endpoint) return;
  await fetch("/api/push", { method: "POST", body: JSON.stringify({ action: "played", endpoint, day }) }).catch(() => {});
}

/** Asks for permission only when the player presses the button, never on page load. */
export function pushOffer(store: Store): HTMLElement | null {
  if (!pushConfigured() || store.pushEndpoint || store.visitDates.length < PUSH_FROM_SESSION) return null;
  if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) return null;
  if (Notification.permission !== "default") return null;

  const status = el("span", { class: "meta", role: "status" });
  const ask = el("button", { class: "btn", type: "button" }, P.remind);
  ask.addEventListener("click", async () => {
    try {
      if ((await Notification.requestPermission()) !== "granted") {
        status.textContent = P.off;
        return;
      }
      const registration = await navigator.serviceWorker.ready;
      const subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: b64uToBytes(SITE.vapidPublicKey),
      });
      const res = await fetch("/api/push", {
        method: "POST",
        body: JSON.stringify({ action: "subscribe", subscription: subscription.toJSON(), tz: Intl.DateTimeFormat().resolvedOptions().timeZone }),
      });
      if (!res.ok) throw new Error("subscribe failed");
      store.pushEndpoint = subscription.endpoint;
      saveStore(store);
      box.replaceChildren(el("p", {}, P.done));
    } catch {
      status.textContent = P.failed;
    }
  });
  const box = el("section", { class: "offer" },
    el("h2", {}, P.reminderTitle),
    el("p", {}, P.reminderText),
    el("div", { class: "actions" }, ask, status),
  );
  return box;
}
