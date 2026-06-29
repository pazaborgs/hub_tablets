/**
 * Portal de Estudos – script.js
 *
 * Responsabilidades:
 *  1. Buscar a planilha CSV publicada no Google Sheets
 *  2. Processar a linha especial LINK_ATIVO
 *  3. Converter URLs de compartilhamento do Google Drive para modo visualização
 *     sem necessidade de login
 *  4. Renderizar os cards com favicon via Google Favicon API + fallback emoji
 *  5. Recarregar automaticamente a cada 5 s para refletir mudanças do professor
 */

/* ── Configuração ── */

const CSV_URL =
  'https://docs.google.com/spreadsheets/d/e/' +
  '2PACX-1vTUo0-0rRmgI9R5dcf1Yi2DCrornLnvcKrAgP2AFxGARAy8kABABJoi6PHsSF5E2oHWneA0xomeV4RV' +
  '/pub?gid=0&single=true&output=csv';

const RELOAD_INTERVAL_MS = 5000;

/** Paleta de fundos para o ícone quando não há favicon */
const PALETTES = [
  { bg: '#dbeafe', emoji: '📖' },
  { bg: '#dcfce7', emoji: '✏️'  },
  { bg: '#fef9c3', emoji: '🎯' },
  { bg: '#fce7f3', emoji: '🌟' },
  { bg: '#ede9fe', emoji: '🎨' },
  { bg: '#ffedd5', emoji: '🔬' },
  { bg: '#d1fae5', emoji: '🎵' },
  { bg: '#e0f2fe', emoji: '🌍' },
];

/* ── Utilitários ── */

/**
 * Converte qualquer URL do Google Drive para o endpoint /preview,
 * que não exige login no Google e funciona em iframe/tablet.
 *
 * Padrões reconhecidos:
 *   https://drive.google.com/file/d/<ID>/view?…
 *   https://drive.google.com/file/d/<ID>/edit?…
 *   https://drive.google.com/open?id=<ID>
 *   https://docs.google.com/document/d/<ID>/edit?…
 *   https://docs.google.com/spreadsheets/d/<ID>/edit?…
 *   https://docs.google.com/presentation/d/<ID>/edit?…
 *
 * Retorna a URL original se não for do Drive/Docs.
 */
