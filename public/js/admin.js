/* Administració (admin.html). El codi d'aquesta pàgina és públic: qui protegeix les dades és l'API,
 * que comprova la sessió a cada petició, i l'RLS de la base de dades. */

import { api } from './api.js';
import { go, route, startRouter } from './router.js';
import { escapeHtml, formatDate, parseTags, todayIso } from './markdown.js';

const app = document.getElementById('app');
const logoutBtn = document.getElementById('logout-btn');
const adminLinks = document.querySelectorAll('[data-private]');

function setLoggedIn(value) {
  logoutBtn.hidden = !value;
  adminLinks.forEach((el) => { el.hidden = !value; });
}

/* Envia un formulari amb el botó bloquejat (evita duplicats) i mostra l'error sense perdre el text. */
function onSubmit(form, send) {
  const button = form.querySelector('[type="submit"]');
  const errorBox = form.querySelector('.error');
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (button.disabled) return;
    button.disabled = true;
    errorBox.textContent = '';
    try {
      await send(Object.fromEntries(new FormData(form)));
    } catch (error) {
      errorBox.textContent = error.status === 401 && form.id !== 'login-form'
        ? 'La sessió ha caducat. Entra des d\'una altra pestanya i torna a desar: el text no es perd.'
        : error.message;
    } finally {
      button.disabled = false;
    }
  });
}

/* ---------- Accés ---------- */

function renderLogin(message = '') {
  setLoggedIn(false);
  app.innerHTML = `
    <form class="form auth-box" id="login-form">
      <h1>Accés</h1>
      <div class="field">
        <label for="email">Correu</label>
        <input id="email" name="email" type="email" required maxlength="254" autocomplete="username">
      </div>
      <div class="field">
        <label for="password">Contrasenya</label>
        <input id="password" name="password" type="password" required maxlength="200" autocomplete="current-password">
      </div>
      <div class="form-actions">
        <span class="error" role="alert">${escapeHtml(message)}</span>
        <button type="submit" class="btn btn-primary">Entrar</button>
      </div>
    </form>
  `;
  onSubmit(document.getElementById('login-form'), async ({ email, password }) => {
    await api.post('/session', { email, password });
    route();
  });
}

logoutBtn.addEventListener('click', async () => {
  try {
    await api.delete('/session');
    renderLogin();
  } catch (error) {
    // Si no ha respost l'API (xarxa, Access o WAF), les cookies continuen aquí: no es pot dir que s'ha sortit.
    if (!error.fromApi) {
      alert(`No s'ha pogut tancar la sessió. ${error.message}`);
      return;
    }
    renderLogin(`S'ha tancat la sessió en aquest navegador, però no s'ha pogut confirmar al servidor. ${error.message}`);
  }
});

/* ---------- Llista ---------- */

function exportJson(posts) {
  const blob = new Blob([JSON.stringify(posts, null, 2) + '\n'], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `posts-${todayIso()}.json`;
  a.click();
  URL.revokeObjectURL(url);
}

async function showList(isCurrent) {
  const posts = await api.get('/admin/posts');
  if (!isCurrent()) return;
  setLoggedIn(true);

  const rows = posts.map((p) => `
    <li class="admin-row">
      <time class="admin-date" datetime="${escapeHtml(p.date)}">${formatDate(p.date)}</time>
      <div class="admin-title">
        <strong>${escapeHtml(p.title)}</strong>
        ${p.status === 'draft' ? '<span class="tag">Esborrany</span>' : ''}
        ${p.tags.length ? `<span class="admin-tags">${p.tags.map((t) => `#${escapeHtml(t)}`).join(' ')}</span>` : ''}
      </div>
      <div class="admin-actions">
        ${p.status === 'published' ? `<a class="btn btn-small" href="/#/post/${encodeURIComponent(p.id)}">Veure</a>` : ''}
        <a class="btn btn-small" href="#/edit/${encodeURIComponent(p.id)}">Editar</a>
        <button type="button" class="btn btn-small btn-danger" data-delete="${escapeHtml(p.id)}">Esborrar</button>
      </div>
    </li>`).join('');

  app.innerHTML = `
    <section class="hero">
      <p class="eyebrow">Administració · ${posts.length} ${posts.length === 1 ? 'entrada' : 'entrades'}</p>
      <h1>Gestiona el <em>diari</em>.</h1>
    </section>
    <div class="admin-bar">
      <a class="btn btn-primary" href="#/new">+ Nova entrada</a>
      <a class="btn" href="#/page/sobre">Editar «Sobre mi»</a>
      <button type="button" class="btn" id="export-btn">Exportar còpia</button>
    </div>
    ${posts.length
      ? `<ul class="admin-list">${rows}</ul>`
      : '<div class="empty">Encara no hi ha entrades. Crea la primera amb el botó de dalt.</div>'}
  `;

  document.getElementById('export-btn').addEventListener('click', () => exportJson(posts));
  app.querySelectorAll('[data-delete]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const post = posts.find((p) => p.id === btn.dataset.delete);
      if (!confirm(`Vols esborrar l'entrada "${post.title}"? No es pot desfer.`)) return;
      btn.disabled = true;
      try {
        await api.delete(`/admin/posts/${encodeURIComponent(post.id)}`);
      } catch (error) {
        alert(error.message);
      }
      route();
    });
  });
}

