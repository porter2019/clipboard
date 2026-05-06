/**
 * CloudPaste - Cloudflare Worker Online Clipboard
 * Storage: KV — binding name: CLIPBOARD
 *
 * Routing:
 *   /          → same as /index (editable pad)
 *   /abc       → editable pad for key "abc"
 *   /abc.txt   → raw plain-text readonly output for key "abc"
 *   /index     → editable pad for key "index"
 *   /index.txt → readonly plain-text for key "index"
 */

// ─── Helpers ──────────────────────────────────────────────────────────────────
function escapeHtml(str) {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function escapeAttr(str) {
  return str.replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

function isValidKey(key) {
  return /^[a-zA-Z0-9_.A-Z-]{1,128}$/.test(key);
}

// ─── HTML: Editable Pad ───────────────────────────────────────────────────────
function buildHtml(key, content) {
  const safeKey     = escapeHtml(key);
  const safeKeyAttr = escapeAttr(key);
  const keyJson     = JSON.stringify(key);

  return `<!DOCTYPE html>
<html lang="zh-CN" data-theme="dark">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>✂ CloudPaste · ${safeKey}</title>
  <style>
    /* ── System font stacks — no external dependencies ── */
    /* UI font (brand, labels, footer) */
    /* Mono font (editor, paths, badges) */

    /* ── Dark theme (default) ── */
    :root, [data-theme="dark"] {
      --bg:           #0a0a0f;
      --surface:      #111118;
      --surface2:     #16161f;
      --border:       #1e1e2e;
      --border-glow:  #3d3d6b;
      --text:         #e2e2f0;
      --muted:        #5a5a7a;
      --accent:       #7c6af7;
      --accent-soft:  rgba(124,106,247,0.12);
      --accent-glow:  rgba(124,106,247,0.35);
      --green:        #4ade80;
      --red:          #f87171;
      --header-bg:    rgba(17,17,24,0.85);
      --glow-a:       rgba(124,106,247,0.08);
      --glow-b:       rgba(74,222,128,0.05);
    }

    /* ── Light theme ── */
    [data-theme="light"] {
      --bg:           #f5f5f7;
      --surface:      #ffffff;
      --surface2:     #ebebef;
      --border:       #d4d4de;
      --border-glow:  #a0a0c8;
      --text:         #1a1a2e;
      --muted:        #888899;
      --accent:       #5b4de8;
      --accent-soft:  rgba(91,77,232,0.10);
      --accent-glow:  rgba(91,77,232,0.28);
      --green:        #16a34a;
      --red:          #dc2626;
      --header-bg:    rgba(245,245,247,0.90);
      --glow-a:       rgba(91,77,232,0.06);
      --glow-b:       rgba(22,163,74,0.04);
    }

    *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }

    html, body {
      height: 100%;
      background: var(--bg);
      color: var(--text);
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif;
      overflow: hidden;
      transition: background 0.25s, color 0.25s;
    }

    body::before {
      content: '';
      position: fixed; inset: 0;
      background:
        radial-gradient(ellipse 60% 40% at 20% 10%, var(--glow-a) 0%, transparent 60%),
        radial-gradient(ellipse 40% 60% at 80% 90%, var(--glow-b) 0%, transparent 60%);
      pointer-events: none; z-index: 0;
      transition: background 0.25s;
    }

    .layout {
      display: flex; flex-direction: column; height: 100vh;
      position: relative; z-index: 1;
    }

    /* ── Header ── */
    header {
      display: flex; align-items: center; justify-content: space-between;
      padding: 14px 24px;
      border-bottom: 1px solid var(--border);
      background: var(--header-bg); backdrop-filter: blur(14px);
      flex-shrink: 0; gap: 12px;
      transition: background 0.25s, border-color 0.25s;
    }

    .brand { display: flex; align-items: center; gap: 10px; flex-shrink: 0; }

    .brand-icon {
      width: 28px; height: 28px;
      background: var(--accent-soft); border: 1px solid var(--accent-glow);
      border-radius: 6px; display: flex; align-items: center; justify-content: center;
      font-size: 14px; transition: background 0.25s, border-color 0.25s;
    }

    .brand-name {
      font-family: ui-monospace, "SF Mono", "Cascadia Code", "Fira Code", Consolas, monospace;
      font-size: 14px; font-weight: 500; color: var(--text); letter-spacing: 0.05em;
    }

    /* ── Right header cluster ── */
    .header-right { display: flex; align-items: center; gap: 8px; flex-shrink: 0; }

    /* ── Theme toggle button ── */
    .theme-btn {
      width: 32px; height: 32px;
      background: var(--surface); border: 1px solid var(--border);
      border-radius: 7px; cursor: pointer;
      display: flex; align-items: center; justify-content: center;
      font-size: 15px; transition: border-color 0.2s, background 0.2s;
      flex-shrink: 0; color: var(--text);
    }
    .theme-btn:hover { border-color: var(--border-glow); background: var(--accent-soft); }

    /* ── Raw .txt link ── */
    .raw-link {
      display: flex; align-items: center; gap: 5px;
      font-family: ui-monospace, "SF Mono", Consolas, monospace; font-size: 11px;
      color: var(--muted); text-decoration: none;
      padding: 5px 10px; border: 1px solid var(--border); border-radius: 6px;
      transition: color 0.2s, border-color 0.2s; white-space: nowrap;
    }
    .raw-link:hover { color: var(--text); border-color: var(--border-glow); }

    /* ── Status ── */
    .status-area { display: flex; align-items: center; gap: 8px; }

    .status-dot {
      width: 7px; height: 7px; border-radius: 50%;
      background: var(--muted); transition: background 0.3s, box-shadow 0.3s;
    }
    .status-dot.saving { background: var(--accent); box-shadow: 0 0 8px var(--accent-glow); animation: pulse 1s infinite; }
    .status-dot.saved  { background: var(--green);  box-shadow: 0 0 8px rgba(74,222,128,0.4); }
    .status-dot.error  { background: var(--red);    box-shadow: 0 0 8px rgba(248,113,113,0.4); }

    @keyframes pulse { 0%,100%{opacity:1} 50%{opacity:0.4} }

    .status-text {
      font-family: ui-monospace, "SF Mono", Consolas, monospace;
      font-size: 11px; color: var(--muted); transition: color 0.3s; white-space: nowrap;
    }
    .status-text.saving { color: var(--accent); }
    .status-text.saved  { color: var(--green); }
    .status-text.error  { color: var(--red); }

    /* ── Editor ── */
    .editor-wrap { flex: 1; position: relative; overflow: hidden; }

    textarea {
      width: 100%; height: 100%;
      background: transparent; border: none; outline: none; resize: none;
      color: var(--text); font-family: ui-monospace, "SF Mono", "Cascadia Code", "Fira Code", Consolas, monospace;
      font-size: 14px; font-weight: 400; line-height: 1.8;
      padding: 28px 32px; caret-color: var(--accent); letter-spacing: 0.02em;
      transition: color 0.25s;
    }
    textarea::placeholder { color: var(--muted); font-style: italic; }
    textarea::-webkit-scrollbar { width: 6px; }
    textarea::-webkit-scrollbar-track { background: transparent; }
    textarea::-webkit-scrollbar-thumb { background: var(--border); border-radius: 3px; }
    textarea::-webkit-scrollbar-thumb:hover { background: var(--border-glow); }

    /* ── Footer ── */
    footer {
      display: flex; align-items: center; justify-content: space-between;
      padding: 10px 24px; border-top: 1px solid var(--border);
      background: var(--header-bg); backdrop-filter: blur(14px); flex-shrink: 0;
      transition: background 0.25s, border-color 0.25s;
    }

    .footer-meta {
      font-family: ui-monospace, "SF Mono", Consolas, monospace;
      font-size: 11px; color: var(--muted); display: flex; gap: 20px; align-items: center;
    }
    .footer-meta b { font-weight: 500; color: var(--text); }

    .footer-hint {
      font-family: ui-monospace, "SF Mono", Consolas, monospace; font-size: 10px; color: var(--muted);
    }

    /* ── Copy-content button (footer) ── */
    .copy-content-btn {
      display: flex; align-items: center; gap: 5px;
      font-family: ui-monospace, "SF Mono", Consolas, monospace; font-size: 11px;
      color: var(--muted); background: var(--surface);
      border: 1px solid var(--border); border-radius: 6px;
      padding: 4px 10px; cursor: pointer;
      transition: color 0.2s, border-color 0.2s, background 0.2s;
      white-space: nowrap; position: relative;
    }
    .copy-content-btn:hover { color: var(--text); border-color: var(--border-glow); background: var(--accent-soft); }
    .copy-content-btn .btn-tip {
      position: absolute; bottom: calc(100% + 7px); left: 50%; transform: translateX(-50%);
      background: var(--green); color: #fff;
      font-size: 11px; font-weight: 600;
      padding: 4px 10px; border-radius: 5px;
      white-space: nowrap; opacity: 0; pointer-events: none;
      transition: opacity 0.15s; z-index: 200;
    }
    .copy-content-btn.show-tip .btn-tip { opacity: 1; }

    /* ── Loading overlay ── */
    .loading-overlay {
      position: fixed; inset: 0; background: var(--bg); z-index: 100;
      display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 16px;
      transition: opacity 0.4s;
    }
    .loading-overlay.hidden { opacity: 0; pointer-events: none; }
    .loading-spinner {
      width: 32px; height: 32px;
      border: 2px solid var(--border); border-top-color: var(--accent);
      border-radius: 50%; animation: spin 0.8s linear infinite;
    }
    @keyframes spin { to { transform: rotate(360deg); } }
    .loading-text { font-family: ui-monospace, "SF Mono", Consolas, monospace; font-size: 12px; color: var(--muted); }

    /* ── Mobile ── */
    @media (max-width: 640px) {
      header { padding: 10px 14px; }
	  /* .brand-name { display: none; } */
      .raw-link span { display: none; }
      .footer-hint { display: none; }
      textarea { padding: 16px; font-size: 13px; }
      footer { padding: 8px 14px; }
      .footer-meta { gap: 10px; font-size: 10px; }
    }
  </style>
</head>
<body>

<div class="loading-overlay" id="loadingOverlay">
  <div class="loading-spinner"></div>
  <div class="loading-text">loading pad...</div>
</div>

<div class="layout">
  <header>
    <div class="brand">
      <div class="brand-icon">✂</div>
      <span class="brand-name">CloudPaste</span>
    </div>

    <div class="header-right">
	<div class="status-area">
	  <div class="status-dot" id="statusDot"></div>
	  <span class="status-text" id="statusText">就绪</span>
	</div>
      <a class="raw-link" href="/${safeKeyAttr}.txt" target="_blank" title="只读纯文本">
        ⬡ <span>ReadOnly</span>
      </a>
      <button class="theme-btn" id="themeBtn" title="切换亮色/暗色" aria-label="切换主题"></button>
    </div>
  </header>

  <div class="editor-wrap">
    <textarea
      id="editor"
      placeholder="开始输入，内容将自动保存并同步到所有访问者…"
      spellcheck="false"
      autocomplete="off"
    >${content}</textarea>
  </div>

  <footer>
    <div class="footer-meta">
      字符&nbsp;<b id="charCount">0</b>&nbsp;&nbsp;行&nbsp;<b id="lineCount">1</b>
    </div>
    <div style="display:flex;align-items:center;gap:12px;">
      <button class="copy-content-btn" id="copyContentBtn" title="复制文本框内容">
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <rect x="9" y="9" width="13" height="13" rx="2" ry="2"/>
          <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>
        </svg>
        复制内容
        <span class="btn-tip">✓ 已复制</span>
      </button>
      <span class="footer-hint">Ctrl+S 手动保存 · 停止输入后自动保存</span>
    </div>
  </footer>
</div>

<script>
(function () {
  /* ── Constants ── */
  const KEY = ${keyJson};

  /* ── Elements ── */
  const html           = document.documentElement;
  const editor         = document.getElementById('editor');
  const statusDot      = document.getElementById('statusDot');
  const statusTxt      = document.getElementById('statusText');
  const charCount      = document.getElementById('charCount');
  const lineCount      = document.getElementById('lineCount');
  const themeBtn       = document.getElementById('themeBtn');
  const copyContentBtn = document.getElementById('copyContentBtn');

  /* ═══════════════════════════════════════════════════════════
     1. Theme toggle — persist to localStorage
  ═══════════════════════════════════════════════════════════ */
  const THEME_KEY = 'cp-theme';
  const ICONS = { dark: '🌙', light: '☀️' };

  function applyTheme(t) {
    html.setAttribute('data-theme', t);
    themeBtn.textContent = t === 'dark' ? ICONS.light : ICONS.dark;
    themeBtn.title = t === 'dark' ? '切换为亮色模式' : '切换为暗色模式';
    try { localStorage.setItem(THEME_KEY, t); } catch (_) {}
  }

  // Initialise from saved pref or system preference
  (function initTheme() {
    let saved;
    try { saved = localStorage.getItem(THEME_KEY); } catch (_) {}
    if (saved === 'dark' || saved === 'light') { applyTheme(saved); return; }
    const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
    applyTheme(prefersDark ? 'dark' : 'light');
  })();

  themeBtn.addEventListener('click', () => {
    const current = html.getAttribute('data-theme');
    applyTheme(current === 'dark' ? 'light' : 'dark');
  });

  /* ═══════════════════════════════════════════════════════════
     2. Copy content button (footer)
  ═══════════════════════════════════════════════════════════ */
  function copyText(text) {
    // Modern async clipboard API
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      return navigator.clipboard.writeText(text);
    }
    // Fallback: create a transient textarea and execCommand
    return new Promise((resolve, reject) => {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.cssText = 'position:fixed;top:-9999px;left:-9999px;opacity:0';
      document.body.appendChild(ta);
      ta.focus();
      ta.select();
      try {
        const ok = document.execCommand('copy');
        document.body.removeChild(ta);
        ok ? resolve() : reject(new Error('execCommand failed'));
      } catch (e) {
        document.body.removeChild(ta);
        reject(e);
      }
    });
  }

  let contentCopyTimer = null;
  copyContentBtn.addEventListener('click', () => {
    copyText(editor.value)
      .then(() => {
        copyContentBtn.classList.add('show-tip');
        clearTimeout(contentCopyTimer);
        contentCopyTimer = setTimeout(() => copyContentBtn.classList.remove('show-tip'), 1800);
      })
      .catch(() => {
        window.prompt('请手动复制内容：', editor.value);
      });
  });

  /* ── Ctrl+C 全文复制（无选区） ── */
    editor.addEventListener('keydown', e=>{
  		if((e.ctrlKey||e.metaKey) && e.key==='c'){
    		if(!window.getSelection().toString()){
      			e.preventDefault();
      			copyText(editor.value);
    		}
  		}
	});

  /* ═══════════════════════════════════════════════════════════
     3. Editor — stats, auto-save, keyboard shortcut
  ═══════════════════════════════════════════════════════════ */
  let saveTimer = null;
  let lastSaved = editor.value;

  window.addEventListener('load', () => {
    setTimeout(() => {
      document.getElementById('loadingOverlay').classList.add('hidden');
      editor.focus();
      editor.selectionStart = editor.selectionEnd = editor.value.length;
    }, 180);
  });

  function updateStats() {
    const t = editor.value;
    charCount.textContent = t.length;
    lineCount.textContent = t === '' ? 1 : t.split('\\n').length;
  }
  updateStats();

  function setStatus(state, label) {
    statusDot.className = 'status-dot ' + state;
    statusTxt.className = 'status-text ' + state;
    statusTxt.textContent = label;
  }

  async function save() {
    const content = editor.value;
    if (content === lastSaved) return;
    setStatus('saving', '保存中…');
    try {
      const res = await fetch('/api/save', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ key: KEY, content })
      });
      if (!res.ok) throw new Error();
      lastSaved = content;
      setStatus('saved', '已保存');
      setTimeout(() => setStatus('', '就绪'), 2000);
    } catch {
      setStatus('error', '保存失败');
    }
  }

  editor.addEventListener('input', () => {
    updateStats();
    setStatus('', '待保存…');
    clearTimeout(saveTimer);
    saveTimer = setTimeout(save, 1200);
  });

  editor.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key === 's') {
      e.preventDefault();
      clearTimeout(saveTimer);
      save();
    }
  });

  window.addEventListener('beforeunload', () => {
    if (editor.value !== lastSaved) {
      navigator.sendBeacon('/api/save', JSON.stringify({ key: KEY, content: editor.value }));
    }
  });
})();
</script>
</body>
</html>`;
}

// ─── Main Handler ─────────────────────────────────────────────────────────────
export default {
  async fetch(request, env) {
    const url  = new URL(request.url);
    const path = url.pathname;

    // ── API: Save ──────────────────────────────────────────────────────────
    if (path === '/api/save' && request.method === 'POST') {
      try {
        const ct  = request.headers.get('content-type') || '';
        const raw = ct.includes('application/json')
          ? await request.json()
          : JSON.parse(await request.text());

        const { key, content } = raw;
        if (!key || typeof content !== 'string') return new Response('Bad Request', { status: 400 });
        if (!isValidKey(key))                    return new Response('Invalid key',  { status: 400 });

        await env.CLIPBOARD.put(key, content, {
          expirationTtl: 60 * 60 * 24 * 30   // 30-day idle expiry; remove for permanent
        });
        return new Response(JSON.stringify({ ok: true }), {
          headers: { 'Content-Type': 'application/json' }
        });
      } catch {
        return new Response('Internal Error', { status: 500 });
      }
    }

    // ── Reserved paths ─────────────────────────────────────────────────────
    if (path === '/favicon.ico')   return new Response(null, { status: 204 });
    if (path.startsWith('/api/'))  return new Response('Not Found', { status: 404 });

    // ── Parse path ─────────────────────────────────────────────────────────
    let segment = path.replace(/^\//, '');
    if (segment === '') segment = 'index';          // root → index

    const isTxt = segment.endsWith('.txt');
    const key   = isTxt ? segment.slice(0, -4) : segment;

    if (!isValidKey(key)) return new Response('Invalid pad key', { status: 400 });

    // Load from KV
    const content = (await env.CLIPBOARD.get(key)) ?? '';

    // ── .txt → plain text readonly ─────────────────────────────────────────
    if (isTxt) {
      return new Response(content, {
        headers: {
          'Content-Type': 'text/plain; charset=UTF-8',
          'Cache-Control': 'no-store',
          'X-Robots-Tag': 'noindex',
        }
      });
    }

    // ── HTML editor ────────────────────────────────────────────────────────
    const html = buildHtml(key, escapeHtml(content));
    return new Response(html, {
      headers: {
        'Content-Type': 'text/html; charset=UTF-8',
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
      }
    });
  }
};
