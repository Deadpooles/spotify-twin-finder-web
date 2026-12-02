import { apiBase } from "./config.mjs";
export const apiOrigin = apiBase.replace(/\/$/, "");
export let lang =
  localStorage.getItem("tf-language") ||
  (navigator.language.startsWith("ru") ? "ru" : "en");
export const t = (en, ru) => (lang === "ru" ? ru : en);
export function flipLang() {
  lang = lang === "ru" ? "en" : "ru";
  localStorage.setItem("tf-language", lang);
}
export const esc = (value) =>
  String(value ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const paths = {
  search: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 4 4"/>',
  user: '<circle cx="12" cy="8" r="3.5"/><path d="M4.5 21a7.5 7.5 0 0 1 15 0"/>',
  globe:
    '<circle cx="12" cy="12" r="9"/><ellipse cx="12" cy="12" rx="4" ry="9"/><path d="M3 12h18"/>',
  tune: '<path d="M3 7h8m5 0h5M3 17h3m5 0h10"/><circle cx="13.5" cy="7" r="2.5"/><circle cx="8.5" cy="17" r="2.5"/>',
  disc: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="2"/><path d="M6 12a6 6 0 0 1 6-6"/>',
  music:
    '<path d="M9 17V5l11-2v12M9 8l11-2"/><ellipse cx="6" cy="18" rx="3" ry="2"/><ellipse cx="17" cy="16" rx="3" ry="2"/>',
  pin: '<path d="M19 10c0 5-7 11-7 11S5 15 5 10a7 7 0 1 1 14 0Z"/><circle cx="12" cy="10" r="2.3"/>',
  inbox: '<path d="m3 15 3-10h12l3 10v4H3z"/><path d="M3 15h5l2 2h4l2-2h5"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
  check: '<path d="m4 12 5 5L20 6"/>',
  lock: '<rect x="4" y="10" width="16" height="11" rx="3"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/>',
};
export const icon = (name) =>
  '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
  paths[name] +
  "</svg>";
export async function api(
  endpoint,
  body,
  method = body === undefined ? "GET" : "POST",
) {
  const token = sessionStorage.getItem("tf-token");
  const res = await fetch(apiOrigin + "/api/" + endpoint, {
    method,
    credentials: "include",
    headers: {
      ...(body === undefined ? {} : { "Content-Type": "application/json" }),
      ...(token ? { Authorization: "Bearer " + token } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok)
    throw Object.assign(
      new Error(
        data.message ||
          t("Could not complete the request.", "Не удалось выполнить запрос."),
      ),
      { status: res.status, code: data.error },
    );
  return data;
}
export const $ = (selector, root = document) => root.querySelector(selector);
export function notify(message) {
  const el = $("#notice");
  el.textContent = message;
  el.classList.add("visible");
  const modal = $("#modal");
  if (modal.open) {
    let status = modal.querySelector(".dialog-status");
    if (!status) {
      status = document.createElement("p");
      status.className = "dialog-status";
      status.setAttribute("role", "status");
      $("#modal-inner").append(status);
    }
    status.textContent = message;
  }
  clearTimeout(notify.timer);
  notify.timer = setTimeout(() => el.classList.remove("visible"), 5500);
}
export function dialog(title, content) {
  const modal = $("#modal");
  $("#modal-inner").innerHTML =
    '<div class="dialog-heading"><h2>' +
    esc(title) +
    '</h2><button class="icon-button dismiss" aria-label="' +
    t("Close", "Закрыть") +
    '">' +
    icon("close") +
    "</button></div>" +
    content;
  $(".dismiss", modal).onclick = () => modal.close();
  if (!modal.open) modal.showModal();
  return modal;
}
export function guard(fn) {
  return async (ev) => {
    ev?.preventDefault();
    const btn =
      ev?.submitter ??
      (ev?.currentTarget?.tagName === "BUTTON" ? ev.currentTarget : null);
    if (btn) btn.disabled = true;
    try {
      await fn(ev);
    } catch (e) {
      notify(e.message || t("Service unavailable", "Сервис недоступен"));
    } finally {
      if (btn) btn.disabled = false;
    }
  };
}
export function confirmAction(title, message, action) {
  return new Promise((resolve) => {
    const modal = dialog(
      title,
      "<p>" +
        esc(message) +
        '</p><div class="actions"><button class="btn" id="yes">' +
        esc(action) +
        '</button><button class="outline" id="cancel">' +
        t("Cancel", "Отмена") +
        "</button></div>",
    );
    let choice = false;
    modal.addEventListener("close", () => resolve(choice), { once: true });
    $("#yes").onclick = () => {
      choice = true;
      modal.close();
    };
    $("#cancel").onclick = () => modal.close();
  });
}
