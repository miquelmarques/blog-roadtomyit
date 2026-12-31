/* Lector públic (index.html). Tot el contingut ve de l'API REST. */

import { api } from './api.js';
import { startRouter } from './router.js';
import { escapeHtml, formatDate, renderMarkdown } from './markdown.js';

const app = document.getElementById('app');
const state = { posts: [], search: '', activeTag: null };

/* Només els resultats: si es tornés a crear la caixa de cerca a cada tecla, es perdrien els accents i el cursor. */
function renderResults() {
  const { posts, activeTag } = state;
  const query = state.search.trim().toLowerCase();
  const isFiltering = Boolean(query || activeTag);

  const filtered = posts.filter((p) => {
    const matchesTag = !activeTag || p.tags.includes(activeTag);
    const haystack = `${p.title} ${p.summary} ${p.content}`.toLowerCase();
    return matchesTag && (!query || haystack.includes(query));
  });

  const cards = filtered.map((p, i) => `
    <li class="row ${i === 0 && !isFiltering ? 'featured' : ''}">
      <a class="row-link" href="#/post/${encodeURIComponent(p.id)}">
        <span class="row-num">${String(i + 1).padStart(2, '0')}</span>
        <div class="row-main">
          <h2>${escapeHtml(p.title)}</h2>
          ${p.summary ? `<p>${escapeHtml(p.summary)}</p>` : ''}
          ${p.tags.length ? `<div class="tags">${p.tags.map((t) => `<span class="tag">#${escapeHtml(t)}</span>`).join('')}</div>` : ''}
        </div>
        <div class="row-side">
          <time class="row-date" datetime="${escapeHtml(p.date)}">${formatDate(p.date)}</time>
        </div>
      </a>
    </li>`).join('');

  document.getElementById('results').innerHTML = filtered.length
    ? `<ul class="post-list">${cards}</ul>`
    : `<div class="empty">${posts.length ? 'Cap entrada coincideix amb la cerca.' : 'Encara no hi ha entrades.'}</div>`;
  app.querySelectorAll('[data-tag]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.tag === activeTag);
  });
}

function renderList() {
  const { posts } = state;
  const allTags = [...new Set(posts.flatMap((p) => p.tags))].sort();
  const tagChips = allTags.length
    ? `<div class="tag-filters">
        ${allTags.map((t) => `<button type="button" class="tag-chip" data-tag="${escapeHtml(t)}">#${escapeHtml(t)}</button>`).join('')}
       </div>`
    : '';

  app.innerHTML = `
    <section class="hero">
      <p class="eyebrow">Diari de curs · ${posts.length} ${posts.length === 1 ? 'entrada' : 'entrades'}</p>
      <h1>Apunts, <em>errors</em><br>i avenços.</h1>
    </section>
    <div class="toolbar">
      <input type="search" class="search" id="search" placeholder="Cerca per títol, resum o contingut…" value="${escapeHtml(state.search)}">
      ${tagChips}
    </div>
    <div id="results"></div>
  `;
  renderResults();

  document.getElementById('search').addEventListener('input', (e) => {
    state.search = e.target.value;
    renderResults();
  });
  app.querySelectorAll('[data-tag]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.activeTag = state.activeTag === btn.dataset.tag ? null : btn.dataset.tag;
      renderResults();
    });
  });
}

async function showList(isCurrent) {
  const posts = await api.get('/posts');
  if (!isCurrent()) return;
  state.posts = posts;
  if (!posts.some((p) => p.tags.includes(state.activeTag))) state.activeTag = null;
  renderList();
}

async function showPost(id, isCurrent) {
  const post = await api.get(`/posts/${encodeURIComponent(id)}`);
  if (!isCurrent()) return;
  app.innerHTML = `
    <a href="#/" class="back-link">← Totes les entrades</a>
    <article class="post">
      <div class="meta-line"><time datetime="${escapeHtml(post.date)}">${formatDate(post.date)}</time></div>
      <h1>${escapeHtml(post.title)}</h1>
      ${post.tags.length ? `<div class="tags">${post.tags.map((t) => `<span class="tag">#${escapeHtml(t)}</span>`).join('')}</div>` : ''}
      <div class="post-body">${renderMarkdown(post.content)}</div>
    </article>
  `;
}

async function showPage(slug, isCurrent) {
  const page = await api.get(`/pages/${encodeURIComponent(slug)}`);
  if (!isCurrent()) return;
  app.innerHTML = `
    <a href="#/" class="back-link">← Totes les entrades</a>
    <article class="post">
      <h1>${escapeHtml(page.title)}</h1>
      <div class="post-body">${renderMarkdown(page.content)}</div>
    </article>
  `;
}

function showError(error) {
  app.innerHTML = `<div class="empty">${escapeHtml(error.message)}<br><a href="#/">Tornar a la llista</a></div>`;
}

document.getElementById('year').textContent = new Date().getFullYear();

startRouter(async ([first, second], isCurrent) => {
  try {
    if (first === 'post' && second) await showPost(second, isCurrent);
    else if (first === 'sobre') await showPage('sobre', isCurrent);
    else await showList(isCurrent);
  } catch (error) {
    if (isCurrent()) showError(error);
  }
});
