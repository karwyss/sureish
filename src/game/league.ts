import { DICT, currentLang, langPath } from "../i18n/dict";
import { track } from "./analytics";
import { localDateString } from "./daily";
import { fetchMembers, join, sendScore, type Member } from "./league-client";
import { loadStore } from "./storage";
import { el, iconEl } from "./ui";

const root = document.getElementById("league") as HTMLElement;
const lang = currentLang();
const L = DICT[lang].party;
const store = loadStore();
const date = localDateString(new Date());
const id = new URLSearchParams(location.search).get("id");
const ID_PATTERN = /^[a-z0-9]{8,16}$/;

function newId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(8));
  return [...bytes].map((b) => (b % 36).toString(36)).join("");
}

/** The invite code is the party id, shown in capitals in two groups of four. */
function showCode(partyId: string): string {
  const up = partyId.toUpperCase();
  return up.length === 8 ? `${up.slice(0, 4)}-${up.slice(4)}` : up;
}

function normaliseCode(raw: string): string {
  return raw.toLowerCase().replace(/[^a-z0-9]/g, "");
}

function inviteUrl(partyId: string): string {
  return `${location.origin}${langPath(lang, "/league/")}?id=${partyId}`;
}

async function copy(text: string, status: HTMLElement, done: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(text);
    status.textContent = done;
  } catch {
    status.textContent = L.copyFailed;
  }
}

function showStart(): void {
  const status = el("p", { role: "status", class: "meta" });
  const create = el("button", { class: "btn", type: "button" }, L.create);
  create.addEventListener("click", () => {
    location.href = `${langPath(lang, "/league/")}?id=${newId()}`;
  });

  const code = el("input", { id: "party-code", type: "text", maxlength: "12", autocomplete: "off", autocapitalize: "characters", spellcheck: "false" }) as HTMLInputElement;
  const joinForm = el("form", { class: "party-join" },
    el("label", { for: "party-code", class: "meta" }, L.joinHint),
    el("div", { class: "actions" }, code, el("button", { class: "btn quiet", type: "submit" }, L.joinCode)),
  );
  joinForm.addEventListener("submit", (e) => {
    e.preventDefault();
    const clean = normaliseCode(code.value);
    if (!ID_PATTERN.test(clean)) {
      status.textContent = L.badCode;
      return;
    }
    location.href = `${langPath(lang, "/league/")}?id=${clean}`;
  });

  const mine = Object.entries(store.leagues ?? {});
  const list = mine.length
    ? [
        el("h2", {}, L.yours),
        el("ul", { class: "party-list" },
          ...mine.map(([pid, me]) => el("li", {}, el("a", { href: `${langPath(lang, "/league/")}?id=${pid}` }, `${showCode(pid)} · ${me.name}`))),
        ),
      ]
    : [];

  root.replaceChildren(
    el("p", {}, L.intro),
    el("div", { class: "actions" }, create),
    el("h2", {}, L.joinTitle),
    joinForm,
    status,
    ...list,
  );
}

function table(members: Member[]): HTMLElement {
  const today = members.filter((m) => m.day === date).sort((a, b) => (b.dayScore ?? 0) - (a.dayScore ?? 0));
  const others = members.filter((m) => m.day !== date);
  const rows = [...today, ...others].map((m) => {
    const rate = m.n30 ? L.ofN(Math.round(((m.hits30 ?? 0) / m.n30) * 100), m.n30) : L.none;
    return el("tr", {}, el("td", {}, m.name), el("td", { class: "num" }, m.day === date ? String(m.dayScore) : L.notPlayed), el("td", { class: "num" }, rate));
  });
  return el("table", { class: "league-table" },
    el("thead", {}, el("tr", {}, el("th", { scope: "col" }, L.player), el("th", { scope: "col" }, L.today), el("th", { scope: "col" }, L.inside30))),
    el("tbody", {}, ...rows),
  );
}

async function showParty(partyId: string): Promise<void> {
  const status = el("p", { role: "status", class: "meta" });
  const list = el("div");
  const me = store.leagues?.[partyId];

  async function refresh(): Promise<void> {
    const members = await fetchMembers(partyId);
    if (!members) {
      status.textContent = L.loadFail;
      return;
    }
    list.replaceChildren(members.length ? table(members) : el("p", {}, L.nobody));
  }

  const codeBox = el("div", { class: "party-code" },
    el("span", { class: "meta" }, L.codeLabel),
    el("b", { class: "code" }, showCode(partyId)),
  );
  const copyCodeBtn = el("button", { class: "btn quiet", type: "button" }, iconEl("copy"), L.copyCode);
  copyCodeBtn.addEventListener("click", () => copy(showCode(partyId), status, L.copied));
  const linkBtn = el("button", { class: "btn quiet", type: "button" }, iconEl("share"), L.copyLink);
  linkBtn.addEventListener("click", () => copy(L.shareText(showCode(partyId), inviteUrl(partyId)), status, L.copied));

  const parts: Node[] = [codeBox, el("div", { class: "actions" }, copyCodeBtn, linkBtn)];
  if (me) {
    const send = el("button", { class: "btn", type: "button" }, L.send);
    send.addEventListener("click", async () => {
      const ok = await sendScore(store, partyId, date);
      status.textContent = ok ? L.sent : L.finishFirst;
      if (ok) await refresh();
    });
    parts.push(el("p", {}, L.youAre(me.name)), el("div", { class: "actions" }, send));
  } else {
    const name = el("input", { id: "league-name", type: "text", maxlength: "20", autocomplete: "nickname", required: "" }) as HTMLInputElement;
    name.value = store.profile?.name ?? "";
    const form = el("form", { class: "actions" },
      el("label", { for: "league-name", class: "meta" }, L.yourName),
      name,
      el("button", { class: "btn", type: "submit" }, L.join),
    );
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const error = await join(store, partyId, name.value.trim());
      if (error) {
        status.textContent = error;
        return;
      }
      track("league_join");
      await sendScore(store, partyId, date);
      showParty(partyId);
    });
    parts.push(form);
  }

  root.replaceChildren(...parts, status, list);
  await refresh();
}

if (id && ID_PATTERN.test(id)) showParty(id);
else showStart();
