import { $, api, confirmAction, dialog, esc, guard, icon, lang, notify, t } from './ui.mjs';

const categories = {
  spam: ['Spam', 'Спам'],
  harassment: ['Harassment', 'Преследование'],
  contact_in_card: ['Contact details on a card', 'Контакт в карточке'],
  other: ['Other', 'Другое'],
};

const statuses = {
  shared: ['Contacts exchanged', 'Контакты открыты'],
  declined: ['Declined', 'Отклонён'],
  revoked: ['Withdrawn', 'Отозван'],
  expired: ['Expired', 'Срок истёк'],
  unavailable: ['Exchange unavailable', 'Обмен недоступен'],
};

const pathFor = (id, action) => `exchanges/${encodeURIComponent(id)}/${action}`;
const cancellationNote = () => t(
  'Ending access removes both contacts from Audio Twin. The other person can keep a copy they already saved.',
  'Отзыв доступа уберёт оба контакта из Audio Twin. Собеседник может сохранить значение, которое уже скопировал.',
);

async function request(path, body, method) {
  try {
    return await api(path, body, method);
  } catch (error) {
    if (lang === 'ru') throw error;
    const messages = {
      400: 'Check the information you entered and try again.',
      401: 'Sign in to continue.',
      403: 'You do not have access to this action.',
      404: 'This contact, card or exchange is unavailable.',
      409: 'The card, request or contact has changed. Open it again to continue.',
      429: 'Too many requests. Try again later.',
    };
    error.message = messages[error.status] || 'Could not complete the request. Try again.';
    throw error;
  }
}

function displayAlias(alias) {
  return alias === 'Участник' ? t('Participant', 'Участник') : alias;
}

function date(value) {
  return new Intl.DateTimeFormat(lang, { dateStyle: 'medium' }).format(new Date(value));
}

function status(exchange) {
  if (exchange.status === 'pending') {
    return exchange.direction === 'incoming'
      ? t('Incoming request', 'Входящий запрос')
      : t('Awaiting response', 'Ожидает ответа');
  }
  return t(...statuses[exchange.status]);
}

function editContact(contact, onSave) {
  const modal = dialog(
    contact ? t('Edit contact', 'Изменить контакт') : t('Add a contact', 'Добавить контакт'),
    `<form data-form="contact" autocomplete="off">
      <label class="field">${t('Contact method', 'Способ связи')}
        <input name="label" required maxlength="40" value="${esc(contact?.label)}" placeholder="${t('e.g. Forum', 'Например, форум')}">
      </label>
      <label class="field">${t('Address, username or number', 'Адрес, имя пользователя или номер')}
        <input name="value" required maxlength="240" value="${esc(contact?.value)}">
      </label>
      <p class="muted">${contact
        ? t('Changing this contact ends exchanges and pending requests that use it.', 'Изменение контакта прекратит обмены и закроет запросы, в которых он выбран.')
        : t('You can choose this contact when proposing or accepting an exchange.', 'Этот контакт можно выбрать при отправке или принятии запроса.')}</p>
      <div class="actions"><button class="btn" type="submit">${t('Save contact', 'Сохранить контакт')}</button></div>
    </form>`,
  );
  const form = $('[data-form="contact"]', modal);
  form.onsubmit = guard(async () => {
    const data = Object.fromEntries(new FormData(form));
    const { contact: saved } = contact
      ? await request(`contacts/${encodeURIComponent(contact.id)}`, data, 'PUT')
      : await request('contacts', data);
    if (modal.open && modal.contains(form)) {
      modal.close();
      await onSave(saved);
    }
  });
  modal.addEventListener('close', () => {
    if (modal.contains(form)) form.remove();
  }, { once: true });
}

