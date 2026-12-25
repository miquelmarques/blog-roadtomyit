/* Road to MyIT · blog
 * Web estàtica sense backend. Les entrades es guarden al localStorage del navegador.
 * Per tenir-les al repositori, fes servir "Exportar entrades" i guarda el fitxer
 * com a posts.json. "Importar" les carrega de nou en qualsevol navegador.
 */

const STORAGE_KEY = 'roadtomyit-posts';
const app = document.getElementById('app');

const state = {
  posts: [],
  search: '',
  activeTag: null,
};

/* ---------- Utilitats ---------- */

function escapeHtml(str = '') {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function newId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

function todayIso() {
  return new Date().toISOString().slice(0, 10);
}

function formatDate(iso) {
  const d = new Date(iso + 'T00:00:00');
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('ca-ES', { day: 'numeric', month: 'long', year: 'numeric' });
}

function parseTags(text) {
  return text
    .split(',')
    .map((t) => t.trim().toLowerCase())
    .filter(Boolean)
    .filter((t, i, arr) => arr.indexOf(t) === i);
}

function sortPosts(posts) {
  return [...posts].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
}

/* ---------- Markdown lleuger ---------- */

function inlineMarkdown(text) {
  return text
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/\*([^*]+)\*/g, '<em>$1</em>')
    .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g,
      '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>');
}

/* Converteix un subconjunt de Markdown a HTML. Tot el text s'escapa abans. */
function renderMarkdown(src) {
  const lines = escapeHtml(src).split('\n');
  let html = '';
  let paragraph = [];
  let inList = false;
  let inCode = false;

  const flushParagraph = () => {
    if (paragraph.length) {
      html += `<p>${inlineMarkdown(paragraph.join(' '))}</p>`;
      paragraph = [];
    }
  };
  const closeList = () => {
    if (inList) { html += '</ul>'; inList = false; }
  };

  for (const line of lines) {
    if (line.trim().startsWith('```')) {
      flushParagraph();
      closeList();
      html += inCode ? '</code></pre>' : '<pre><code>';
      inCode = !inCode;
      continue;
    }
    if (inCode) {
      html += line + '\n';
      continue;
    }

    const heading = line.match(/^(#{1,3})\s+(.*)$/);
    const item = line.match(/^\s*[-*]\s+(.*)$/);

    if (heading) {
      flushParagraph();
      closeList();
      const level = heading[1].length + 1; // # → h2 (h1 és el títol de l'entrada)
      html += `<h${level}>${inlineMarkdown(heading[2])}</h${level}>`;
    } else if (item) {
      flushParagraph();
      if (!inList) { html += '<ul>'; inList = true; }
      html += `<li>${inlineMarkdown(item[1])}</li>`;
    } else if (line.trim() === '') {
      flushParagraph();
      closeList();
    } else {
      closeList();
      paragraph.push(line.trim());
    }
  }

  flushParagraph();
  closeList();
  if (inCode) html += '</code></pre>';
  return html;
}

/* ---------- Emmagatzematge ---------- */

function loadPosts() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function savePosts() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state.posts));
}

function welcomePost() {
  return {
    id: 'benvinguda',
    title: 'Benvinguts al meu diari',
    date: todayIso(),
    tags: ['general'],
    summary: 'Aquí aniré explicant el projecte, els dubtes i els aprenentatges del curs.',
    content:
`Aquest blog és el diari del meu projecte durant el curs. Hi penjaré cada avenç, els problemes que vagi trobant i com els resolc.

## Com funciona

- Crea una entrada amb el botó **+ Nova entrada**.
- Escriu en Markdown senzill: \`#\` per a títols, \`-\` per a llistes i blocs de codi amb tres accents.
- Les entrades es guarden al teu navegador. Fes servir **Exportar entrades** per tenir una còpia en un fitxer JSON.

\`\`\`js
console.log("Road to MyIT, let's go!");
\`\`\`
`,
  };
}

function initPosts() {
  const stored = loadPosts();
  if (Array.isArray(stored)) {
    state.posts = stored;
  } else {
    state.posts = [welcomePost()];
    savePosts();
  }
}

/* ---------- Vistes ---------- */

