import { lang, t, esc, icon } from "./ui.mjs";
const labels = {
  country: ["Country", "Страна"],
  city: ["City", "Город"],
  age: ["Age in 2026", "Возраст в 2026 году"],
  ageMin: ["Minimum age", "Возраст от"],
  ageMax: ["Maximum age", "Возраст до"],
  zodiac: ["Star sign", "Знак зодиака"],
  joined: ["Joined Spotify", "Дата регистрации в Spotify"],
  time: ["Listening time", "Время прослушивания"],
  artists: ["Artists on the card", "Артисты на карточке"],
  topArtists: ["Top artists", "Топ исполнителей"],
  topTracks: ["Top tracks", "Топ треков"],
  favorites: ["Favorites", "Фавориты"],
  gift: ["Gift track", "Трек-подарок"],
  genre: ["Shared genre", "Общий жанр"],
  song: ["Shared song", "Общая песня"],
};
export const nameOf = (k) => (labels[k] ? t(...labels[k]) : k);
const signs =
  "aries taurus gemini cancer leo virgo libra scorpio sagittarius capricorn aquarius pisces".split(
    " ",
  );
const signRu =
  "Овен Телец Близнецы Рак Лев Дева Весы Скорпион Стрелец Козерог Водолей Рыбы".split(
    " ",
  );
const periods = ["morning", "afternoon", "evening", "night"];
export const labelVal = (key, v) => {
  if (key === "country" && v)
    try {
      return new Intl.DisplayNames(lang, { type: "region" }).of(v);
    } catch {}
  if (key === "zodiac") return t(cap(v), signRu[signs.indexOf(v)] || v);
  if (key === "time")
    return t(
      cap(v),
      ["Утро", "День", "Вечер", "Ночь"][periods.indexOf(v)] || v,
    );
  return Array.isArray(v) ? v.join(" · ") : String(v ?? "");
};
const cap = (v) => (v || "").charAt(0).toUpperCase() + (v || "").slice(1);
const countryCodes =
  "AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG UM US UY UZ VA VC VE VG VI VN VU WF WS XK YE YT ZA ZM ZW".split(
    " ",
  );
const listFields = ["artists", "topArtists", "topTracks", "favorites"];
const placeholder = (k) =>
  ({
    city: t("e.g. Porto", "Например, Порту"),
    artists: t("Artist, artist", "Артист, артист"),
    joined: "2016 / 2016-05",
    genre: t("e.g. Indie pop", "Например, инди-поп"),
    topTracks: t(
      "Artist — track, artist — track",
      "Артист — трек, артист — трек",
    ),
    gift: t(
      "Artist — track or Spotify link",
      "Артист — трек или Spotify-ссылка",
    ),
    song: t("Artist — track", "Артист — трек"),
    favorites: t("Separate entries with commas", "Через запятую"),
    topArtists: t("Separate artists with commas", "Артисты через запятую"),
  })[k] || "";
const primaryIcons = { country: "globe", city: "pin", artists: "music" };
function field(k, data) {
  const val = data[k] ?? "";
  if (listFields.includes(k)) {
    const example =
      k === "topTracks"
        ? t(
            "Artist — track, one per line",
            "Артист — трек, по одному на строку",
          )
        : t("One per line", "По одному на строку");
    return (
      '<label class="field"><span>' +
      (primaryIcons[k] ? icon(primaryIcons[k]) : "") +
      esc(nameOf(k)) +
      '</span><textarea rows="1" data-key="' +
      k +
      '" maxlength="16000" placeholder="' +
      esc(example) +
      '">' +
      esc(Array.isArray(val) ? val.join("\n") : val) +
      "</textarea></label>"
    );
  }
  const options =
    k === "country"
      ? countryCodes
          .slice()
          .sort((a, b) =>
            labelVal("country", a).localeCompare(labelVal("country", b), lang),
          )
      : k === "time"
        ? periods
        : k === "zodiac"
          ? signs
          : null;
  const input = options
    ? '<select data-key="' +
      k +
      '"><option value="">' +
      (k === "country"
        ? t("Select a country", "Выберите страну")
        : t("Select", "Выберите")) +
      "</option>" +
      options
        .map(
          (v) =>
            '<option value="' +
            v +
            '" ' +
            (val === v ? "selected" : "") +
            ">" +
            esc(labelVal(k, v)) +
            "</option>",
        )
        .join("") +
      "</select>"
    : '<input data-key="' +
      k +
      '" ' +
      (k.startsWith("age")
        ? 'type="number" min="18" max="120"'
        : 'type="text" maxlength="' +
          (listFields.includes(k) ? 3000 : 180) +
          '"') +
      ' value="' +
      esc(Array.isArray(val) ? val.join(", ") : val) +
      '" placeholder="' +
      esc(placeholder(k)) +
      '">';
  return (
    '<label class="field"><span>' +
    (primaryIcons[k] ? icon(primaryIcons[k]) : "") +
    esc(nameOf(k)) +
    "</span>" +
    input +
    "</label>"
  );
}
export function fields(data = {}, kind = "wanted", compact = false) {
  const basic = ["country", "city", "artists"];
  const extra = [
    "age",
    ...(kind === "wanted" ? ["ageMin", "ageMax"] : []),
    "zodiac",
    "joined",
    "time",
    "favorites",
    "topArtists",
    "topTracks",
    ...(kind === "wanted" ? ["gift"] : []),
    "genre",
    "song",
  ];
  const html = (keys) =>
    '<div class="field-grid">' +
    keys.map((k) => field(k, data)).join("") +
    "</div>";
  const more =
    html(extra) +
    '<label class="check"><input type="checkbox" data-approx ' +
    (data.cityApproximate ? "checked" : "") +
    ">" +
    t("City is approximate", "Город указан приблизительно") +
    "</label>";
  return (
    '<div class="card-fields">' +
    html(basic) +
    (compact
      ? '<details class="more" ' +
        (extra.some((k) => data[k]) ? "open" : "") +
        "><summary>" +
        icon("tune") +
        t("More filters", "Все фильтры") +
        "</summary>" +
        more +
        "</details>"
      : more) +
    "</div>"
  );
}
export function readFields(root) {
  const card = {};
  root.querySelectorAll("[data-key]").forEach((el) => {
    const value = el.value.trim(),
      key = el.dataset.key;
    if (value)
      card[key] = listFields.includes(key)
        ? value
            .split(/\r?\n/)
            .map((s) => s.trim())
            .filter(Boolean)
        : key.startsWith("age")
          ? Number(value)
          : value;
  });
  if (root.querySelector("[data-approx]")?.checked) card.cityApproximate = true;
  return card;
}