function normalizeDriveUrl(url) {
  // drive.google.com/file/d/<ID>/…
  const fileMatch = url.match(
    /https:\/\/drive\.google\.com\/file\/d\/([^/?#]+)/
  );
  if (fileMatch) {
    return `https://drive.google.com/file/d/${fileMatch[1]}/preview`;
  }

  // drive.google.com/open?id=<ID>
  const openMatch = url.match(
    /https:\/\/drive\.google\.com\/open\?(?:.*&)?id=([^&]+)/
  );
  if (openMatch) {
    return `https://drive.google.com/file/d/${openMatch[1]}/preview`;
  }

  // docs.google.com/{document|spreadsheets|presentation}/d/<ID>/…
  const docsMatch = url.match(
    /https:\/\/docs\.google\.com\/(document|spreadsheets|presentation)\/d\/([^/?#]+)/
  );
  if (docsMatch) {
    const type = docsMatch[1];
    const id   = docsMatch[2];
    // Usar /preview quando disponível; docs usa /pub para preview sem login
    const previewMap = {
      document:      `https://docs.google.com/document/d/${id}/preview`,
      spreadsheets:  `https://docs.google.com/spreadsheets/d/${id}/preview`,
      presentation:  `https://docs.google.com/presentation/d/${id}/preview`,
    };
    return previewMap[type] || url;
  }

  return url;
}

/**
 * Retorna a URL do favicon via API pública do Google (sem chave).
 * Tamanho 64 px para resolução suficiente em retina.
 */
function faviconUrl(pageUrl) {
  try {
    const { hostname } = new URL(pageUrl);
    return `https://www.google.com/s2/favicons?domain=${hostname}&sz=64`;
  } catch {
    return null;
  }
}

/** Remove aspas que o Google Sheets às vezes adiciona nos campos CSV. */
function stripQuotes(str) {
  return (str || '').replace(/^"|"$/g, '').trim();
}

/** Parser CSV simples – respeita campos entre aspas com vírgulas internas. */
function parseCSV(text) {
  return text.trim().split('\n').map(line => {
    const cols = [];
    let cur = '', inQ = false;
    for (const ch of line) {
      if (ch === '"')       { inQ = !inQ; }
      else if (ch === ',' && !inQ) { cols.push(cur.trim()); cur = ''; }
      else                  { cur += ch; }
    }
    cols.push(cur.trim());
    return cols;
  });
}

/* ── Renderização ─────────────────────────────────────────────── */

function renderBanner(url) {
  const banner  = document.getElementById('live-banner');
  const liveBtn = document.getElementById('live-btn');

  if (url) {
    liveBtn.href = normalizeDriveUrl(url);
    banner.classList.add('show');
  } else {
    banner.classList.remove('show');
  }
}

/**
 * Cria o HTML de um card.
 * Tenta carregar o favicon; se falhar (onerror), exibe emoji de fallback.
 */
function buildCard(name, rawUrl, index) {
  const url      = normalizeDriveUrl(rawUrl);
  const palette  = PALETTES[index % PALETTES.length];
  const fav      = faviconUrl(rawUrl); // usa a URL original para extrair hostname
  const cardId   = `card-${index}`;

  // Se não conseguimos montar um favicon URL, vai direto pro emoji
  const iconHtml = fav
    ? `<img
         id="fav-${cardId}"
         class="card-favicon"
         src="${fav}"
         alt=""
         loading="lazy"
         onerror="handleFaviconError('${cardId}')"
       />
       <span id="emoji-${cardId}" class="card-emoji hidden">${palette.emoji}</span>`
    : `<span class="card-emoji">${palette.emoji}</span>`;

  return `
    <a class="link-card" id="${cardId}" href="${url}" target="_blank" rel="noopener">
      <div class="card-icon-wrap" style="background:${palette.bg}">
        ${iconHtml}
      </div>
      <span class="card-name">${escapeHtml(name)}</span>
    </a>`;
}

/** Chamado inline quando o <img> do favicon falha. */
window.handleFaviconError = function(cardId) {
  const img   = document.getElementById(`fav-${cardId}`);
  const emoji = document.getElementById(`emoji-${cardId}`);
  if (img)   img.classList.add('hidden');
  if (emoji) emoji.classList.remove('hidden');
};

function escapeHtml(str) {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/* ── Ciclo principal ──────────────────────────────────────────── */

async function fetchAndRender() {
  const grid = document.getElementById('cards-grid');

  try {
    const res = await fetch(CSV_URL + '&t=' + Date.now());
    if (!res.ok) throw new Error(`HTTP ${res.status}`);

    const rows = parseCSV(await res.text());

    // ── Banner LINK_ATIVO ────────────────────────────────────────
    const liveRow = rows.find(
      r => stripQuotes(r[0]).toUpperCase() === 'LINK_ATIVO'
    );
    const liveUrl = liveRow ? stripQuotes(liveRow[1]) : '';
    renderBanner(liveUrl && liveUrl.startsWith('http') ? liveUrl : '');

    // ── Cards regulares ──────────────────────────────────────────
    const links = rows.filter(r => {
      const name = stripQuotes(r[0]);
      const url  = stripQuotes(r[1]);
      return name && url.startsWith('http') && name.toUpperCase() !== 'LINK_ATIVO';
    });

    if (!links.length) {
      grid.innerHTML = '<div class="state-msg">Nenhum link na planilha ainda.</div>';
      return;
    }

    grid.innerHTML = links
      .map((r, i) => buildCard(stripQuotes(r[0]), stripQuotes(r[1]), i))
      .join('');

  } catch (err) {
    console.error('[Portal] Erro ao carregar planilha:', err);
    // Só mostra erro se o grid estiver vazio (evita piscar durante falhas transitórias)
    if (!grid.querySelector('.link-card')) {
      grid.innerHTML =
        '<div class="state-msg error">Erro ao carregar. Verifique a conexão.</div>';
    }
  }
}

/* Primeira carga imediata, depois a cada RELOAD_INTERVAL_MS */
fetchAndRender();
setInterval(fetchAndRender, RELOAD_INTERVAL_MS);