function renderList() {
  const query = state.search.trim().toLowerCase();
  const allTags = [...new Set(state.posts.flatMap((p) => p.tags || []))].sort();

  const filtered = sortPosts(state.posts).filter((p) => {
    const matchesTag = !state.activeTag || (p.tags || []).includes(state.activeTag);
    const haystack = `${p.title} ${p.summary || ''} ${p.content || ''}`.toLowerCase();
    return matchesTag && (!query || haystack.includes(query));
  });

  const tagChips = allTags.length
    ? `<div class="tag-filters">
        ${allTags.map((t) => `
          <button type="button" class="tag-chip ${state.activeTag === t ? 'active' : ''}" data-tag="${escapeHtml(t)}">
            #${escapeHtml(t)}
          </button>`).join('')}
       </div>`
    : '';

  const cards = filtered.map((p) => `
    <li class="post-card">
      <div class="meta"><time datetime="${escapeHtml(p.date)}">${formatDate(p.date)}</time></div>
      <h2><a href="#/post/${encodeURIComponent(p.id)}">${escapeHtml(p.title)}</a></h2>
      ${p.summary ? `<p>${escapeHtml(p.summary)}</p>` : ''}
      ${(p.tags || []).length ? `<div class="tags">${p.tags.map((t) => `<span class="tag">#${escapeHtml(t)}</span>`).join('')}</div>` : ''}
    </li>`).join('');

  app.innerHTML = `
    <h1>Entrades</h1>
    <div class="toolbar">
      <input type="search" class="search" id="search" placeholder="Cerca per títol, resum o contingut…" value="${escapeHtml(state.search)}">
      ${tagChips}
    </div>
    ${filtered.length
      ? `<ul class="post-list">${cards}</ul>`
      : `<div class="empty">${state.posts.length ? 'Cap entrada coincideix amb la cerca.' : 'Encara no hi ha entrades.'}</div>`}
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
  const post = state.posts.find((p) => p.id === id);
  if (!post) {
    app.innerHTML = `<div class="empty">Entrada no trobada. <br><a href="#/">Tornar a la llista</a></div>`;
    return;
  }

  app.innerHTML = `
    <a href="#/" class="back-link">← Totes les entrades</a>
    <article class="post">
      <div class="meta"><time datetime="${escapeHtml(post.date)}">${formatDate(post.date)}</time></div>
      <h1>${escapeHtml(post.title)}</h1>
      ${(post.tags || []).length ? `<div class="tags">${post.tags.map((t) => `<span class="tag">#${escapeHtml(t)}</span>`).join('')}</div>` : ''}
      <div class="post-body">${renderMarkdown(post.content || '')}</div>
      <div class="post-actions">
        <a class="btn" href="#/edit/${encodeURIComponent(post.id)}">Editar</a>
        <button type="button" class="btn btn-danger" id="delete-btn">Eliminar</button>
      </div>
    </article>
  `;

  document.getElementById('delete-btn').addEventListener('click', () => {
    if (!confirm(`Vols eliminar l'entrada "${post.title}"?`)) return;
    state.posts = state.posts.filter((p) => p.id !== post.id);
    savePosts();
    location.hash = '#/';
  });
}

function renderForm(post = null) {
  const isEdit = Boolean(post);
  const v = post || { title: '', date: todayIso(), tags: [], summary: '', content: '' };

  app.innerHTML = `
    <a href="#/" class="back-link">← Tornar</a>
    <form class="form" id="post-form">
      <h1>${isEdit ? 'Editar entrada' : 'Nova entrada'}</h1>

      <div class="field">
        <label for="title">Títol</label>
        <input id="title" name="title" required maxlength="120" value="${escapeHtml(v.title)}" placeholder="Per exemple: Primer dia amb Docker">
      </div>

      <div class="row">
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
        <a class="btn" href="${isEdit ? `#/post/${encodeURIComponent(post.id)}` : '#/'}">Cancel·lar</a>
        <button type="submit" class="btn btn-primary">${isEdit ? 'Desar canvis' : 'Publicar'}</button>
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
      state.posts = state.posts.map((p) => (p.id === entry.id ? entry : p));
    } else {
      state.posts.push(entry);
    }
    savePosts();
    location.hash = `#/post/${encodeURIComponent(entry.id)}`;
  });
}

/* ---------- Router ---------- */

function route() {
  const path = location.hash.replace(/^#/, '') || '/';
  const [section, rawId] = path.split('/').filter(Boolean);
  const id = rawId ? decodeURIComponent(rawId) : null;

  window.scrollTo(0, 0);

  if (section === 'new') {
    renderForm();
  } else if (section === 'edit') {
    const post = state.posts.find((p) => p.id === id);
    post ? renderForm(post) : (location.hash = '#/');
  } else if (section === 'post') {
    renderPost(id);
  } else {
    renderList();
  }
}

/* ---------- Exportar / importar ---------- */

function exportPosts() {
  const blob = new Blob([JSON.stringify(sortPosts(state.posts), null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'posts.json';
  a.click();
  URL.revokeObjectURL(url);
}

function importPosts(file) {
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const incoming = JSON.parse(reader.result);
      if (!Array.isArray(incoming)) throw new Error('format');
      const byId = new Map(state.posts.map((p) => [p.id, p]));
      incoming.forEach((p) => {
        if (p && p.id && p.title) byId.set(p.id, { tags: [], summary: '', content: '', ...p });
      });
      state.posts = [...byId.values()];
      savePosts();
      route();
      alert(`Importació correcta: ${incoming.length} entrades.`);
    } catch {
      alert('El fitxer no és vàlid. Ha de ser un posts.json exportat des d\'aquest blog.');
    }
  };
  reader.readAsText(file);
}

/* ---------- Inici ---------- */

document.getElementById('year').textContent = new Date().getFullYear();
document.getElementById('export-btn').addEventListener('click', exportPosts);
document.getElementById('import-input').addEventListener('change', (e) => {
  if (e.target.files[0]) importPosts(e.target.files[0]);
  e.target.value = '';
});

window.addEventListener('hashchange', route);
initPosts();
route();
