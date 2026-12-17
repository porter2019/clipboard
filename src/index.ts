/**
 * CloudPaste - Cloudflare Worker Online Clipboard
 * Storage: KV — binding name: CLIPBOARD
 *
 * Routing:
 *   /              → same as /index (editable pad)
 *   /abc           → editable pad for key "abc"
 *   /abc.txt       → raw plain-text readonly output for key "abc"
 *   /manifest.json → PWA manifest
 *   /sw.js         → Service Worker (for PWA)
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

// ─── PWA: Manifest ────────────────────────────────────────────────────────────
const MANIFEST = JSON.stringify({
  name: 'CloudPaste',
  short_name: 'CloudPaste',
  description: 'Online clipboard powered by Cloudflare Workers',
  start_url: '/',
  display: 'standalone',
  background_color: '#0a0a0f',
  theme_color: '#0a0a0f',
  icons: [
    {
      src: 'data:image/png;base64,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',
      sizes: '192x192',
      type: 'image/png',
      purpose: 'any maskable'
    },
    {
      src: 'data:image/png;base64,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',
      sizes: '512x512',
      type: 'image/png',
      purpose: 'any maskable'
    }
  ]
});

// ─── PWA: Service Worker ──────────────────────────────────────────────────────
const SW_JS = `
const CACHE = 'cloudpaste-v1';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (url.pathname.startsWith('/api/') || url.pathname.endsWith('.txt')) return;
  e.respondWith(
    fetch(e.request)
      .then(res => {
        if (url.pathname === '/manifest.json' || url.pathname === '/sw.js') {
          const clone = res.clone();
          caches.open(CACHE).then(c => c.put(e.request, clone));
        }
        return res;
      })
      .catch(() => caches.match(e.request))
  );
});
`.trim();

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

  <!-- PWA -->
  <link rel="manifest" href="/manifest.json" />
  <meta name="theme-color" id="themeColor" content="#0a0a0f" />
  <meta name="mobile-web-app-capable" content="yes" />
  <meta name="apple-mobile-web-app-capable" content="yes" />
  <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />
  <meta name="apple-mobile-web-app-title" content="CloudPaste" />

  <style>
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

    .layout { display: flex; flex-direction: column; height: 100vh; position: relative; z-index: 1; }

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
      font-size: 14px;
      transition: background 0.25s, border-color 0.25s;
    }

    .brand-name {
      font-family: ui-monospace, "SF Mono", "Cascadia Code", "Fira Code", Consolas, monospace;
      font-size: 14px; font-weight: 500; color: var(--text); letter-spacing: 0.05em;
    }

    .header-right { display: flex; align-items: center; gap: 8px; flex-shrink: 0; }

    .theme-btn {
      width: 32px; height: 32px;
      background: var(--surface); border: 1px solid var(--border);
      border-radius: 7px; cursor: pointer;
      display: flex; align-items: center; justify-content: center;
      font-size: 15px; transition: border-color 0.2s, background 0.2s;
      flex-shrink: 0; color: var(--text);
    }
    .theme-btn:hover { border-color: var(--border-glow); background: var(--accent-soft); }

    .raw-link {
      display: flex; align-items: center; gap: 5px;
      font-family: ui-monospace, "SF Mono", Consolas, monospace; font-size: 11px;
      color: var(--muted); text-decoration: none;
      padding: 5px 10px; border: 1px solid var(--border); border-radius: 6px;
      transition: color 0.2s, border-color 0.2s; white-space: nowrap;
    }
    .raw-link:hover { color: var(--text); border-color: var(--border-glow); }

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

    @media (max-width: 640px) {
      header { padding: 10px 14px; }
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
        <span class="btn-tip">已复制</span>
      </button>
      <span class="footer-hint">Ctrl+S 手动保存 · 停止输入后自动保存</span>
    </div>
  </footer>
</div>

<script>
(function () {
  const KEY = ${keyJson};

  const html           = document.documentElement;
  const editor         = document.getElementById('editor');
  const statusDot      = document.getElementById('statusDot');
  const statusTxt      = document.getElementById('statusText');
  const charCount      = document.getElementById('charCount');
  const lineCount      = document.getElementById('lineCount');
  const themeBtn       = document.getElementById('themeBtn');
  const copyContentBtn = document.getElementById('copyContentBtn');
  const themeColorMeta = document.getElementById('themeColor');

  /* ── 1. Theme ── */
  const THEME_KEY = 'cp-theme';
  const THEME_COLORS = { dark: '#0a0a0f', light: '#f5f5f7' };

  function applyTheme(t) {
    html.setAttribute('data-theme', t);
    themeBtn.textContent = t === 'dark' ? '☀️' : '🌙';
    themeBtn.title = t === 'dark' ? '切换为亮色模式' : '切换为暗色模式';
    themeColorMeta.setAttribute('content', THEME_COLORS[t]);
    try { localStorage.setItem(THEME_KEY, t); } catch (_) {}
  }

  (function initTheme() {
    let saved;
    try { saved = localStorage.getItem(THEME_KEY); } catch (_) {}
    if (saved === 'dark' || saved === 'light') { applyTheme(saved); return; }
    applyTheme(window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
  })();

  themeBtn.addEventListener('click', () => {
    applyTheme(html.getAttribute('data-theme') === 'dark' ? 'light' : 'dark');
  });

  /* ── 2. Clipboard helper ── */
  function copyText(text) {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      return navigator.clipboard.writeText(text);
    }
    return new Promise((resolve, reject) => {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.cssText = 'position:fixed;top:-9999px;left:-9999px;opacity:0';
      document.body.appendChild(ta);
      ta.focus(); ta.select();
      try {
        document.execCommand('copy') ? resolve() : reject(new Error('execCommand failed'));
      } catch (e) { reject(e); }
      finally { document.body.removeChild(ta); }
    });
  }

  /* ── 3. Copy content button ── */
  let contentCopyTimer = null;
  copyContentBtn.addEventListener('click', () => {
    copyText(editor.value)
      .then(() => {
        copyContentBtn.classList.add('show-tip');
        clearTimeout(contentCopyTimer);
        contentCopyTimer = setTimeout(() => copyContentBtn.classList.remove('show-tip'), 1800);
      })
      .catch(() => window.prompt('请手动复制内容：', editor.value));
  });

  /* ── Ctrl+C 全文复制（无选区时） ── */
  editor.addEventListener('keydown', e => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'c') {
      if (!window.getSelection().toString()) {
        e.preventDefault();
        copyText(editor.value);
      }
    }
  });

  /* ── 4. Editor stats + auto-save ── */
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

  /* ── 5. Register Service Worker ── */
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('/sw.js').catch(() => {});
    });
  }
})();
</script>
</body>
</html>`;
}

// ─── Main Handler ─────────────────────────────────────────────────────────────
export default {
  async fetch(request, env, ctx) {
    const url  = new URL(request.url);
    const path = url.pathname;

    // ── PWA: Manifest ──────────────────────────────────────────────────────
    if (path === '/manifest.json') {
      return new Response(MANIFEST, {
        headers: {
          'Content-Type': 'application/manifest+json',
          'Cache-Control': 'public, max-age=86400',
        }
      });
    }

    // ── PWA: Service Worker ────────────────────────────────────────────────
    if (path === '/sw.js') {
      return new Response(SW_JS, {
        headers: {
          'Content-Type': 'application/javascript',
          'Cache-Control': 'no-cache',
          'Service-Worker-Allowed': '/',
        }
      });
    }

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
          expirationTtl: 60 * 60 * 24 * 30
        });

				// 清除该 key 对应的缓存（HTML + .txt）
				try {
					await ctx.cache.purge({ tags: [`pad:${key}`] });
				} catch (e) {
					console.error('cache purge failed', e);
				}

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
    if (segment === '') segment = 'index';

    const isTxt = segment.endsWith('.txt');
    const key   = isTxt ? segment.slice(0, -4) : segment;

    if (!isValidKey(key)) return new Response('Invalid pad key', { status: 400 });

    const content = (await env.CLIPBOARD.get(key)) ?? '';

    // ── .txt → plain text readonly ─────────────────────────────────────────
    if (isTxt) {
      return new Response(content, {
        headers: {
          'Content-Type': 'text/plain; charset=UTF-8',
          "Cache-Control": "public, max-age=300, stale-while-revalidate=3600",
					'Cache-Tag': `pad:${key}`,
          'X-Robots-Tag': 'noindex',
        }
      });
    }

    // ── HTML editor ────────────────────────────────────────────────────────
    const html = buildHtml(key, escapeHtml(content));
    return new Response(html, {
      headers: {
        'Content-Type': 'text/html; charset=UTF-8',
        "Cache-Control": "public, max-age=300, stale-while-revalidate=3600",
				'Cache-Tag': `pad:${key}`,
        'X-Content-Type-Options': 'nosniff',
      }
    });
  }
};