async function chooseContact({ alias, accepting, submit, selectedId }) {
  const { contacts } = await request('contacts');
  if (!contacts.length) {
    editContact(null, saved => chooseContact({ alias, accepting, submit, selectedId: saved.id }));
    return;
  }
  const participant = esc(displayAlias(alias));
  const modal = dialog(
    accepting ? t('Accept exchange', 'Принять обмен') : t('Offer to exchange contacts', 'Предложить обмен контактами'),
    `<form data-form="consent">
      <p>${accepting
        ? t(`Both contacts will be available to you and <strong>${participant}</strong> after you confirm.`, `После подтверждения вы и <strong>${participant}</strong> увидите контакты друг друга.`)
        : t(`<strong>${participant}</strong> will see the contact you choose if they accept and share their own.`, `<strong>${participant}</strong> увидит выбранный контакт, если примет запрос и откроет свой.`)}</p>
      <label class="field">${t('My contact to share', 'Какой контакт открыть')}
        <select name="contact" required>${contacts.map(contact => `
          <option value="${esc(contact.id)}"${contact.id === selectedId ? ' selected' : ''}>${esc(contact.label)}</option>`).join('')}</select>
      </label>
      <div class="surface" data-contact-preview></div>
      <p class="muted">${t('The recipient can copy your contact and use it outside Audio Twin.', 'Получатель сможет скопировать ваш контакт и связаться с вами за пределами Audio Twin.')}</p>
      <div class="actions">
        <button class="btn" type="submit">${accepting ? t('Confirm exchange', 'Подтвердить обмен') : t('Send request', 'Отправить запрос')}</button>
        <button class="outline" type="button" data-add-contact>${t('Add another contact', 'Добавить другой контакт')}</button>
      </div>
    </form>`,
  );
  const form = $('[data-form="consent"]', modal);
  const select = form.elements.contact;
  const preview = $('[data-contact-preview]', form);
  const chosen = () => contacts.find(contact => contact.id === select.value);
  const updatePreview = () => { preview.textContent = chosen()?.value ?? ''; };
  updatePreview();
  select.onchange = updatePreview;
  $('[data-add-contact]', form).onclick = () => {
    editContact(null, saved => chooseContact({ alias, accepting, submit, selectedId: saved.id }));
  };
  form.onsubmit = guard(async () => {
    const { id, version } = chosen();
    await submit({ contactId: id, contactVersion: version }, () => modal.open && modal.contains(form));
    if (modal.contains(form)) modal.close();
  });
  modal.addEventListener('close', () => {
    if (modal.contains(form)) form.remove();
  }, { once: true });
}

async function showContact(exchange, refresh) {
  const read = () => request(pathFor(exchange.id, 'contact'));
  const { contact } = await read();
  const modal = dialog(displayAlias(exchange.alias), `
    <label class="field">${esc(contact.label)}
      <input data-revealed-contact readonly value="${esc(contact.value)}" autocomplete="off">
    </label>
    <div class="actions"><button class="btn" data-copy-contact>${t('Copy contact', 'Скопировать контакт')}</button></div>
  `);
  const input = $('[data-revealed-contact]', modal);
  const copy = $('[data-copy-contact]', modal);
  const timer = setInterval(async () => {
    if (!modal.open || !modal.contains(input)) return clearInterval(timer);
    try { await read(); }
    catch (error) {
      if (error.status !== 404 || !modal.contains(input)) return;
      modal.close();
      notify(t('The contact is no longer available.', 'Контакт больше недоступен.'));
      if (refresh) await refresh().catch(() => {});
    }
  }, 20_000);
  copy.onclick = guard(async () => {
    const current = await read();
    if (!navigator.clipboard) {
      input.select();
      notify(t('Contact selected. Use your device’s copy command.', 'Контакт выделен. Используйте команду копирования на устройстве.'));
      return;
    }
    await navigator.clipboard.writeText(current.contact.value);
    notify(t('Contact copied.', 'Контакт скопирован.'));
  });
  modal.addEventListener('close', () => {
    clearInterval(timer);
    if (modal.contains(input)) input.closest('label').remove();
  }, { once: true });
}

async function acceptExchange(exchange, refresh) {
  return chooseContact({ alias: exchange.alias, accepting: true, submit: async (contact, isCurrent) => {
    const response = await request(pathFor(exchange.id, 'accept'), contact);
    await refresh?.();
    if (isCurrent()) await showContact(response.exchange, refresh);
  } });
}

export async function requestExchange(candidate, profile) {
  if (!profile?.published) {
    dialog(t('Publish your card', 'Опубликуйте карточку'), `
      <p>${t('Publish your About me card for this edition in Profile to offer an exchange.', 'Опубликуйте карточку «Обо мне» для этого выпуска в профиле, чтобы предложить обмен.')}</p>
    `);
    return;
  }
  const requestKey = globalThis.crypto.randomUUID();
  await chooseContact({ alias: candidate.alias, accepting: false, submit: async (contact, isCurrent) => {
    const { exchange } = await request('exchanges', { candidateToken: candidate.token, requestKey, ...contact });
    if (!isCurrent()) return;
    if (exchange.status === 'shared') return showContact(exchange);
    if (exchange.status === 'pending' && exchange.direction === 'incoming') return acceptExchange(exchange);
    if (exchange.status === 'pending') notify(t('Request sent. Check Inbox for the response.', 'Запрос отправлен. Ответ появится во входящих.'));
    else notify(status(exchange));
  } });
}

