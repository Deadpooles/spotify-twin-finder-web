import { $, api, apiOrigin, confirmAction, dialog, esc, guard, icon, notify, t } from './ui.mjs';
import { fields, labelVal, nameOf, readFields } from './form.mjs';
import { publicOwn } from './shared/fields.mjs';

const checked = (value) => value ? 'checked' : '';
const visibleFields = [
  'country', 'city', 'age', 'ageBand', 'ageMin', 'ageMax', 'zodiac', 'joined', 'time',
  'artists', 'favorites', 'topArtists', 'topTracks', 'gift', 'genre', 'song',
];

function summary(data) {
  const entries = visibleFields.filter((key) => data[key] !== undefined && data[key] !== '');
  if (!entries.length) return '<p class="muted">' + t('No details yet.', 'Пока без данных.') + '</p>';
  return '<dl class="card-list">' + entries.map((key) =>
    `<div class="item"><dt>${esc(nameOf(key === 'ageBand' ? 'age' : key))}</dt><dd>${esc(labelVal(key, data[key]))}</dd></div>`,
  ).join('') + '</dl>';
}

function confirmPreview(details, year) {
  const publicCard = publicOwn(details.own);
  const filterFields = Object.fromEntries(visibleFields
    .filter((key) => Object.hasOwn(details.own, key) && details.own[key] !== publicCard[key])
    .map((key) => [key, details.own[key]]));
  const modal = dialog(t('Preview publication', 'Предпросмотр публикации'), `
    <p class="muted">${t('Visible in search', 'Видно в выдаче')}</p>
    <h3>${esc(details.alias || t('Public name', 'Имя для карточки'))} · ${esc(year)}</h3>
    ${summary(publicCard)}
    ${Object.keys(filterFields).length ? `
      <h3>${t('Used by search filters', 'Используется для сопоставления')}</h3>
      ${summary(filterFields)}
    ` : ''}
    <p class="muted">${details.reverseConsent
    ? t('Your private criteria may contribute to an aggregate matching signal.', 'Ваши частные условия могут учитываться в агрегированном сигнале совпадения.')
    : t('Your private criteria stay in your profile.', 'Частные условия сохраняются в кабинете.')}</p>
    <div class="actions">
      <button class="btn" type="button" data-publish-confirm>${t('Publish', 'Опубликовать')}</button>
      <button class="outline" type="button" data-publish-cancel>${t('Back to editing', 'К редактированию')}</button>
    </div>
  `);
  return new Promise((resolve) => {
    let confirmed = false;
    modal.addEventListener('close', () => resolve(confirmed), { once: true });
    $('[data-publish-confirm]', modal).onclick = () => {
      confirmed = true;
      modal.close();
    };
    $('[data-publish-cancel]', modal).onclick = () => modal.close();
  });
}

