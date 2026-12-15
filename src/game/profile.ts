import { DICT, currentLang } from "../i18n/dict";
import { AVATARS, icon, isAvatar } from "./icons";
import { bestDay, calibration } from "./stats";
import { loadStore, saveStore } from "./storage";
import { el } from "./ui";

const root = document.getElementById("profile");
if (root) render(root);

function render(box: HTMLElement): void {
  const P = DICT[currentLang()].profile;
  const store = loadStore();
  let avatar = isAvatar(store.profile?.avatar) ? store.profile.avatar : AVATARS[0];

  const name = el("input", { id: "profile-name", type: "text", maxlength: "20", autocomplete: "nickname" }) as HTMLInputElement;
  name.value = store.profile?.name ?? "";
  name.placeholder = P.defaultName;

  const group = el("div", { class: "avatars", role: "radiogroup", "aria-label": P.avatarLabel });
  const buttons = AVATARS.map((a) => {
    const b = el("button", { class: "avatar", type: "button", role: "radio", "aria-label": P.avatars[a], title: P.avatars[a] });
    b.innerHTML = icon(a, 28);
    b.setAttribute("aria-checked", String(a === avatar));
    b.addEventListener("click", () => {
      avatar = a;
      buttons.forEach((x, i) => x.setAttribute("aria-checked", String(AVATARS[i] === a)));
    });
    group.append(b);
    return b;
  });

  const status = el("span", { class: "meta", role: "status" });
  const save = el("button", { class: "btn", type: "button" }, P.save);
  save.addEventListener("click", () => {
    store.profile = { name: name.value.trim().slice(0, 20), avatar };
    saveStore(store);
    status.textContent = P.saved;
  });

  const today = new Date().toISOString().slice(0, 10);
  const cal = calibration(store.records, today);
  const best = bestDay(store.records);
  const days = new Set(store.records.map((r) => r.date)).size;
  const stat = (label: string, value: string) => el("div", { class: "stat" }, el("span", { class: "meta" }, label), el("b", {}, value));

  box.replaceChildren(
    el("label", { for: "profile-name", class: "meta" }, P.nameLabel),
    name,
    el("p", { class: "meta" }, P.avatarLabel),
    group,
    el("div", { class: "actions" }, save, status),
    el("h2", {}, P.statsTitle),
    el("div", { class: "stats" },
      stat(P.streak, `${store.streak.count} ${P.days}`),
      stat(P.played, String(days)),
      stat(P.best, best ? `${best.points}` : P.none),
      stat(P.rate, cal.n ? `${cal.hits}/${cal.n}` : P.none),
    ),
    el("p", { class: "meta" }, P.note),
  );
}
