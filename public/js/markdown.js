/* Utilitats compartides: escapat d'HTML, Markdown lleuger i dates. */

export function escapeHtml(str = '') {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/* Data local: amb toISOString() sortiria la d'ahir entre mitjanit i les dues. */
export function todayIso() {
  const d = new Date();
  return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, '0')).join('-');
}

export function formatDate(iso) {
  const d = new Date(iso + 'T00:00:00');
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('ca-ES', { day: 'numeric', month: 'long', year: 'numeric' });
}

export function parseTags(text) {
  return text
    .split(',')
    .map((t) => t.trim().toLowerCase())
    .filter(Boolean)
    .filter((t, i, arr) => arr.indexOf(t) === i);
}

/* Rep text ja escapat. El codi i les URL s'aparten abans perquè un * a dins no es torni cursiva,
 * i es reposen al final. La marca és el caràcter NUL, que s'elimina de l'entrada. */
function inlineMarkdown(text) {
  const kept = [];
  const keep = (html) => `\u0000${kept.push(html) - 1}\u0000`;
  return text
    .replace(/`([^`]+)`/g, (_, code) => keep(`<code>${code}</code>`))
    .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)\u0000]+)\)/g, (_, label, url) =>
      `${keep(`<a href="${url}" target="_blank" rel="noopener noreferrer">`)}${label}${keep('</a>')}`)
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/\*([^*]+)\*/g, '<em>$1</em>')
    .replace(/\u0000(\d+)\u0000/g, (_, i) => kept[i]);
}

/* Converteix un subconjunt de Markdown a HTML. Tot el text s'escapa abans. */
export function renderMarkdown(src) {
  const lines = escapeHtml(src).replace(/\u0000/g, '').split('\n');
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
      const level = heading[1].length + 1; // # → h2 (el títol de l'entrada és h1)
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
