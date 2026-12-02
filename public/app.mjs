import {
  lang,
  t,
  esc,
  icon,
  api,
  apiOrigin,
  $,
  notify,
  dialog,
  guard,
  flipLang,
  confirmAction,
} from "./ui.mjs";
import { fields, readFields, labelVal, nameOf } from "./form.mjs";

const main = $("#main");
let profile = null,
  features = {},
  position = 0,
  apiReachable = true;
let current = { wanted: {}, mode: "strict" },
  results = null,
  requestSequence = 0,
  runSaved = false;
const year = 2026;
function getDraft() {
  for (const [storage, key] of [[sessionStorage,"tf-return"],[localStorage,"tf-draft"]]) {
    try {
      const draft = JSON.parse(storage.getItem(key));
      if (draft?.expires > Date.now() && draft.year === year) return draft;
      storage.removeItem(key);
    } catch {}
  }
  return null;
}
function clearDraft() {
  localStorage.removeItem("tf-draft");
  sessionStorage.removeItem("tf-return");
}
function saveDraft() {
  sessionStorage.removeItem("tf-return");
  localStorage.setItem(
    "tf-draft",
    JSON.stringify({ ...current, year, expires: Date.now() + 7 * 86400000 }),
  );
}
if (getDraft()) current = getDraft();
function route() {
  return ["profile", "inbox", "how", "privacy"].includes(location.hash.slice(1))
    ? location.hash.slice(1)
    : "search";
}
function navigate(to) {
  if (location.hash === "#" + to) render();
  else location.hash = to;
}
function header() {
  document.documentElement.lang = lang;
  $("#skip").textContent = t("Skip to content", "К содержанию");
  $("#nav").innerHTML = [
    ["search", t("Find a twin", "Поиск")],
    ["how", t("How it works", "Как это работает")],
    ...(profile ? [["inbox", t("Requests", "Запросы")]] : []),
  ]
    .map(
      ([key, title]) =>
        '<a href="#' +
        key +
        '" ' +
        (route() === key ? 'aria-current="page"' : "") +
        ">" +
        title +
        "</a>",
    )
    .join("");
  $("#user").innerHTML =
    icon("user") +
    (profile ? t("My profile", "Мой профиль") : t("Sign in", "Войти"));
  $("#user").onclick = () => (profile ? navigate("profile") : signIn());
  $("#language").textContent = lang === "en" ? "RU" : "EN";
  $("#language").setAttribute(
    "aria-label",
    t("Переключить на русский", "Switch to English"),
  );
  $("#independent").textContent = t(
    "Independent fan project · 18+",
    "Независимый фан-проект · 18+",
  );
  $("#privacy-link").textContent = t("Privacy", "Приватность");
}
$("#language").onclick = () => {
  if ($("#find-form")) capture();
  flipLang();
  render();
};
function capture() {
  const form = $("#find-form");
  if (form)
    current = { wanted: readFields(form), mode: form.elements.mode.value };
}
function hero() {
  return (
    '<section class="hero"><div class="hero-art" role="img" aria-label="' +
    t("Two listeners wearing headphones", "Два слушателя в наушниках") +
    '"></div><div class="hero-copy"><div class="edition"><i></i> SPOTIFY WRAPPED <b>/</b> 2026</div><h1>' +
    t(
      "Find your<br><em>audio twin.</em>",
      "Найди своего<br><em>аудиодвойника.</em>",
    ) +
    "</h1><p>" +
    t(
      "Somewhere out there, someone listens like you. Use the clues on your Wrapped card to find them.",
      "Где-то есть человек, который слушает музыку так же, как ты. Найди его по подсказкам из Wrapped.",
    ) +
    '</p><button class="hero-btn" id="start">' +
    icon("disc") +
    t("Enter my card", "Ввести карточку") +
    "</button></div></section>"
  );
}
function searchPage() {
  main.innerHTML =
    hero() +
    '<section class="search-panel" id="finder"><div class="section-top"><div><div class="section-kicker">' +
    icon("search") +
    t("CARD LOOKUP", "ПОИСК ПО КАРТОЧКЕ") +
    "</div><h2>" +
    t("Who are you looking for?", "Кого ты ищешь?") +
    '</h2><p class="muted">' +
    t(
      "Enter what Wrapped told you about your twin. You can leave fields blank.",
      "Введи то, что Wrapped показал о двойнике. Незнакомые поля можно пропустить.",
    ) +
    '</p></div><span class="year">' +
    icon("disc") +
    'Wrapped 2026</span></div><form id="find-form">' +
    fields(current.wanted, "wanted", true) +
    '<div class="search-actions"><div class="mode"><label><input type="radio" name="mode" value="strict" ' +
    (current.mode === "strict" ? "checked" : "") +
    ">" +
    t("Exact filters", "Точные фильтры") +
    '</label><label><input type="radio" name="mode" value="ranked" ' +
    (current.mode === "ranked" ? "checked" : "") +
    ">" +
    t("Similar cards", "Похожие карточки") +
    '</label></div><button class="btn" type="submit">' +
    icon("search") +
    t("Find my twin", "Найти двойника") +
    '</button></div></form></section><section id="results" aria-live="polite"></section><div class="save-strip"><div class="strip-icon">' +
    icon("inbox") +
    "</div><div><h3>" +
    t("Let your twin find you", "Пусть двойник найдёт тебя") +
    "</h3><p>" +
    t(
      "Save your search and publish your own card when you’re ready.",
      "Сохрани поиск и опубликуй свою карточку, когда захочешь.",
    ) +
    '</p></div><button id="save-search" class="outline">' +
    t("Save search", "Сохранить поиск") +
    "</button></div>" +
    (getDraft()
      ? '<button class="text-btn" id="forget">' +
        t(
          "Remove saved search from this browser",
          "Удалить сохранённый поиск из браузера",
        ) +
        "</button>"
      : "");
  $("#start").onclick = () => {
    $("#finder").scrollIntoView({ behavior: "smooth" });
    $("#find-form select").focus({ preventScroll: true });
  };
  $("#save-search").onclick = guard(async () => {
    capture();
    saveDraft();
    if (profile) navigate("profile");
    else signIn(true);
  });
  if ($("#forget"))
    $("#forget").onclick = () => {
      clearDraft();
      current = { wanted: {}, mode: "strict" };
      results = null;
      render();
    };
  $("#find-form").onsubmit = guard(async () => {
    capture();
    if (!Object.keys(current.wanted).length) {
      notify(t("Enter at least one clue.", "Введи хотя бы одну подсказку."));
      return;
    }
    const seq = ++requestSequence;
    results = null;
    $("#results").textContent = t("Searching…", "Ищем…");
    try {
      const data = await api("search", { year, ...current });
      if (seq !== requestSequence || route() !== "search") return;
      results = data.items;
      showResults();
      $("#results").scrollIntoView({ behavior: "smooth", block: "nearest" });
    } catch (e) {
      if ($("#results")) $("#results").textContent = e.message;
      throw e;
    }
  });
  showResults();
  if (runSaved) {
    runSaved = false;
    $("#find-form").requestSubmit();
  }
}
function showResults() {
  const holder = $("#results");
  if (!holder || results === null) return;
  if (!results.length) {
    const suggestion =
      current.mode === "strict"
        ? t(
            "Try fewer filters or switch to similar cards.",
            "Попробуй убрать один из фильтров или выбрать похожие карточки.",
          )
        : t(
            "Save the search to check for new cards later.",
            "Сохрани поиск и вернись, когда появятся новые карточки.",
          );
    holder.innerHTML =
      '<div class="empty"><div class="strip-icon">' +
      icon("search") +
      "</div><h3>" +
      t("No matching cards yet", "Совпадений пока нет") +
      "</h3><p>" +
      suggestion +
      "</p></div>";
    return;
  }
  holder.innerHTML =
    '<div class="result-head"><h2>' +
    t("Possible twins", "Возможные двойники") +
    '</h2></div><div class="card-list">' +
    results
      .map((r, i) => {
        const clues = Object.entries(r.own).map(([k, v]) =>
          esc(
            (k === "ageBand" ? nameOf("age") : nameOf(k)) +
              " · " +
              labelVal(k, v),
          ),
        );
        const summary = [
          labelVal("country", r.own.country || ""),
          r.own.ageBand,
          r.own.artists?.join(" · "),
        ]
          .filter(Boolean)
          .join(" · ");
        const reasons = (r.reasons || []).map(nameOf).join(", ");
        const controls = profile
          ? '<div class="actions"><button type="button" class="text-btn" data-report="' +
            i +
            '">' +
            t("Report", "Пожаловаться") +
            '</button><button type="button" class="text-btn" data-block="' +
            i +
            '">' +
            t("Block", "Заблокировать") +
            "</button></div>"
          : "";
        return (
          '<article class="result item"><div class="avatar">' +
          icon("disc") +
          '</div><div class="result-copy"><h3>' +
          esc(r.alias) +
          "</h3><p>" +
          esc(summary) +
          "</p>" +
          (reasons
            ? "<small>" +
              esc(t("Matching clues: ", "Совпало: ") + reasons) +
              "</small>"
            : "") +
          (r.reverse
            ? '<span class="pill">' +
              t(
                "Clues match in both directions",
                "Есть признаки взаимного совпадения",
              ) +
              "</span>"
            : "") +
          "<details><summary>" +
          t("Card details", "Подробнее") +
          "</summary><ul>" +
          clues.map((text) => "<li>" + text + "</li>").join("") +
          "</ul>" +
          controls +
          '</details></div><button class="outline" data-exchange="' +
          i +
          '">' +
          t("Exchange contacts", "Обмен контактами") +
          "</button></article>"
        );
      })
      .join("") +
    "</div>";
  holder.querySelectorAll("[data-report]").forEach(
    (btn) =>
      (btn.onclick = guard(async () => {
        await (
          await import("./exchanges.mjs")
        ).reportCandidate(results[Number(btn.dataset.report)]);
      })),
  );
  holder.querySelectorAll("[data-block]").forEach(
    (btn) =>
      (btn.onclick = guard(async () => {
        const index = Number(btn.dataset.block);
        if (
          await (await import("./exchanges.mjs")).blockCandidate(results[index])
        ) {
          results.splice(index, 1);
          showResults();
        }
      })),
  );
  holder.querySelectorAll("[data-exchange]").forEach(
    (btn) =>
      (btn.onclick = guard(async () => {
        if (!profile) {
          signIn();
          return;
        }
        if (!profile.published) {
          notify(
            t(
              "Publish your own card to send a request.",
              "Опубликуй свою карточку, чтобы отправить запрос.",
            ),
          );
          navigate("profile");
          return;
        }
        await (
          await import("./exchanges.mjs")
        ).requestExchange(results[Number(btn.dataset.exchange)], profile);
      })),
  );
}
async function signIn(saved = false) {
  const google = features.google;
  const body =
    (saved
      ? "<p>" +
        t(
          "Your search is saved in this browser for seven days. Sign in to keep it on your profile.",
          "Поиск сохранён в этом браузере на семь дней. Войди, чтобы перенести его в профиль.",
        ) +
        "</p>"
      : "<p>" +
        t(
          "Keep your cards and manage contact requests.",
          "Сохраняй карточки и управляй запросами на обмен контактами.",
        ) +
        "</p>") +
    (google
      ? '<a class="outline block" id="google" href="' +
        esc(apiOrigin + "/api/auth/google") +
        '">Google</a><div class="divider">' +
        t("or", "или") +
        "</div>"
      : "") +
    '<form id="email-form"><label class="field"><span>Email</span><input type="email" name="email" autocomplete="email" placeholder="you@example.com" required></label><button class="btn block">' +
    t("Email me a sign-in link", "Получить ссылку для входа") +
    "</button></form>";
  const modal = dialog(t("Sign in", "Вход"), body);
  const preserveFormDuringLogin = () => {
    if (saved || !$("#find-form")) return;
    capture();
    if(Object.keys(current.wanted).length) sessionStorage.setItem("tf-return",JSON.stringify({...current,year,expires:Date.now()+20*60000}));
  };
  if($("#google")) $("#google").onclick = preserveFormDuringLogin;
  $("#email-form").onsubmit = guard(async (ev) => {
    preserveFormDuringLogin();
    const email = ev.currentTarget.elements.email.value.trim();
    await api("auth/email", { email });
    dialog(
      t("Check your email", "Проверь почту"),
      "<p>" +
        t(
          "Open the sign-in link sent to ",
          "Открой ссылку для входа, отправленную на ",
        ) +
        esc(email) +
        ".</p>" +
        (features.localMail
          ? '<button class="outline" id="local-mail">' +
            t("Open local test mailbox", "Открыть локальную тестовую почту") +
            "</button>"
          : ""),
    );
    if ($("#local-mail"))
      $("#local-mail").onclick = guard(async () => {
        const { messages } = await api("dev/mail");
        const message = messages.find(
          (x) => x.to === email && x.text.includes("/api/auth/verify"),
        );
        const link = message?.text.match(/https?:\/\/[^\s]+/)?.[0];
        if (!link || new URL(link).origin !== location.origin)
          throw Error(
            t("No local message found", "Локальное письмо не найдено"),
          );
        modal.close();
        location.assign(link);
      });
  });
}
function help() {
  main.innerHTML =
    '<div class="page-head"><div class="section-kicker">' +
    icon("disc") +
    " WRAPPED 2026</div><h1>" +
    t("How it works", "Как это работает") +
    '</h1></div><section class="surface prose"><h2>' +
    t("Start with your Wrapped card", "Начни с карточки Wrapped") +
    "</h2><p>" +
    t(
      "Copy the clues Spotify gave you about your Audio Twin. Search published cards by country, city, artists, music and listening habits. Exact filters require every clue you enter. Similar cards can match part of your search.",
      "Перенеси подсказки, которые Spotify показал о двойнике. В точном поиске должны совпасть все введённые фильтры. Для частичных совпадений выбери «Похожие карточки».",
    ) +
    "</p><h2>" +
    t("Add your side of the story", "Добавь сведения о себе") +
    "</h2><p>" +
    t(
      "Sign in with email or Google. Keep the clues about your twin separate from your own card, then choose what to publish. A result is a possible match, not a verified Spotify pairing.",
      "Войди через email или Google. Сохрани подсказки о двойнике отдельно от данных о себе и выбери, что публиковать. Совпадение на сайте не подтверждает, что Spotify связал именно эту пару.",
    ) +
    "</p><h2>" +
    t("Meet on your own terms", "Выбери удобный способ связи") +
    "</h2><p>" +
    t(
      "Send a request with one contact method. Once both people agree, each can see the other’s selected contact and continue elsewhere.",
      "Отправь запрос и укажи один способ связи. Когда оба участника согласятся, каждый увидит выбранный другим контакт и сможет продолжить общение вне сайта.",
    ) +
    '</p><a class="btn" href="#search">' +
    t("Find a twin", "Начать поиск") +
    "</a></section>";
}
function privacy() {
  main.innerHTML =
    '<div class="page-head"><h1>' +
    t("Your privacy", "Приватность") +
    '</h1></div><article class="surface prose"><h2>' +
    t("Choose what you share", "Ты решаешь, чем делиться") +
    "</h2><p>" +
    t(
      "Your login email, private search, and contact details are kept apart from search results. Publishing allows your selected clues to be used in searches. Someone who already knows your clues may recognize you. Use a nickname.",
      "Email входа, частные условия поиска и способы связи хранятся отдельно от выдачи. Публикация позволяет искать по указанным признакам. Если кто-то их знает, он может тебя узнать. Используй псевдоним.",
    ) +
    "</p><p>" +
    t(
      "Opt in separately to two-way matching and notifications. You can hide your card, block a participant, remove a contact or delete your profile. After contact exchange, the other participant may have saved a copy.",
      "Двусторонний подбор и уведомления включаются отдельно. В кабинете можно скрыть карточку, заблокировать участника, удалить контакт или профиль. После обмена участник мог сохранить копию контакта.",
    ) +
    "</p><p>" +
    t(
      "A saved guest search stays in this browser for up to seven days. Clear it below the search form. The site is intended for adults.",
      "Сохранённый гостевой поиск доступен в этом браузере до семи дней. Его можно удалить под формой поиска. Сервис предназначен для совершеннолетних.",
    ) +
    "</p></article>";
}
async function loadProfile() {
  try {
    profile = await api("profile?year=2026");
    apiReachable = true;
  } catch (e) {
    profile = null;
    if (e.status === 401) {
      sessionStorage.removeItem("tf-token");
      apiReachable = true;
    } else {
      apiReachable = false;
    }
  }
}
async function render() {
  const generation = ++position;
  header();
  const section = route();
  if (section === "search") return searchPage();
  if (section === "how") return help();
  if (section === "privacy") return privacy();
  if (!profile) {
    main.innerHTML =
      '<div class="page-head"><h1>' +
      t("Your account", "Личный кабинет") +
      '</h1></div><div class="surface"><p>' +
      t(
        "Sign in to open your private profile.",
        "Войди, чтобы открыть личный кабинет.",
      ) +
      '</p><button class="btn" id="login">' +
      t("Sign in", "Войти") +
      "</button></div>";
    $("#login").onclick = () => signIn();
    return;
  }
  try {
    if (section === "profile") {
      const mod = await import("./profile.mjs");
      if (generation !== position) return;
      await mod.renderProfile(main, profile, {
        getDraft,
        clearDraft,
        search: (wanted) => {
          current = { wanted, mode: "strict" };
          results = null;
          runSaved = true;
          navigate("search");
        },
        refresh: async () => {
          await loadProfile();
          await render();
        },
        signOut: async () => {
          await api("auth/logout", {});
          sessionStorage.removeItem("tf-token");
          profile = null;
          results = null;
          current = getDraft() || { wanted: {}, mode: "strict" };
          navigate("search");
        },
      });
    } else {
      const mod = await import("./exchanges.mjs");
      if (generation !== position) return;
      await mod.renderExchanges(main, profile);
    }
  } catch (e) {
    notify(e.message);
  }
}
window.addEventListener("hashchange", () => {
  if ($("#find-form")) capture();
  render();
  window.scrollTo(0, 0);
});
async function boot() {
  const hash = new URLSearchParams(location.hash.slice(1)),
    authCode = hash.get("auth");
  if (authCode) {
    history.replaceState(null, "", location.pathname + "#profile");
    try {
      const exchange = await fetch(apiOrigin + "/api/auth/handoff", {
        method: "POST",
        credentials: "omit",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: authCode }),
      });
      if (!exchange.ok)
        throw Error(
          t(
            "This sign-in has expired. Request a new link.",
            "Время входа истекло. Запроси новую ссылку.",
          ),
        );
      const { token } = await exchange.json();
      const headers = { Authorization: "Bearer " + token };
      const identity = await fetch(apiOrigin + "/api/auth/me", {
        headers,
        credentials: "omit",
      });
      const { user } = await identity.json();
      if (!user?.email)
        throw Error(
          t("Could not confirm identity.", "Не удалось подтвердить аккаунт."),
        );
      const proceed = await confirmAction(
        t("Confirm your account", "Подтверди аккаунт"),
        t("Continue as ", "Продолжить как ") + user.email + "?",
        t("Continue", "Продолжить"),
      );
      if (proceed) sessionStorage.setItem("tf-token", token);
      else
        await fetch(apiOrigin + "/api/auth/logout", {
          method: "POST",
          headers,
          credentials: "omit",
        });
    } catch (e) {
      notify(e.message);
    }
  }
  const err = new URLSearchParams(location.search).get("authError");
  if (err) {
    history.replaceState(null, "", location.pathname + "#profile");
    notify(
      t(
        "Sign-in was not completed. Try your original sign-in method.",
        "Вход не завершён. Попробуй свой основной способ входа.",
      ),
    );
  }
  if (route() === "search") searchPage();
  header();
  await Promise.all([
    loadProfile(),
    api("features")
      .then((f) => (features = f))
      .catch(() => {}),
  ]);
  if (!apiReachable)
    notify(
      t(
        "The search service is currently unavailable.",
        "Поисковый сервис сейчас недоступен.",
      ),
    );
  if (route() === "search") header();
  else await render();
}
boot();