function reportDialog(alias, send, refresh) {
  const modal = dialog(t('Report a participant', 'Жалоба на участника'), `
    <form data-form="report">
      <p>${t('Reporting', 'Жалоба на участника')} <strong>${esc(displayAlias(alias))}</strong></p>
      <label class="field">${t('Reason', 'Причина')}
        <select name="category" required>${Object.entries(categories).map(([key, title]) => `<option value="${key}">${t(...title)}</option>`).join('')}</select>
      </label>
      <div class="actions"><button class="btn" type="submit">${t('Send report', 'Отправить жалобу')}</button></div>
    </form>
  `);
  const form = $('[data-form="report"]', modal);
  form.onsubmit = guard(async () => {
    await send(form.elements.category.value);
    if (modal.open && modal.contains(form)) modal.close();
    notify(t('Report sent to moderation.', 'Жалоба отправлена модератору.'));
    await refresh?.();
  });
}

export function reportCandidate(candidate) {
  reportDialog(candidate.alias, category => request('exchanges/report', { candidateToken: candidate.token, category }));
}

async function confirmBlock() {
  return confirmAction(t('Block this participant?', 'Заблокировать участника?'), t(
    'You will no longer see one another in search. Open requests and contact access will end for both of you.',
    'Вы перестанете видеть друг друга в поиске. Открытые запросы закроются, а доступ к контактам прекратится у обеих сторон.',
  ), t('Block', 'Заблокировать'));
}

export async function blockCandidate(candidate) {
  if (!await confirmBlock()) return false;
  await request('exchanges/block', { candidateToken: candidate.token });
  notify(t('Participant blocked.', 'Участник заблокирован.'));
  return true;
}

function inboxItem(exchange) {
  const buttons = [];
  if (exchange.status === 'pending' && exchange.direction === 'incoming') {
    buttons.push(['accept', t('Accept', 'Принять')], ['decline', t('Decline', 'Отклонить')]);
  }
  if (exchange.status === 'pending' && exchange.direction === 'outgoing') {
    buttons.push(['revoke', t('Withdraw request', 'Отозвать запрос')]);
  }
  if (exchange.status === 'shared') {
    buttons.push(['contact', t('Show contact', 'Показать контакт')], ['revoke', t('End exchange', 'Прекратить обмен')]);
  }
  buttons.push(['report', t('Report', 'Пожаловаться')], ['block', t('Block', 'Заблокировать')]);
  return `<article class="item" data-exchange="${esc(exchange.id)}">
    <h3>${esc(displayAlias(exchange.alias))}</h3>
    <p class="muted">${esc(exchange.year)} · ${status(exchange)} · ${esc(date(exchange.createdAt))}</p>
    ${exchange.status === 'pending' ? `<p class="muted">${t('Expires', 'Истекает')} ${esc(date(exchange.expiresAt))}</p>` : ''}
    <div class="actions">${buttons.map(([action, label]) => `
      <button type="button" class="${['accept', 'contact'].includes(action) ? 'btn' : 'outline'}" data-exchange-action="${action}">${label}</button>`).join('')}
    </div>
  </article>`;
}

function privateContactItem(contact) {
  return `<article class="item" data-private-contact="${esc(contact.id)}">
    <h3>${esc(contact.label)}</h3><p class="muted">${esc(contact.value)}</p>
    <div class="actions">
      <button type="button" class="outline" data-edit-contact>${t('Edit', 'Изменить')}</button>
      <button type="button" class="outline" data-delete-contact>${t('Remove', 'Удалить')}</button>
    </div>
  </article>`;
}

function reportQueue(reports) {
  return `<section class="surface"><h2>${t('Moderation', 'Модерация')}</h2>
    <div class="card-list">${reports.map(report => `<article class="item">
      <h3>${t(...categories[report.category])}</h3>
      <p class="muted">${esc(report.year)} · ${esc(date(report.createdAt))} · ${esc(report.reportedId || t('Deleted account', 'Удалённый аккаунт'))}</p>
      ${report.reviewedAt
        ? `<p class="muted">${t('Reviewed', 'Рассмотрена')}</p>`
        : `<button type="button" class="outline" data-review="${esc(report.id)}">${t('Mark reviewed', 'Отметить рассмотренной')}</button>`}
    </article>`).join('') || `<p class="muted">${t('No reports.', 'Жалоб пока нет.')}</p>`}</div>
  </section>`;
}