/* ---------- Formularis ---------- */

async function showPostForm(id, isCurrent) {
  // Demanar dades privades també a «Nova entrada» fa que sense sessió surti el login.
  const post = id ? await api.get(`/admin/posts/${encodeURIComponent(id)}`) : (await api.get('/session'), null);
  if (!isCurrent()) return;
  setLoggedIn(true);
  const isEdit = Boolean(post);
  const v = post || { title: '', date: todayIso(), tags: [], summary: '', content: '', status: 'draft' };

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
          <input id="tags" name="tags" value="${escapeHtml(v.tags.join(', '))}" placeholder="docker, linux, xarxes">
          <small>Separades per comes.</small>
        </div>
      </div>

      <div class="field">
        <label for="status">Estat</label>
        <select id="status" name="status">
          <option value="draft" ${v.status === 'draft' ? 'selected' : ''}>Esborrany (només el veus tu)</option>
          <option value="published" ${v.status === 'published' ? 'selected' : ''}>Publicada</option>
        </select>
      </div>

      <div class="field">
        <label for="summary">Resum</label>
        <input id="summary" name="summary" maxlength="240" value="${escapeHtml(v.summary)}" placeholder="Una frase que es mostra a la llista">
      </div>

      <div class="field">
        <label for="content">Contingut</label>
        <textarea id="content" name="content" placeholder="Escriu aquí. Pots fer servir # per a títols, - per a llistes i \`\`\` per a codi.">\n${escapeHtml(v.content)}</textarea>
        <small>Markdown senzill: # títols, **negreta**, *cursiva*, \`codi\`, [enllaç](https://...), llistes amb -, blocs amb \`\`\`.</small>
      </div>

      <div class="form-actions">
        <span class="error" id="form-error"></span>
        <a class="btn" href="#/">Cancel·lar</a>
        <button type="submit" class="btn btn-primary">${isEdit ? 'Desar canvis' : 'Crear entrada'}</button>
      </div>
    </form>
  `;

  onSubmit(document.getElementById('post-form'), async (data) => {
    const entry = { ...data, tags: parseTags(data.tags) };
    if (isEdit) await api.put(`/admin/posts/${encodeURIComponent(post.id)}`, entry);
    else await api.post('/admin/posts', entry);
    if (isCurrent()) go('#/');
  });
}

async function showPageForm(slug, isCurrent) {
  const page = await api.get(`/admin/pages/${encodeURIComponent(slug)}`);
  if (!isCurrent()) return;
  setLoggedIn(true);
  app.innerHTML = `
    <a href="#/" class="back-link">← Tornar a l'administració</a>
    <form class="form" id="page-form">
      <h1>Editar pàgina</h1>
      <div class="field">
        <label for="title">Títol</label>
        <input id="title" name="title" required maxlength="120" value="${escapeHtml(page.title)}">
      </div>
      <div class="field">
        <label for="content">Contingut</label>
        <textarea id="content" name="content">\n${escapeHtml(page.content)}</textarea>
      </div>
      <div class="form-actions">
        <span class="error" role="alert"></span>
        <a class="btn" href="#/">Cancel·lar</a>
        <button type="submit" class="btn btn-primary">Desar canvis</button>
      </div>
    </form>
  `;
  onSubmit(document.getElementById('page-form'), async (data) => {
    await api.put(`/admin/pages/${encodeURIComponent(slug)}`, data);
    if (isCurrent()) go('#/');
  });
}

/* ---------- Inici ---------- */

document.getElementById('year').textContent = new Date().getFullYear();

startRouter(async ([first, second], isCurrent) => {
  try {
    if (first === 'new') await showPostForm(null, isCurrent);
    else if (first === 'edit' && second) await showPostForm(second, isCurrent);
    else if (first === 'page' && second) await showPageForm(second, isCurrent);
    else await showList(isCurrent);
  } catch (error) {
    if (!isCurrent()) return;
    if (error.status === 401) renderLogin();
    else if (error.status === 403) renderLogin(error.message);
    else app.innerHTML = `<div class="empty">${escapeHtml(error.message)}<br><a href="#/">Tornar a l'administració</a></div>`;
  }
});
