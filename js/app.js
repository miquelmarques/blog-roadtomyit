/* Road to MyIT · blog
 *
 * Dues pàgines, una sola app:
 *  - index.html (mode "reader"): mostra les entrades publicades de posts.json.
 *  - admin.html (mode "admin"): crea, edita i esborra entrades sobre una còpia de treball
 *    guardada al navegador. Per publicar-les, exporta posts.json i puja'l al repositori.
 *
 * admin.html no té protecció pròpia: cal protegir-la al servidor (per exemple amb
 * auth_basic de nginx). Des del navegador no es pot amagar res de forma segura.
 */

const DRAFTS_KEY = 'roadtomyit-drafts';
const PUBLISHED_URL = 'posts.json';

const IS_ADMIN = document.body.dataset.mode === 'admin';
const app = document.getElementById('app');

const state = {
  published: [],     // contingut públic (posts.json)
  drafts: [],        // còpia de treball de l'administrador (localStorage)
  loadError: false,
  search: '',
  activeTag: null,
};

/* ---------- Dades ---------- */

const clone = (value) => JSON.parse(JSON.stringify(value));

/* Representació estable per comparar dos conjunts d'entrades. */
const canonical = (posts) =>
  JSON.stringify([...posts].sort((a, b) => (a.id < b.id ? -1 : 1)));

