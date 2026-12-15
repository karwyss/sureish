import { DICT, currentLang, langPath } from "../i18n/dict";
import { track } from "./analytics";
import { localDateString, puzzleNumber } from "./daily";
import { SITE } from "../config/site";
import { fetchState, join, partyAction, sendScore, type Member, type PartyGame, type PartySettings, type PartyState, type RoundScore } from "./league-client";
import { pickQuestions } from "./party-pick";
import { playRound } from "./party-round";
import { practicePool } from "./pool";
import type { Question } from "./types";
import { loadStore } from "./storage";
import { el, iconEl } from "./ui";

const root = document.getElementById("league") as HTMLElement;
const lang = currentLang();
const L = DICT[lang].party;
const P = L;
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

function roundTable(members: Member[], scores: RoundScore[]): HTMLElement {
  const done = new Set(scores.map((s) => s.name));
  const rows = [
    ...scores.map((r) => el("tr", {}, el("td", {}, r.name), el("td", { class: "num" }, String(r.score)), el("td", { class: "num" }, `${r.hits}/${r.n}`))),
    ...members.filter((m) => !done.has(m.name)).map((m) => el("tr", { class: "waiting" }, el("td", {}, m.name), el("td", { class: "num", colspan: "2" }, L.playingNow))),
  ];
  return el("table", { class: "league-table" },
    el("thead", {}, el("tr", {}, el("th", { scope: "col" }, L.player), el("th", { scope: "col" }, P.colScore), el("th", { scope: "col" }, P.colInside))),
    el("tbody", {}, ...rows),
  );
}

function settingsSummary(s: PartySettings): string {
  const sec = s.seconds ? P.secUnit(s.seconds) : P.secOff.toLowerCase();
  return P.summary(s.questions, sec, s.hints ? P.hintsOn : P.hintsOff, P.diff[s.difficulty].toLowerCase());
}

function select(id: string, label: string, options: [string, string][], value: string, onChange: (v: string) => void): HTMLElement {
  const sel = el("select", { id }) as HTMLSelectElement;
  for (const [v, text] of options) {
    const o = el("option", { value: v }, text) as HTMLOptionElement;
    if (v === value) o.selected = true;
    sel.append(o);
  }
  sel.addEventListener("change", () => onChange(sel.value));
  return el("div", { class: "field" }, el("label", { for: id, class: "meta" }, label), sel);
}

function codeHeader(partyId: string, status: HTMLElement): Node[] {
  const copyCodeBtn = el("button", { class: "btn quiet", type: "button" }, iconEl("copy"), P.copyCode);
  copyCodeBtn.addEventListener("click", () => copy(showCode(partyId), status, P.copied));
  const linkBtn = el("button", { class: "btn quiet", type: "button" }, iconEl("share"), P.copyLink);
  linkBtn.addEventListener("click", () => copy(P.shareText(showCode(partyId), inviteUrl(partyId)), status, P.copied));
  return [
    el("div", { class: "party-code" }, el("span", { class: "meta" }, P.codeLabel), el("b", { class: "code" }, showCode(partyId))),
    el("div", { class: "actions" }, copyCodeBtn, linkBtn),
  ];
}