export async function renderProfile(root, profile, hooks) {
  const draft = hooks.getDraft();
  const guestCriteria = draft?.wanted;
  const offerImport = guestCriteria && Object.keys(guestCriteria).length > 0;
  let current = profile;
  let busy = false;
  const statusText = {
    published: t('Published', 'Опубликовано'),
    hidden: t('Hidden', 'Скрыто'),
    draft: t('Draft', 'Черновик'),
  };
  const emailAction = profile.methods?.email
    ? profile.methods?.google ? `<button class="outline" type="button" data-unlink="email">${t('Disconnect email', 'Отключить email')}</button>` : ''
    : `<button type="button" class="outline" id="profile-link-email">${t('Connect email', 'Подключить email')}</button>`;
  let googleAction = '';
  if (profile.googleAvailable) {
    googleAction = profile.methods?.google
      ? profile.methods?.email ? `<button class="outline" type="button" data-unlink="google">${t('Disconnect Google', 'Отключить Google')}</button>` : ''
      : `<button type="button" class="outline" id="profile-link-google">${t('Connect Google', 'Подключить Google')}</button>`;
  }

  root.innerHTML = `
    <header class="page-head">
      <span class="kicker">Wrapped ${esc(profile.year)}</span>
      <h1>${t('My profile', 'Мой кабинет')}</h1>
      <p class="muted">${t('Create your card for this edition and save who you would like to find.', 'Создайте карточку этого выпуска и сохраните условия поиска.')}</p>
    </header>
    ${offerImport ? `
      <section class="surface" id="profile-import">
        <h2>${t('Saved search on this device', 'Поиск, сохранённый на устройстве')}</h2>
        <p class="muted">${t('Move these filters into the private “Who I’m looking for” card.', 'Перенесите эти условия в приватную карточку «Кого я ищу».')}</p>
        <button class="outline" id="profile-import-button" type="button">${t('Compare and import', 'Сравнить и перенести')}</button>
      </section>
    ` : ''}
    <form id="profile-editor">
      <div class="grid-two">
        <section class="surface">
          <h2>${icon('user')} ${t('About me', 'Обо мне')}</h2>
          <p class="muted">${t('Visible in search after you publish.', 'Появится в поиске после публикации.')}</p>
          <label class="field"><span>${t('Public name', 'Имя для карточки')}</span>
            <input id="profile-alias" maxlength="40" autocomplete="off" value="${esc(profile.alias)}">
          </label>
          <div id="profile-own">${fields(profile.own, 'own', true)}</div>
        </section>
        <section class="surface">
          <h2>${icon('search')} ${t('Who I’m looking for', 'Кого я ищу')}</h2>
          <p class="muted">${t('Your private search criteria.', 'Ваши частные условия поиска.')}</p>
          <div id="profile-wanted">${fields(profile.wanted, 'wanted', true)}</div>
          <div class="actions"><button type="button" class="outline" id="profile-search">${t('Search with these criteria', 'Искать по этим условиям')}</button></div>
          <label class="check">
            <input type="checkbox" id="profile-reverse" ${checked(profile.reverseConsent)}>
            ${t('Include my criteria in the aggregate reverse-match signal.', 'Учитывать мои условия в агрегированном обратном сигнале.')}
          </label>
          <p class="muted">${t('Other members may see an aggregate signal. Your individual criteria remain private.', 'Другие участники могут увидеть сводный сигнал. Ваши условия остаются приватными.')}</p>
        </section>
      </div>
      <section class="surface">
        <h2>${t('Participation', 'Участие')}</h2>
        <p class="muted" id="profile-status">${esc(statusText[profile.state] ?? statusText.draft)}</p>
        <label class="check"><input type="checkbox" id="profile-adult" ${checked(profile.adult)}>
          ${t('I confirm that I am 18 or older.', 'Подтверждаю, что мне исполнилось 18 лет.')}
        </label>
        <div class="actions">
          <button type="submit" class="outline">${t('Save draft', 'Сохранить черновик')}</button>
          <button type="button" class="btn" id="profile-publish">${t('Preview and publish', 'Предпросмотр и публикация')}</button>
          ${profile.published ? `<button type="button" class="outline" id="profile-hide">${t('Hide from search', 'Скрыть из поиска')}</button>` : ''}
          <span id="profile-delete-control" ${profile.revision ? '' : 'hidden'}>
            <button type="button" class="outline" id="profile-delete">${t('Delete participation', 'Удалить участие')}</button>
          </span>
        </div>
      </section>
    </form>
    <div class="grid-two">
      <section class="surface">
        <h2>${icon('inbox')} ${t('Email notifications', 'Уведомления по email')}</h2>
        ${profile.methods?.email ? `
          <form id="profile-notifications">
            <label class="check"><input type="checkbox" id="profile-notify-matches" ${checked(profile.notifyMatches)}>
              ${t('New matches', 'Новые совпадения')}
            </label>
            <label class="check"><input type="checkbox" id="profile-notify-requests" ${checked(profile.notifyRequests)}>
              ${t('Contact exchange activity', 'События обмена контактами')}
            </label>
            <button type="submit" class="outline">${t('Save preferences', 'Сохранить настройки')}</button>
          </form>` : `<p class="muted">${t('Confirm your email in Sign-in methods to receive notifications.', 'Подтвердите email в способах входа, чтобы получать уведомления.')}</p>`}
      </section>
      <section class="surface">
        <h2>${icon('lock')} ${t('Sign-in methods', 'Способы входа')}</h2>
        <p class="muted">${esc(profile.email)}</p>
        <div class="actions">
          ${emailAction}
          ${googleAction}
          <button type="button" class="outline" id="profile-sign-out">${t('Sign out', 'Выйти')}</button>
          <button type="button" class="outline" id="profile-delete-account">${t('Delete account', 'Удалить аккаунт')}</button>
        </div>
      </section>
    </div>
  `;

  const editor = $('#profile-editor', root);
  const select = (selector) => $(selector, root);
  const readEditor = () => ({
    alias: select('#profile-alias').value.trim(),
    own: readFields(select('#profile-own')),
    wanted: readFields(select('#profile-wanted')),
    reverseConsent: select('#profile-reverse').checked,
    adult: select('#profile-adult').checked,
  });
  const actionInput = () => ({ year: current.year, revision: current.revision });
  const reauthenticate = () => {
    const modal = dialog(t('Confirm your sign-in', 'Подтвердите вход'), `
      <p>${t('Sign in again using a connected method. Then return to this action.', 'Войдите снова подключённым способом, затем повторите действие.')}</p>
      <div class="actions">
        ${current.methods?.email ? `<button class="btn" type="button" data-reauth-email>${t('Send email link', 'Отправить ссылку')}</button>` : ''}
        ${current.methods?.google && current.googleAvailable ? `<button class="outline" type="button" data-reauth-google>${t('Continue with Google', 'Войти через Google')}</button>` : ''}
      </div>
    `);
    const email = $('[data-reauth-email]', modal);
    if (email) email.onclick = guard(async () => {
      await api('auth/email', { email: current.email });
      modal.close();
      notify(t('Open the confirmation link in your email.', 'Откройте ссылку подтверждения в письме.'));
    });
    const google = $('[data-reauth-google]', modal);
    if (google) google.onclick = () => location.assign(`${apiOrigin}/api/auth/google`);
  };
  const bound = (action) => guard(async (event) => {
    if (busy) return;
    busy = true;
    try {
      await action(event);
    } catch (error) {
      if (error.code !== 'recent_login_required') throw error;
      reauthenticate();
    } finally {
      busy = false;
    }
  });
  const watch = (selector, action) => {
    const element = select(selector);
    if (element) element.onclick = bound(action);
  };
  const save = async (data) => {
    current = await api('profile', { ...actionInput(), ...data }, 'PUT');
  };

  editor.onsubmit = bound(async () => {
    const oldState = current.state;
    await save(readEditor());
    if (oldState !== current.state || !profile.revision) await hooks.refresh();
    notify(t('Draft saved.', 'Черновик сохранён.'));
  });

  watch('#profile-search', () => hooks.search(readFields(select('#profile-wanted'))));

  watch('#profile-publish', async () => {
    if (!editor.reportValidity()) return;
    const details = readEditor();
    if (!details.adult) {
      select('#profile-adult').focus();
      notify(t('Confirm that you are 18 or older.', 'Подтвердите, что вам есть 18 лет.'));
      return;
    }
    if (!await confirmPreview(details, current.year)) return;
    await save(details);
    await api('profile/publish', actionInput());
    await hooks.refresh();
    notify(t('Card published.', 'Карточка опубликована.'));
  });

  watch('#profile-hide', async () => {
    if (!await confirmAction(t('Hide participation?', 'Скрыть участие?'),
      t('Your card will disappear from search. Your saved draft stays in your profile.',
        'Карточка исчезнет из поиска. Сохранённый черновик останется в кабинете.'),
      t('Hide', 'Скрыть'))) return;
    await api('profile/hide', actionInput());
    await hooks.refresh();
    notify(t('Card hidden.', 'Карточка скрыта.'));
  });

  watch('#profile-delete', async () => {
    if (!await confirmAction(t('Delete participation?', 'Удалить участие?'),
      t(`Both cards for Wrapped ${current.year} will be deleted.`, `Обе карточки Wrapped ${current.year} будут удалены.`),
      t('Delete participation', 'Удалить участие'))) return;
    await api('profile', actionInput(), 'DELETE');
    await hooks.refresh();
    notify(t('Participation deleted.', 'Участие удалено.'));
  });

  watch('#profile-import-button', async () => {
    const modal = dialog(t('Import saved search', 'Перенос сохранённого поиска'), `
      <p class="muted">${t('Signed in as', 'Выполнен вход в аккаунт')} ${esc(current.email)}</p>
      <h3>${t('Current criteria', 'Условия в кабинете')}</h3>${summary(current.wanted)}
      <h3>${t('Saved on this device', 'Условия с устройства')}</h3>${summary(guestCriteria)}
      <div class="actions">
        <button type="button" class="btn" data-import-confirm>${t('Use saved search', 'Перенести условия')}</button>
        <button type="button" class="outline" data-import-cancel>${t('Keep current', 'Оставить текущие')}</button>
      </div>
    `);
    const importButton = $('[data-import-confirm]', modal);
    importButton.onclick = bound(async () => {
      await save({ wanted: guestCriteria });
      hooks.clearDraft();
      select('#profile-wanted').innerHTML = fields(current.wanted, 'wanted', true);
      select('#profile-import').remove();
      select('#profile-delete-control').hidden = false;
      modal.close();
      notify(t('Search saved in your profile.', 'Поиск сохранён в кабинете.'));
    });
    $('[data-import-cancel]', modal).onclick = () => modal.close();
  });

  const notifications = select('#profile-notifications');
  if (notifications) notifications.onsubmit = bound(async () => {
    await save({
      notifyMatches: select('#profile-notify-matches').checked,
      notifyRequests: select('#profile-notify-requests').checked,
    });
    notify(t('Preferences saved.', 'Настройки сохранены.'));
  });

  watch('#profile-link-email', async () => {
    await api('auth/link/email', {});
    notify(t('Open the confirmation link in your email.', 'Откройте ссылку подтверждения в письме.'));
  });
  watch('#profile-link-google', async () => {
    const data = await api('auth/link/google', {});
    location.assign(data.authorizeUrl);
  });
  for (const button of root.querySelectorAll('[data-unlink]')) {
    button.onclick = bound(async () => {
      if (!await confirmAction(t('Disconnect sign-in method?', 'Отключить способ входа?'),
        t('You can sign in with the method that remains connected.', 'Войти можно будет оставшимся способом.'),
        t('Disconnect', 'Отключить'))) return;
      await api('auth/unlink', { method: button.dataset.unlink });
      await hooks.refresh();
    });
  }
  watch('#profile-delete-account', async () => {
    if (!await confirmAction(t('Delete your account?', 'Удалить аккаунт?'),
      t('Your account, cards from all editions, contacts, and active sessions will be deleted permanently.',
        'Будут навсегда удалены аккаунт, карточки всех выпусков, контакты и активные сессии.'),
      t('Delete account', 'Удалить аккаунт'))) return;
    await api('auth/account', { confirm: true }, 'DELETE');
    await hooks.signOut();
    notify(t('Account deleted.', 'Аккаунт удалён.'));
  });
  watch('#profile-sign-out', hooks.signOut);
}
