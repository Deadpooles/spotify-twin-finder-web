export const FIELD_NAMES = Object.freeze([
  'country', 'city', 'age', 'zodiac', 'joined', 'time', 'artists', 'topArtists',
  'topTracks', 'favorites', 'gift', 'genre', 'song',
]);

const zodiac = new Set([
  'aries', 'taurus', 'gemini', 'cancer', 'leo', 'virgo', 'libra', 'scorpio',
  'sagittarius', 'capricorn', 'aquarius', 'pisces',
]);
const time = new Set(['morning', 'afternoon', 'evening', 'night']);
const countryNames = new Intl.DisplayNames('en', { type: 'region', fallback: 'none' });
const cityAliases = new Map([
  ['AT:wien', 'vienna'], ['AT:вена', 'vienna'], ['DE:münchen', 'munich'],
  ['DE:мюнхен', 'munich'], ['UA:киев', 'kyiv'], ['UA:київ', 'kyiv'], ['UA:kiev', 'kyiv'],
]);

function bad(field) {
  return Object.assign(new Error(`Некорректное поле: ${field}`), { status: 400 });
}

export function textKey(value) {
  return value.normalize('NFKC').toLowerCase()
    .replace(/[’‘ʼ]/gu, "'").replace(/[‐‑‒–—−]/gu, '-')
    .replace(/\s+/gu, ' ').trim().replace(/ß/gu, 'ss').replace(/ς/gu, 'σ');
}

export function cityKey(value, country) {
  const key = textKey(value);
  if (country) return cityAliases.get(`${country}:${key}`) ?? key;
  for (const [alias, canonical] of cityAliases) {
    if (alias.slice(3) === key) return canonical;
  }
  return key;
}