async function loadPublished() {
  try {
    const res = await fetch(PUBLISHED_URL, { cache: 'no-cache' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    if (!Array.isArray(data)) throw new Error('format');
    state.published = data;
  } catch {
    state.published = [];
    state.loadError = true;
  }
}

function loadDrafts() {
  try {
    const raw = localStorage.getItem(DRAFTS_KEY);
    if (raw) {
      state.drafts = JSON.parse(raw);
      return;
    }
  } catch {
    /* si el contingut està malmès, es torna a copiar des de posts.json */
  }
  state.drafts = clone(state.published);
  saveDrafts();
}

function saveDrafts() {
  localStorage.setItem(DRAFTS_KEY, JSON.stringify(state.drafts));
}

function hasUnpublishedChanges() {
  return canonical(state.drafts) !== canonical(state.published);
}

function exportJson(posts, filename) {
  const blob = new Blob([JSON.stringify(sortPosts(posts), null, 2) + '\n'], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function go(hash) {
  if (location.hash === hash) route();
  else location.hash = hash;
}

/* ---------- Lector (index.html) ---------- */

function renderList() {
  const posts = state.published;
  const query = state.search.trim().toLowerCase();
  const allTags = [...new Set(posts.flatMap((p) => p.tags || []))].sort();

  const filtered = sortPosts(posts).filter((p) => {
    const matchesTag = !state.activeTag || (p.tags || []).includes(state.activeTag);
    const haystack = `${p.title} ${p.summary || ''} ${p.content || ''}`.toLowerCase();
    return matchesTag && (!query || haystack.includes(query));
  });

  const isFiltering = Boolean(query || state.activeTag);
  const tagChips = allTags.length
    ? `<div class="tag-filters">
        ${allTags.map((t) => `
          <button type="button" class="tag-chip ${state.activeTag === t ? 'active' : ''}" data-tag="${escapeHtml(t)}">
            #${escapeHtml(t)}
          </button>`).join('')}
       </div>`
    : '';

  const cards = filtered.map((p, i) => `
    <li class="row ${i === 0 && !isFiltering ? 'featured' : ''}">
      <a class="row-link" href="#/post/${encodeURIComponent(p.id)}">
        <span class="row-num">${String(i + 1).padStart(2, '0')}</span>
        <div class="row-main">
          <h2>${escapeHtml(p.title)}</h2>
          ${p.summary ? `<p>${escapeHtml(p.summary)}</p>` : ''}
          ${(p.tags || []).length ? `<div class="tags">${p.tags.map((t) => `<span class="tag">#${escapeHtml(t)}</span>`).join('')}</div>` : ''}
        </div>
        <div class="row-side">
          <time class="row-date" datetime="${escapeHtml(p.date)}">${formatDate(p.date)}</time>
        </div>
      </a>
    </li>`).join('');

  const notice = state.loadError
    ? `<div class="notice">No s'ha pogut carregar <code>posts.json</code>. Si obres el fitxer directament, cal un servidor local (per exemple <code>python3 -m http.server</code>).</div>`
    : '';

  app.innerHTML = `
    <section class="hero">
      <p class="eyebrow">Diari de curs · ${posts.length} ${posts.length === 1 ? 'entrada' : 'entrades'}</p>
      <h1>Apunts, <em>errors</em><br>i avenços.</h1>
    </section>
    ${notice}
    <div class="toolbar">
      <input type="search" class="search" id="search" placeholder="Cerca per títol, resum o contingut…" value="${escapeHtml(state.search)}">
      ${tagChips}
    </div>
    ${filtered.length
      ? `<ul class="post-list">${cards}</ul>`
      : `<div class="empty">${posts.length ? 'Cap entrada coincideix amb la cerca.' : 'Encara no hi ha entrades.'}</div>`}
  `;

  document.getElementById('search').addEventListener('input', (e) => {
    state.search = e.target.value;
    renderList();
    const input = document.getElementById('search');
    input.focus();
    input.setSelectionRange(input.value.length, input.value.length);
  });

  app.querySelectorAll('[data-tag]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const tag = btn.dataset.tag;
      state.activeTag = state.activeTag === tag ? null : tag;
      renderList();
    });
  });
}

function renderPost(id) {
  const post = state.published.find((p) => p.id === id);
  if (!post) {
    app.innerHTML = `<div class="empty">Entrada no trobada. <br><a href="#/">Tornar a la llista</a></div>`;
    return;
  }

  app.innerHTML = `
    <a href="#/" class="back-link">← Totes les entrades</a>
    <article class="post">
      <div class="meta-line"><time datetime="${escapeHtml(post.date)}">${formatDate(post.date)}</time></div>
      <h1>${escapeHtml(post.title)}</h1>
      ${(post.tags || []).length ? `<div class="tags">${post.tags.map((t) => `<span class="tag">#${escapeHtml(t)}</span>`).join('')}</div>` : ''}
      <div class="post-body">${renderMarkdown(post.content || '')}</div>
    </article>
  `;
}

/* ---------- Administrador (admin.html) ---------- */

function renderAdmin() {
  const posts = sortPosts(state.drafts);
  const pending = hasUnpublishedChanges();

  const rows = posts.map((p) => `
    <li class="admin-row">
      <time class="admin-date" datetime="${escapeHtml(p.date)}">${formatDate(p.date)}</time>
      <div class="admin-title">
        <strong>${escapeHtml(p.title)}</strong>
        ${(p.tags || []).length ? `<span class="admin-tags">${p.tags.map((t) => `#${escapeHtml(t)}`).join(' ')}</span>` : ''}
      </div>
      <div class="admin-actions">
        <a class="btn btn-small" href="index.html#/post/${encodeURIComponent(p.id)}">Veure</a>
        <a class="btn btn-small" href="#/edit/${encodeURIComponent(p.id)}">Editar</a>
        <button type="button" class="btn btn-small btn-danger" data-delete="${escapeHtml(p.id)}">Esborrar</button>
      </div>
    </li>`).join('');

  app.innerHTML = `
    <section class="hero">
      <p class="eyebrow">Administració · ${state.drafts.length} ${state.drafts.length === 1 ? 'entrada' : 'entrades'}</p>
      <h1>Gestiona el <em>diari</em>.</h1>
    </section>

    <div class="status ${pending ? 'status-pending' : 'status-ok'}">
      ${pending
        ? 'Hi ha canvis sense publicar. Exporta <code>posts.json</code> i puja\'l al repositori perquè els vegin els lectors.'
        : 'Tot el contingut coincideix amb el que es publica.'}
    </div>

    <div class="admin-bar">
      <a class="btn btn-primary" href="#/new">+ Nova entrada</a>
      <button type="button" class="btn" id="export-btn">Exportar posts.json</button>
      <label class="btn" for="import-input">Importar</label>
      <input type="file" id="import-input" accept="application/json" hidden>
      <button type="button" class="btn" id="restore-btn">Restablir des de posts.json</button>
    </div>

    ${posts.length
      ? `<ul class="admin-list">${rows}</ul>`
      : `<div class="empty">Encara no hi ha entrades. Crea la primera amb el botó de dalt.</div>`}
  `;

  document.getElementById('export-btn').addEventListener('click', () => exportJson(state.drafts, 'posts.json'));

  document.getElementById('import-input').addEventListener('change', (e) => {
    if (e.target.files[0]) importDrafts(e.target.files[0]);
    e.target.value = '';
  });

  document.getElementById('restore-btn').addEventListener('click', () => {
    if (!confirm('Es descartaran els canvis locals i es carregarà el contingut de posts.json. Continuar?')) return;
    state.drafts = clone(state.published);
    saveDrafts();
    renderAdmin();
  });

  app.querySelectorAll('[data-delete]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const post = state.drafts.find((p) => p.id === btn.dataset.delete);
      if (!post || !confirm(`Vols esborrar l'entrada "${post.title}"?`)) return;
      state.drafts = state.drafts.filter((p) => p.id !== post.id);
      saveDrafts();
      renderAdmin();
    });
  });
}