export async function renderExchanges(root, profile) {
  root.innerHTML = `
    <header class="page-head"><h1>${t('Inbox', 'Входящие')}</h1></header>
    <div data-exchanges>${t('Loading…', 'Загрузка…')}</div>
  `;
  const panel = $('[data-exchanges]', root);

  async function refresh() {
    const [inbox, saved, blocked, moderation] = await Promise.all([
      request('exchanges'), request('contacts'), request('exchanges/blocks'),
      profile?.role === 'admin' ? request('exchanges/reports') : undefined,
    ]);
    if (!root.contains(panel)) return;
    panel.innerHTML = `
      <section class="surface">
        <h2>${t('Contact requests', 'Запросы на обмен')}</h2>
        <div class="card-list">${inbox.exchanges.map(inboxItem).join('') || `<p class="muted">${t('No contact requests yet.', 'Запросов пока нет.')}</p>`}</div>
      </section>
      <section class="surface">
        <h2>${t('My contacts', 'Мои контакты')}</h2>
        <p class="muted">${icon('lock')} ${t('Your contacts stay private until you both agree to an exchange.', 'Контакты видны только вам, пока обе стороны не подтвердят обмен.')}</p>
        <div class="card-list">${saved.contacts.map(privateContactItem).join('')}</div>
        <div class="actions"><button type="button" class="btn" data-new-contact>${t('Add a contact', 'Добавить контакт')}</button></div>
      </section>
      ${blocked.blocks.length ? `<section class="surface">
        <h2>${t('Blocked participants', 'Заблокированные участники')}</h2>
        <div class="card-list">${blocked.blocks.map(block => `<article class="item">
          <h3>${esc(displayAlias(block.alias))}</h3>
          <button type="button" class="outline" data-unblock="${esc(block.id)}">${t('Unblock', 'Разблокировать')}</button>
        </article>`).join('')}</div>
      </section>` : ''}
      ${moderation ? reportQueue(moderation.reports) : ''}
    `;

    $('[data-new-contact]', panel).onclick = () => editContact(null, refresh);
    for (const row of panel.querySelectorAll('[data-private-contact]')) {
      const contact = saved.contacts.find(item => item.id === row.dataset.privateContact);
      $('[data-edit-contact]', row).onclick = () => editContact(contact, refresh);
      $('[data-delete-contact]', row).onclick = guard(async () => {
        const confirmed = await confirmAction(t('Remove contact?', 'Удалить контакт?'), t(
          'Requests and exchanges using this contact will end.', 'Запросы и обмены, в которых выбран этот контакт, прекратятся.',
        ), t('Remove contact', 'Удалить контакт'));
        if (!confirmed) return;
        await request(`contacts/${encodeURIComponent(contact.id)}`, undefined, 'DELETE');
        await refresh();
      });
    }

    for (const row of panel.querySelectorAll('[data-exchange]')) {
      const exchange = inbox.exchanges.find(item => item.id === row.dataset.exchange);
      const post = (action, data = {}) => request(pathFor(exchange.id, action), data);
      const handlers = {
        accept: () => acceptExchange(exchange, refresh),
        decline: async () => { await post('decline'); await refresh(); },
        revoke: async () => {
          if (exchange.status === 'shared' && !await confirmAction(
            t('End this exchange?', 'Прекратить обмен?'), cancellationNote(), t('End exchange', 'Прекратить обмен'),
          )) return;
          await post('revoke');
          await refresh();
        },
        contact: () => showContact(exchange, refresh),
        report: () => reportDialog(exchange.alias, category => post('report', { category })),
        block: async () => {
          if (!await confirmBlock()) return;
          await post('block');
          notify(t('Participant blocked.', 'Участник заблокирован.'));
          await refresh();
        },
      };
      for (const button of row.querySelectorAll('[data-exchange-action]')) {
        button.onclick = guard(handlers[button.dataset.exchangeAction]);
      }
    }

    for (const button of panel.querySelectorAll('[data-unblock]')) {
      button.onclick = guard(async () => {
        await request(`exchanges/blocks/${encodeURIComponent(button.dataset.unblock)}`, undefined, 'DELETE');
        await refresh();
      });
    }
    for (const button of panel.querySelectorAll('[data-review]')) {
      button.onclick = guard(async () => {
        await request(`exchanges/reports/${encodeURIComponent(button.dataset.review)}/review`, {});
        await refresh();
      });
    }
  }

  try { await refresh(); }
  catch (error) {
    if (root.contains(panel)) panel.textContent = error.message;
  }
}