function showJoin(partyId: string): void {
  const status = el("p", { role: "status", class: "meta" });
  const name = el("input", { id: "league-name", type: "text", maxlength: "20", autocomplete: "nickname", required: "" }) as HTMLInputElement;
  name.value = store.profile?.name ?? "";
  const form = el("form", { class: "actions" },
    el("label", { for: "league-name", class: "meta" }, P.yourName),
    name,
    el("button", { class: "btn", type: "submit" }, P.join),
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
  root.replaceChildren(...codeHeader(partyId, status), form, status);
}

async function loadRoundQuestions(game: PartyGame): Promise<Question[]> {
  const file = lang === "en" ? "/data/questions.json" : `/data/questions.${lang}.json`;
  const [questions, schedule]: [Question[], string[][]] = await Promise.all([
    fetch(file).then((r) => r.json()),
    fetch("/data/schedule.json").then((r) => r.json()),
  ]);
  const number = date < SITE.launchDate ? 0 : puzzleNumber(SITE.launchDate, date);
  const pool = practicePool(questions, schedule, number);
  return pickQuestions(pool, game.seed, game.settings.questions, game.settings.difficulty);
}

let timerId: number | undefined;

function showParty(partyId: string): void {
  if (timerId !== undefined) window.clearInterval(timerId);
  const found = store.leagues?.[partyId];
  if (!found) return showJoin(partyId);
  const me = found;

  const status = el("p", { role: "status", class: "meta" });
  let state: PartyState | null = null;
  let busy = false;
  let launched = 0;
  let view = "";
  let main = el("div");
  let dynamic: (() => void) | null = null;
  const dailyBox = el("section", {});

  const isHost = () => state?.game.hostName === me.name;

  function build(): void {
    view = "";
    main = el("div");
    root.replaceChildren(...codeHeader(partyId, status), main, status, dailyBox);
  }

  async function sendDaily(): Promise<void> {
    const ok = await sendScore(store, partyId, date);
    status.textContent = ok ? P.sent : P.finishFirst;
    if (ok) await refresh();
  }

  function renderDaily(): void {
    if (!state) return;
    const send = el("button", { class: "btn quiet", type: "button" }, P.send);
    send.addEventListener("click", sendDaily);
    dailyBox.replaceChildren(el("h2", {}, P.dailyTitle), el("div", { class: "actions" }, send), table(state.members));
  }

  function lobbyView(): void {
    const players = el("ul", { class: "party-players" });
    const settingsHost = el("div", { class: "party-settings" });
    main.replaceChildren(el("h2", {}, P.playersTitle), players, settingsHost);
    const current = (): PartySettings => (state as PartyState).game.settings;

    if (isHost()) {
      let draft: PartySettings = { ...current() };
      const save = async (): Promise<void> => {
        const error = await partyAction(store, partyId, { action: "settings", settings: draft });
        status.textContent = error ?? P.settingsSaved;
      };
      const change = (patch: Partial<PartySettings>): void => {
        draft = { ...draft, ...patch };
        void save();
      };
      const start = el("button", { class: "btn", type: "button" }, P.startRound);
      start.addEventListener("click", async () => {
        const error = await partyAction(store, partyId, { action: "start" });
        if (error) status.textContent = error;
        else await refresh();
      });
      settingsHost.append(
        el("h2", {}, P.settingsTitle),
        select("set-q", P.qCount, [3, 5, 8, 10, 12, 15, 20].map((n) => [String(n), String(n)] as [string, string]), String(draft.questions), (v) => change({ questions: Number(v) })),
        select("set-s", P.secLabel, [0, 10, 20, 30, 60].map((n) => [String(n), n ? P.secUnit(n) : P.secOff] as [string, string]), String(draft.seconds), (v) => change({ seconds: Number(v) })),
        select("set-h", P.hintsLabel, [["1", P.on], ["0", P.off]], draft.hints ? "1" : "0", (v) => change({ hints: v === "1" })),
        select("set-d", P.diffLabel, (["easy", "mixed", "hard"] as const).map((d) => [d, P.diff[d]] as [string, string]), draft.difficulty, (v) => change({ difficulty: v as PartySettings["difficulty"] })),
        el("div", { class: "actions" }, start),
      );
      dynamic = () => renderPlayers(players);
    } else {
      const info = el("p", {});
      const wait = el("p", { class: "meta" });
      settingsHost.append(el("h2", {}, P.settingsTitle), info, wait);
      dynamic = () => {
        renderPlayers(players);
        info.textContent = `${P.hostChose}: ${settingsSummary(current())}.`;
        wait.textContent = P.waitingHost(state?.game.hostName ?? null);
      };
    }
  }

  function renderPlayers(list: HTMLElement): void {
    list.replaceChildren(...(state?.members ?? []).map((m) => el("li", {}, m.name, m.name === state?.game.hostName ? el("span", { class: "tag" }, P.hostTag) : "")));
  }

  function resultsView(round: number): void {
    const title = el("h2", {});
    const mine = el("p", {});
    const table = el("div");
    const actions = el("div", { class: "actions" });
    if (isHost()) {
      const again = el("button", { class: "btn", type: "button" }, P.newRound);
      again.addEventListener("click", async () => {
        const error = await partyAction(store, partyId, { action: "lobby" });
        if (error) status.textContent = error;
        else await refresh();
      });
      actions.append(again);
    }
    main.replaceChildren(title, mine, table, actions);
    dynamic = () => {
      const st = state as PartyState;
      title.textContent = P.roundTitle(round);
      const my = st.scores.find((r) => r.name === me.name);
      mine.textContent = my ? P.yourRound(my.score, my.hits, my.n) : "";
      table.replaceChildren(roundTable(st.members, st.scores));
    };
  }

  async function beginRound(game: PartyGame): Promise<void> {
    busy = true;
    launched = game.round;
    const info = el("p", { class: "countdown" });
    main.replaceChildren(el("h2", {}, P.countdown(game.round)), info);
    let questions: Question[] = [];
    try {
      questions = await loadRoundQuestions(game);
    } catch {
      /* handled below */
    }
    if (!questions.length) {
      status.textContent = P.noPool;
      busy = false;
      return;
    }
    for (let n = 3; n >= 1; n--) {
      info.textContent = String(n);
      await new Promise((r) => setTimeout(r, 1000));
    }
    playRound(root, { questions, seconds: game.settings.seconds, hints: game.settings.hints }, async (result) => {
      const error = await partyAction(store, partyId, { action: "submit", round: game.round, ...result });
      busy = false;
      build();
      if (error) status.textContent = error;
      await refresh();
    });
  }

  function render(): void {
    if (!state || busy) return;
    const game = state.game;
    const want = game.status === "lobby" ? "lobby" : `round${game.round}`;
    const submitted = state.scores.some((r) => r.name === me.name);
    if (game.status === "playing" && !submitted && launched !== game.round) {
      void beginRound(game);
      return;
    }
    if (view !== want) {
      view = want;
      if (game.status === "lobby") lobbyView();
      else resultsView(game.round);
    }
    dynamic?.();
    renderDaily();
  }

  async function refresh(): Promise<void> {
    if (busy) return;
    const next = await fetchState(partyId);
    if (!next) {
      status.textContent = P.loadFail;
      return;
    }
    if (busy) return;
    state = next;
    render();
  }

  build();
  void refresh();
  timerId = window.setInterval(() => {
    if (!document.hidden) void refresh();
  }, 2500);
}

if (id && ID_PATTERN.test(id)) showParty(id);
else showStart();