function renderForm(post = null) {
  const isEdit = Boolean(post);
  const v = post || { title: '', date: todayIso(), tags: [], summary: '', content: '' };

  app.innerHTML = `
    <a href="#/" class="back-link">← Tornar a l'administració</a>
    <form class="form" id="post-form">
      <h1>${isEdit ? 'Editar entrada' : 'Nova entrada'}</h1>

      <div class="field">
        <label for="title">Títol</label>
        <input id="title" name="title" required maxlength="120" value="${escapeHtml(v.title)}" placeholder="Per exemple: Primer dia amb Docker">
      </div>

      <div class="row-fields">
        <div class="field">
          <label for="date">Data</label>
          <input id="date" name="date" type="date" required value="${escapeHtml(v.date)}">
        </div>
        <div class="field">
          <label for="tags">Etiquetes</label>
          <input id="tags" name="tags" value="${escapeHtml((v.tags || []).join(', '))}" placeholder="docker, linux, xarxes">
          <small>Separades per comes.</small>
        </div>
      </div>

      <div class="field">
        <label for="summary">Resum</label>
        <input id="summary" name="summary" maxlength="240" value="${escapeHtml(v.summary || '')}" placeholder="Una frase que es mostra a la llista">
      </div>

      <div class="field">
        <label for="content">Contingut</label>
        <textarea id="content" name="content" placeholder="Escriu aquí. Pots fer servir # per a títols, - per a llistes i \`\`\` per a codi.">${escapeHtml(v.content || '')}</textarea>
        <small>Markdown senzill: # títols, **negreta**, *cursiva*, \`codi\`, [enllaç](https://...), llistes amb -, blocs amb \`\`\`.</small>
      </div>

      <div class="form-actions">
        <span class="error" id="form-error"></span>
        <a class="btn" href="#/">Cancel·lar</a>
        <button type="submit" class="btn btn-primary">${isEdit ? 'Desar canvis' : 'Crear entrada'}</button>
      </div>
    </form>
  `;

  document.getElementById('post-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(e.target));
    const title = data.title.trim();
    if (!title) {
      document.getElementById('form-error').textContent = 'El títol és obligatori.';
      return;
    }

    const entry = {
      id: isEdit ? post.id : newId(),
      title,
      date: data.date || todayIso(),
      tags: parseTags(data.tags),
      summary: data.summary.trim(),
      content: data.content,
    };

    if (isEdit) {
      state.drafts = state.drafts.map((p) => (p.id === entry.id ? entry : p));
    } else {
      state.drafts.push(entry);
    }
    saveDrafts();
    go('#/');
  });
}

function importDrafts(file) {
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const incoming = JSON.parse(reader.result);
      if (!Array.isArray(incoming) || !incoming.every((p) => p && p.id && p.title)) throw new Error('format');
      if (!confirm(`Importar ${incoming.length} entrades substituirà la còpia de treball actual. Continuar?`)) return;
      state.drafts = incoming.map((p) => ({ tags: [], summary: '', content: '', date: todayIso(), ...p }));
      saveDrafts();
      renderAdmin();
    } catch {
      alert('El fitxer no és vàlid. Ha de ser un posts.json exportat des d\'aquest blog.');
    }
  };
  reader.readAsText(file);
}

/* ---------- Router ---------- */

function route() {
  const parts = location.hash.replace(/^#\/?/, '').split('/').filter(Boolean).map(decodeURIComponent);
  const [first, second] = parts;

  window.scrollTo(0, 0);

  if (IS_ADMIN) {
    if (first === 'new') return renderForm(null);
    if (first === 'edit') {
      const post = state.drafts.find((p) => p.id === second);
      return post ? renderForm(post) : go('#/');
    }
    return renderAdmin();
  }

  if (first === 'post') return renderPost(second);
  if (first === 'sobre') return renderAbout();
  renderList();
}

/* ---------- Pàgina «Sobre mi» (lector) ---------- */

async function renderAbout() {
  app.innerHTML = `
    <a href="#/" class="back-link">← Totes les entrades</a>
    <article class="post">
      <h1>Sobre mi</h1>
      <div class="post-body" id="about-body"><p class="loading">Carregant…</p></div>
    </article>
  `;

  const body = document.getElementById('about-body');
  try {
    const res = await fetch('about.md', { cache: 'no-cache' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const text = await res.text();
    if (body) body.innerHTML = renderMarkdown(text);
  } catch {
    if (body) body.innerHTML = '<p>No s\'ha pogut carregar la pàgina.</p>';
  }
}

/* ---------- Inici ---------- */

async function init() {
  document.getElementById('year').textContent = new Date().getFullYear();
  await loadPublished();
  if (IS_ADMIN) loadDrafts();
  window.addEventListener('hashchange', route);
  route();
}

init();