const spotifyId = /^(artist|track):([0-9A-Za-z]{22})$/;
const spotifyLink = /^https:\/\/open\.spotify\.com\/(?:intl-[a-zA-Z-]+\/)?(artist|track)\/([0-9A-Za-z]{22})(?:[/?#].*)?$/;

export function musicKey(value, type) {
  const spotify = value.startsWith('spotify:') ? spotifyId.exec(value.slice(8)) : spotifyLink.exec(value);
  if (spotify) return !type || type === spotify[1] ? `${spotify[1]}:${spotify[2]}` : undefined;
  if (/^(?:https?:\/\/|spotify:)/i.test(value)) return undefined;
  if (type === 'track') {
    const parts = value.split(/\s+[-‐‑‒–—−]\s+/u);
    if (parts.length < 2 || parts.some(part => !textKey(part))) return undefined;
    return `text:${textKey(parts.join(' - '))}`;
  }
  return `text:${textKey(value)}`;
}

function string(value, field, max = 180) {
  if (typeof value !== 'string' || value.length > max || /[\p{Cc}\p{Cf}]/u.test(value)) throw bad(field);
  return value.trim().replace(/\s+/gu, ' ');
}

function item(value, field, type) {
  const label = string(value, field);
  const key = label && musicKey(label, type);
  if (!key) throw bad(field);
  return key.startsWith('text:') ? label : `spotify:${key}`;
}

function normalizeList(value, field, limit, type) {
  if (!Array.isArray(value) || value.length > limit) throw bad(field);
  const entries = new Map();
  for (const raw of value) {
    const label = item(raw, field, type);
    entries.set(musicKey(label, type), label);
  }
  if (field === 'artists' && entries.size !== value.length) throw bad(field);
  return [...entries.values()];
}

export function dateInterval(value) {
  const match = /^(\d{4})(?:-(\d{2})(?:-(\d{2}))?)?$/.exec(value);
  if (!match) return undefined;
  const year = Number(match[1]);
  const month = Number(match[2] ?? 1);
  const day = Number(match[3] ?? 1);
  if (year < 2006 || year > 2099 || month < 1 || month > 12 || day < 1 || day > 31) return undefined;
  const start = Date.UTC(year, month - 1, day);
  if (new Date(start).getUTCDate() !== day) return undefined;
  const end = match[3] ? Date.UTC(year, month - 1, day + 1)
    : match[2] ? Date.UTC(year, month, 1) : Date.UTC(year + 1, 0, 1);
  return [start, end];
}

function normalizedAge(raw, field) {
  const age = typeof raw === 'string' && /^\d{2,3}$/.test(raw) ? Number(raw) : raw;
  if (!Number.isInteger(age) || age < 18 || age > 120) throw bad(field);
  return age;
}

// Every positive comparison has at least one key in common. These keys only
// select candidates. Exact requirements and scoring run on the original fields.
export function cardMatchKeys(card, kind) {
  const keys = new Set();
  if (card.country) keys.add(`country:${card.country}`);
  if (card.city) {
    keys.add(`city:${cityKey(card.city, card.country)}`);
    keys.add(`city:${cityKey(card.city)}`);
    keys.add(`city:${textKey(card.city)}`);
  }
  if (card.age) {
    keys.add(`age:${card.age}`);
    if (kind === 'wanted') {
      keys.add(`age:${card.age - 1}`);
      keys.add(`age:${card.age + 1}`);
    }
  }
  if (kind === 'wanted' && (card.ageMin || card.ageMax)) {
    for (let age = card.ageMin ?? 18; age <= (card.ageMax ?? 120); age++) keys.add(`age:${age}`);
  }
  if (card.joined) keys.add(`joined:${card.joined.slice(0, 4)}`);
  for (const field of ['zodiac', 'time', 'genre']) {
    if (card[field]) keys.add(`${field}:${textKey(card[field])}`);
  }
  for (const [field, type] of [['artists', 'artist'], ['topArtists', 'artist'], ['topTracks', 'track'], ['favorites', undefined]]) {
    for (const label of card[field] ?? []) {
      keys.add(`${field}:${musicKey(label, type)}`);
    }
  }
  if (card.gift && kind === 'wanted') keys.add(`topTracks:${musicKey(card.gift, 'track')}`);
  if (card.song) keys.add(`song:${musicKey(card.song, 'track')}`);
  if (card.song && kind === 'wanted') keys.add(`topTracks:${musicKey(card.song, 'track')}`);
  return [...keys].sort();
}

export function normalizeCard(value, kind = 'own') {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw bad(kind);
  const card = {};
  for (const field of FIELD_NAMES) {
    const raw = value[field];
    if (raw === null || raw === undefined || raw === '') continue;
    switch (field) {
      case 'country': {
        const code = string(raw, field, 8).toUpperCase();
        if (!/^[A-Z]{2}$/.test(code) || code === 'ZZ' || !countryNames.of(code)) throw bad(field);
        card[field] = code;
        break;
      }
      case 'age': {
        card[field] = normalizedAge(raw, field);
        break;
      }
      case 'joined': {
        const date = string(raw, field, 10);
        if (!dateInterval(date)) throw bad(field);
        card[field] = date;
        break;
      }
      case 'zodiac':
      case 'time': {
        const key = textKey(string(raw, field, 30));
        if (!(field === 'zodiac' ? zodiac : time).has(key)) throw bad(field);
        card[field] = key;
        break;
      }
      case 'artists':
      case 'topArtists':
      case 'topTracks':
      case 'favorites': {
        const type = field === 'topTracks' ? 'track' : field === 'favorites' ? undefined : 'artist';
        const limit = field === 'artists' ? 2 : field === 'topTracks' ? 100 : 20;
        const list = normalizeList(raw, field, limit, type);
        if (list.length) card[field] = list;
        break;
      }
      case 'gift':
      case 'song':
        card[field] = item(raw, field, 'track');
        break;
      default: {
        const label = string(raw, field, 100);
        if (label) card[field] = label;
      }
    }
  }
  if (value.artistsRoles !== undefined && value.artistsRoles !== null) {
    const roles = value.artistsRoles;
    if (!Array.isArray(roles) || roles.length !== (card.artists?.length ?? 0)
      || roles.some(role => role !== null && role !== 'core' && role !== 'distinct')
      || new Set(roles.filter(Boolean)).size !== roles.filter(Boolean).length) throw bad('artistsRoles');
    if (roles.some(Boolean)) card.artistsRoles = roles.slice();
  }
  if (card.city && value.cityApproximate === true) card.cityApproximate = true;
  if (kind === 'wanted') {
    for (const bound of ['ageMin', 'ageMax']) {
      if (value[bound] != null && value[bound] !== '') card[bound] = normalizedAge(value[bound], bound);
    }
    if ((card.ageMin || card.ageMax) && (card.age || (card.ageMin ?? 18) > (card.ageMax ?? 120))) throw bad('age');
  }
  card._keys = cardMatchKeys(card, kind);
  return card;
}

export function publicOwn(own) {
  const publicCard = {};
  for (const field of ['country', 'zodiac', 'time', 'artists', 'genre']) {
    if (own[field] !== undefined) publicCard[field] = own[field];
  }
  if (own.age) {
    const bucket = Math.floor(own.age / 5) * 5;
    publicCard.ageBand = `${Math.max(18, bucket)}–${bucket + 4}`;
  }
  if (own.joined) publicCard.joined = own.joined.slice(0, 4);
  return publicCard;
}
