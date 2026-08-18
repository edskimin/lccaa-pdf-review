/* LCCAA PDF Review — phase 1
 *
 * The inventory ships as AES-256-GCM ciphertext (data.enc.json). The password
 * is never checked against a stored value; it derives the key, so a wrong
 * password simply fails to decrypt. Nothing readable is served to a visitor
 * who does not have it.
 */
(() => {
  'use strict';

  const DATA_URL = 'data.enc.json';
  const SESSION_KEY = 'lccaa-pdf-review-pw';

  let DATA = null;
  let mode = 'pages';        // 'pages' | 'pdfs'
  let selected = null;       // page id (number) or pdf url (string)

  const $ = (sel) => document.querySelector(sel);
  const el = {
    gate: $('#gate'), gateForm: $('#gate-form'), password: $('#password'),
    unlock: $('#unlock'), gateError: $('#gate-error'),
    app: $('#app'), stats: $('#stats'), generated: $('#generated'), lock: $('#lock'),
    search: $('#search'), results: $('#results'), detail: $('#detail'),
    listTitle: $('#list-title'), count: $('#result-count'),
    tabs: Array.from(document.querySelectorAll('.mode')),
  };

  /* ── crypto ──────────────────────────────────────────────────────────── */

  const b64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

  async function decrypt(payload, password) {
    const { kdf, iv, ct } = payload;
    const base = await crypto.subtle.importKey(
      'raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveKey']
    );
    const key = await crypto.subtle.deriveKey(
      { name: 'PBKDF2', salt: b64(kdf.salt), iterations: kdf.iterations, hash: kdf.hash },
      base, { name: 'AES-GCM', length: 256 }, false, ['decrypt']
    );
    const plain = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: b64(iv) }, key, b64(ct)
    );
    return JSON.parse(new TextDecoder().decode(plain));
  }

  /* ── unlock flow ─────────────────────────────────────────────────────── */

  async function attempt(password, { silent = false } = {}) {
    if (!password) return false;

    if (!window.crypto || !crypto.subtle) {
      el.gateError.textContent =
        'This browser blocked the decryption API. Open the site over https:// ' +
        '(or http://localhost) rather than as a local file.';
      return false;
    }

    el.unlock.disabled = true;
    el.unlock.textContent = 'Unlocking…';
    try {
      const res = await fetch(DATA_URL, { cache: 'no-store' });
      if (!res.ok) throw new Error(`Could not load the inventory (HTTP ${res.status}).`);
      const payload = await res.json();
      DATA = await decrypt(payload, password);
      sessionStorage.setItem(SESSION_KEY, password);
      start();
      return true;
    } catch (err) {
      sessionStorage.removeItem(SESSION_KEY);
      if (!silent) {
        el.gateError.textContent = /HTTP|fetch|Failed/.test(String(err.message))
          ? err.message
          : 'That password did not work. Check it and try again.';
        el.password.select();
        el.password.focus();
      }
      return false;
    } finally {
      el.unlock.disabled = false;
      el.unlock.textContent = 'Unlock';
    }
  }

  el.gateForm.addEventListener('submit', (e) => {
    e.preventDefault();
    el.gateError.textContent = '';
    attempt(el.password.value);
  });

  el.lock.addEventListener('click', () => {
    sessionStorage.removeItem(SESSION_KEY);
    location.reload();
  });

  /* ── boot ────────────────────────────────────────────────────────────── */

  function start() {
    el.gate.hidden = true;
    el.gate.style.display = 'none';
    el.app.hidden = false;

    const s = DATA.stats;
    el.stats.textContent =
      `${s.pages} pages · ${s.pdfs} unique PDFs · ${s.links} links`;
    el.generated.textContent = DATA.generated || 'unknown date';

    el.tabs.forEach((t) => t.addEventListener('click', () => setMode(t.dataset.mode)));
    el.search.addEventListener('input', render);
    window.addEventListener('hashchange', fromHash);

    fromHash();
  }

  function setMode(next, { push = true } = {}) {
    if (next === mode) return;
    mode = next;
    selected = null;
    el.search.value = '';
    el.tabs.forEach((t) => {
      const on = t.dataset.mode === mode;
      t.classList.toggle('is-active', on);
      t.setAttribute('aria-selected', String(on));
    });
    el.listTitle.textContent = mode === 'pages' ? 'Pages' : 'PDFs';
    el.search.setAttribute('aria-label', mode === 'pages' ? 'Filter pages' : 'Filter PDFs');
    if (push) location.hash = mode;
    render();
  }

  /* ── deep links: #pages, #pdfs, #page/538, #pdf/<encoded url> ────────── */

  function fromHash() {
    const raw = decodeURIComponent(location.hash.replace(/^#/, ''));
    const [kind, ...rest] = raw.split('/');
    const rel = rest.join('/');

    if (kind === 'page' && rel) {
      mode = 'pages'; selected = Number(rel);
    } else if (kind === 'pdf' && rel) {
      mode = 'pdfs'; selected = rel;
    } else if (kind === 'pdfs') {
      mode = 'pdfs'; selected = null;
    } else {
      mode = 'pages'; selected = null;
    }

    el.tabs.forEach((t) => {
      const on = t.dataset.mode === mode;
      t.classList.toggle('is-active', on);
      t.setAttribute('aria-selected', String(on));
    });
    el.listTitle.textContent = mode === 'pages' ? 'Pages' : 'PDFs';
    render();
  }

  const linkTo = (kind, id) => `#${kind}/${encodeURIComponent(id)}`;

  function select(kind, id) {
    location.hash = linkTo(kind, id);
  }

  /* ── rendering ───────────────────────────────────────────────────────── */

  const esc = (s) => String(s).replace(/[&<>"']/g, (c) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  const pageById = (id) => DATA.pages.find((p) => p.id === Number(id));
  const pdfByUrl = (url) => DATA.pdfs.find((d) => d.url === url);

  function matches(item, q) {
    if (!q) return true;
    const hay = mode === 'pages'
      ? `${item.title} ${item.url} ${item.id} ${item.pdfs.join(' ')}`
      : `${item.label} ${item.file} ${item.url}`;
    return hay.toLowerCase().includes(q);
  }

  function render() {
    const q = el.search.value.trim().toLowerCase();
    const source = mode === 'pages' ? DATA.pages : DATA.pdfs;
    const list = source.filter((item) => matches(item, q));

    el.count.textContent = `${list.length} of ${source.length}`;
    el.results.innerHTML = '';

    if (!list.length) {
      const li = document.createElement('li');
      li.className = 'no-results';
      li.textContent = 'Nothing matches that filter.';
      el.results.appendChild(li);
    }

    for (const item of list) {
      const isPage = mode === 'pages';
      const id = isPage ? item.id : item.url;
      const li = document.createElement('li');
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'result-btn';
      if (String(selected) === String(id)) btn.setAttribute('aria-current', 'true');

      const n = isPage ? item.pdfs.length : item.pages.length;
      const meta = isPage
        ? `${n} PDF${n === 1 ? '' : 's'} · ${item.type} · ID ${item.id}`
        : `On ${n} page${n === 1 ? '' : 's'}${item.external ? ' · off-site' : ''}`;

      btn.innerHTML =
        `<span class="result-name">${esc(isPage ? item.title : item.label)}</span>` +
        `<span class="result-meta">${esc(meta)}</span>`;
      btn.addEventListener('click', () => select(isPage ? 'page' : 'pdf', id));

      li.appendChild(btn);
      el.results.appendChild(li);
    }

    renderDetail();
  }

  function renderDetail() {
    if (selected === null) {
      el.detail.innerHTML =
        '<h2 id="detail-heading" class="visually-hidden">Details</h2>' +
        `<div class="empty"><p>Select a ${mode === 'pages' ? 'page' : 'PDF'} on the left to see its links.</p></div>`;
      return;
    }
    el.detail.innerHTML = mode === 'pages' ? pageDetail() : pdfDetail();
    el.detail.querySelectorAll('[data-goto]').forEach((b) => {
      b.addEventListener('click', () => {
        const [kind, ...rest] = b.dataset.goto.split('|');
        select(kind, rest.join('|'));
        el.detail.scrollIntoView({ block: 'nearest' });
      });
    });
  }

  function missing() {
    return '<h2 id="detail-heading" class="visually-hidden">Details</h2>' +
      '<div class="empty"><p>That item is not in the inventory.</p></div>';
  }

  /* a) select a page → its PDFs, plus public + admin links */
  function pageDetail() {
    const p = pageById(selected);
    if (!p) return missing();

    const badges = [
      `<span class="badge">${esc(p.type)}</span>`,
      `<span class="badge">${esc(p.status)}</span>`,
      `<span class="badge">ID ${p.id}</span>`,
      `<span class="badge">${p.pdfs.length} PDF${p.pdfs.length === 1 ? '' : 's'}</span>`,
    ].join('');

    const items = p.pdfs.map((url) => {
      const d = pdfByUrl(url) || { label: url, file: url, pages: [p.id], external: false };
      const others = d.pages.filter((id) => id !== p.id);
      return `<li class="item">
        <div class="item-name">${esc(d.label)}</div>
        <div class="item-file">${esc(d.file)}</div>
        <div class="item-actions">
          <a class="btn btn-outline btn-sm ext" href="${esc(url)}" target="_blank" rel="noopener noreferrer">Open PDF</a>
          <button type="button" class="linkish" data-goto="pdf|${esc(url)}">See all pages using this PDF</button>
        </div>
        ${d.external ? '<p class="item-note">Hosted off-site — not on lccaa.net, so it is outside LCCAA&rsquo;s control to remediate.</p>' : ''}
        ${others.length ? `<p class="item-note">Also linked from ${others.length} other page${others.length === 1 ? '' : 's'}.</p>` : ''}
      </li>`;
    }).join('');

    return `
      <h2 id="detail-heading" class="visually-hidden">Page details</h2>
      <p class="detail-kicker">Page</p>
      <h3 class="detail-title">${esc(p.title)}</h3>
      <p class="detail-url">${esc(p.url || 'No public URL found in the WordPress export')}</p>
      <div class="badges">${badges}</div>
      <div class="actions">
        ${p.url ? `<a class="btn ext" href="${esc(p.url)}" target="_blank" rel="noopener noreferrer">View public page</a>` : ''}
        ${p.admin ? `<a class="btn btn-outline ext" href="${esc(p.admin)}" target="_blank" rel="noopener noreferrer">Edit in WordPress</a>` : ''}
      </div>
      <h4 class="detail-section-title">PDFs linked from this page (${p.pdfs.length})</h4>
      <ul class="items">${items || '<li class="item">No PDFs recorded.</li>'}</ul>`;
  }

  /* b) select a PDF → every page linking it, with public + admin links */
  function pdfDetail() {
    const d = pdfByUrl(selected);
    if (!d) return missing();

    const badges = [
      `<span class="badge${d.pages.length > 1 ? ' badge-shared' : ''}">On ${d.pages.length} page${d.pages.length === 1 ? '' : 's'}</span>`,
      d.external ? '<span class="badge badge-warn">Hosted off-site</span>' : '',
    ].join('');

    const items = d.pages.map((id) => {
      const p = pageById(id);
      if (!p) return `<li class="item"><div class="item-name">Page ${esc(id)}</div>
        <p class="item-note">Not found in the WordPress export.</p></li>`;
      return `<li class="item">
        <div class="item-name">${esc(p.title)}</div>
        <div class="item-file">${esc(p.url || '—')}</div>
        <div class="item-actions">
          ${p.url ? `<a class="btn btn-outline btn-sm ext" href="${esc(p.url)}" target="_blank" rel="noopener noreferrer">View page</a>` : ''}
          ${p.admin ? `<a class="btn btn-outline btn-sm ext" href="${esc(p.admin)}" target="_blank" rel="noopener noreferrer">Edit in WordPress</a>` : ''}
          <button type="button" class="linkish" data-goto="page|${p.id}">See this page&rsquo;s other PDFs</button>
        </div>
        <p class="item-note">${esc(p.type)} · ${esc(p.status)} · ID ${p.id} · ${p.pdfs.length} PDF${p.pdfs.length === 1 ? '' : 's'} total</p>
      </li>`;
    }).join('');

    return `
      <h2 id="detail-heading" class="visually-hidden">PDF details</h2>
      <p class="detail-kicker">PDF</p>
      <h3 class="detail-title">${esc(d.label)}</h3>
      <p class="detail-url">${esc(d.url)}</p>
      <div class="badges">${badges}</div>
      <div class="actions">
        <a class="btn ext" href="${esc(d.url)}" target="_blank" rel="noopener noreferrer">Open PDF</a>
      </div>
      ${d.external ? '<p class="item-note" style="margin:-14px 0 22px;">This file is hosted on another domain, so LCCAA cannot remediate it directly — the options are to replace it, link to an accessible source, or remove the link.</p>' : ''}
      <h4 class="detail-section-title">Pages linking to this PDF (${d.pages.length})</h4>
      <ul class="items">${items}</ul>`;
  }

  /* ── resume an unlocked session on reload / deep link ─────────────────── */
  const saved = sessionStorage.getItem(SESSION_KEY);
  if (saved) attempt(saved, { silent: true });
})();
