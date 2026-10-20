// 随身词典 — content script.
// 1. On the reader page itself: copy its glossary (localStorage 'iq_glossary')
//    into extension storage, so every other site can use it.
// 2. On any other page: underline every known term; click one to see its
//    explanation in a small popup.
(() => {
  if (window.__lhgLoaded) return;
  window.__lhgLoaded = true;

  const STYLE_LABELS = {
    plain: '大白话版',
    precise: '精确版',
    firstprinciples: '第一性原理版',
    firstprinciples_plain: '第一性原理·白话',
    origin: '溯源版',
    origin_plain: '溯源·白话',
    example: '🌰 举例',
    profile: '人物',
    main: '解释',
    mine: '我的注释'
  };
  const STYLE_ORDER = Object.keys(STYLE_LABELS);
  const SKIP_SELECTOR = 'script,style,noscript,textarea,input,select,option,code,pre,svg,math,' +
    '[contenteditable=""],[contenteditable="true"],.lhg-mark,#lhg-host';

  let glossary = {};
  let enabled = true;
  let disabledHosts = [];
  let matcher = null;   // { re, byLower }
  let observer = null;

  const host = location.hostname || 'file';
  const isActive = () => enabled && !disabledHosts.includes(host) && !isReaderPage();

  // ---------- reader page sync ----------

  function readerGlossaryRaw() {
    try { return localStorage.getItem('iq_glossary'); } catch (e) { return null; }
  }
  // file:// pages all share one localStorage in Chrome, so the key alone isn't
  // enough — also require the reader's own glossary popup in the DOM.
  function isReaderPage() {
    return !!document.getElementById('glossaryModalBody') && readerGlossaryRaw() !== null;
  }

  let lastSynced = null;
  async function syncFromReader() {
    const raw = readerGlossaryRaw();
    if (raw === null || raw === lastSynced) return;
    lastSynced = raw;
    let fromReader;
    try { fromReader = JSON.parse(raw) || {}; } catch (e) { return; }
    const { glossary: stored = {} } = await chrome.storage.local.get('glossary');
    // Terms that came from the reader follow the reader (incl. deletions);
    // terms added by hand in the extension are kept untouched.
    for (const t of Object.keys(stored)) {
      if (stored[t]._from === 'reader' && !(t in fromReader)) delete stored[t];
    }
    for (const [t, entry] of Object.entries(fromReader)) {
      if (!entry || !entry.versions) continue;
      const mine = stored[t] && stored[t].versions && stored[t].versions.mine;
      stored[t] = { versions: { ...entry.versions }, _from: 'reader' };
      if (mine) stored[t].versions.mine = mine;
    }
    await chrome.storage.local.set({ glossary: stored, lastReaderSync: Date.now() });
  }

  // ---------- matching ----------

  function escapeRe(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }

  function buildMatcher() {
    const terms = Object.keys(glossary).filter(t => t.trim());
    if (!terms.length) return null;
    terms.sort((a, b) => b.length - a.length); // "硅谷" wins over "硅"
    const byLower = {};
    terms.forEach(t => { if (!(t.toLowerCase() in byLower)) byLower[t.toLowerCase()] = t; });
    // Latin words need word boundaries ("art" must not light up inside "start");
    // CJK terms have no spaces, so they match anywhere.
    const parts = terms.map(t => /^[A-Za-z0-9]/.test(t) && /[A-Za-z0-9]$/.test(t)
      ? '(?<![A-Za-z0-9])' + escapeRe(t) + '(?![A-Za-z0-9])'
      : escapeRe(t));
    return { re: new RegExp(parts.join('|'), 'gi'), byLower };
  }

  function lookup(text) {
    if (!matcher) return null;
    return matcher.byLower[text.toLowerCase()] || null;
  }

  function markIn(root, excludeTerm) {
    if (!matcher || !root) return;
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
      acceptNode(n) {
        if (!n.nodeValue || !n.nodeValue.trim()) return NodeFilter.FILTER_REJECT;
        const p = n.parentElement;
        if (!p || p.closest(SKIP_SELECTOR)) return NodeFilter.FILTER_REJECT;
        return NodeFilter.FILTER_ACCEPT;
      }
    });
    const nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);

    const re = matcher.re;
    for (const node of nodes) {
      const text = node.nodeValue;
      re.lastIndex = 0;
      let m, last = 0, frag = null;
      while ((m = re.exec(text))) {
        const term = lookup(m[0]);
        if (!term || term === excludeTerm) continue;
        frag = frag || document.createDocumentFragment();
        if (m.index > last) frag.appendChild(document.createTextNode(text.slice(last, m.index)));
        const span = document.createElement('span');
        span.className = 'lhg-mark';
        span.dataset.lhgTerm = term;
        span.textContent = m[0];
        frag.appendChild(span);
        last = m.index + m[0].length;
      }
      if (!frag) continue;
      if (last < text.length) frag.appendChild(document.createTextNode(text.slice(last)));
      node.parentNode.replaceChild(frag, node);
    }
  }

  function unmarkAll() {
    const parents = new Set();
    document.querySelectorAll('.lhg-mark').forEach(span => {
      parents.add(span.parentNode);
      span.replaceWith(document.createTextNode(span.textContent));
    });
    parents.forEach(p => p && p.normalize());
  }

  // Our own DOM edits must not re-trigger the observer.
  function withoutObserver(fn) {
    if (observer) observer.disconnect();
    try { fn(); } finally { if (observer && isActive()) startObserver(); }
  }

  let pending = new Set(), timer = null;
  function startObserver() {
    if (!observer) {
      observer = new MutationObserver(muts => {
        for (const mu of muts) mu.addedNodes.forEach(n => {
          if (n.nodeType === 1 || n.nodeType === 3) pending.add(n);
        });
        if (pending.size && !timer) timer = setTimeout(flushPending, 400);
      });
    }
    observer.observe(document.body, { childList: true, subtree: true });
  }
  function flushPending() {
    timer = null;
    const nodes = [...pending]; pending.clear();
    if (!isActive()) return;
    withoutObserver(() => nodes.forEach(n => {
      if (!n.isConnected) return;
      if (n.nodeType === 3) { if (n.parentElement) markIn(n.parentElement); }
      else markIn(n);
    }));
  }

  function refresh() {
    matcher = buildMatcher();
    withoutObserver(() => {
      unmarkAll();
      if (isActive()) markIn(document.body);
    });
    if (!isActive() && observer) observer.disconnect();
  }

  // ---------- popup UI (shadow DOM so page CSS can't touch it) ----------

  let shadow = null, box = null;
  let hist = [], histPos = -1, activeStyle = null;

  function ensureUI() {
    if (shadow) return;
    const hostEl = document.createElement('div');
    hostEl.id = 'lhg-host';
    hostEl.style.cssText = 'all:initial;position:fixed;z-index:2147483647;top:0;left:0;';
    document.documentElement.appendChild(hostEl);
    shadow = hostEl.attachShadow({ mode: 'open' });
    shadow.innerHTML = `
      <style>
        .box { position: fixed; width: min(380px, calc(100vw - 24px)); max-height: min(60vh, 480px);
          display: none; flex-direction: column; background: #14110d; color: #e8dcc8;
          border: 1px solid rgba(196,162,101,.35); border-radius: 12px;
          box-shadow: 0 12px 40px rgba(0,0,0,.45); font: 14px/1.75 'Noto Serif SC', 'PingFang SC', 'Microsoft YaHei', serif; }
        .box.open { display: flex; }
        .head { display: flex; align-items: center; gap: 6px; padding: 10px 12px 6px; }
        .term { flex: 1; font-size: 17px; font-weight: 700; color: #e0c88a; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
        button { all: unset; cursor: pointer; color: #8a7d6b; padding: 2px 6px; border-radius: 6px; font-size: 13px; }
        button:hover { color: #e0c88a; background: rgba(196,162,101,.12); }
        button[disabled] { opacity: .3; pointer-events: none; }
        .tabs { display: flex; flex-wrap: wrap; gap: 4px; padding: 0 12px 6px; }
        .tab { border: 1px solid rgba(196,162,101,.25); font-size: 12px; }
        .tab.on { color: #14110d; background: #c4a265; border-color: #c4a265; }
        .body { overflow-y: auto; padding: 4px 14px 14px; }
        .body p { margin: 0 0 .7em; }
        .body h4 { margin: .6em 0 .3em; color: #e0c88a; font-size: 14px; }
        .body li { margin-left: 1.2em; }
        .body b { color: #f0e2c4; }
        .lhg-mark { border-bottom: 1.5px dotted #c4a265; cursor: pointer; }
        .lhg-mark:hover { background: rgba(196,162,101,.2); }
        input, textarea { box-sizing: border-box; width: 100%; background: rgba(255,255,255,.05); color: #e8dcc8;
          border: 1px solid rgba(196,162,101,.3); border-radius: 8px; padding: 6px 8px; font: inherit; margin-bottom: 8px; }
        textarea { min-height: 140px; resize: vertical; }
        .row { display: flex; justify-content: flex-end; gap: 8px; }
        .primary { background: #c4a265; color: #14110d; padding: 4px 14px; }
        .primary:hover { background: #e0c88a; color: #14110d; }
        .hint { color: #8a7d6b; font-size: 12px; margin-bottom: 6px; }
      </style>
      <div class="box"></div>`;
    box = shadow.querySelector('.box');
    shadow.addEventListener('click', onShadowClick);
  }

  function escapeHtml(s) {
    return s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  // Light markdown: headings, bullets, **bold**, blank-line paragraphs.
  function renderText(text) {
    const inline = s => escapeHtml(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');
    return String(text || '').split(/\n{2,}/).map(block => block.split('\n').map(line => {
      const t = line.trim();
      if (!t) return '';
      if (/^#{1,6}\s/.test(t)) return '<h4>' + inline(t.replace(/^#+\s*/, '')) + '</h4>';
      if (/^[-*•]\s/.test(t)) return '<li>' + inline(t.replace(/^[-*•]\s*/, '')) + '</li>';
      return '<p>' + inline(t) + '</p>';
    }).join('')).join('');
  }

  function availableStyles(entry) {
    const v = (entry && entry.versions) || {};
    const keys = STYLE_ORDER.filter(k => v[k]);
    Object.keys(v).forEach(k => { if (v[k] && !keys.includes(k)) keys.push(k); });
    return keys;
  }

  function placeNear(rect) {
    const w = box.offsetWidth, h = box.offsetHeight;
    let left = Math.min(Math.max(8, rect.left), window.innerWidth - w - 8);
    let top = rect.bottom + 8;
    if (top + h > window.innerHeight - 8) top = Math.max(8, rect.top - h - 8);
    box.style.left = left + 'px';
    box.style.top = top + 'px';
  }

  function openTerm(term, rect, fromHistory) {
    ensureUI();
    const entry = glossary[term];
    if (!entry) return;
    if (!fromHistory) {
      hist = hist.slice(0, histPos + 1);
      hist.push(term);
      histPos = hist.length - 1;
    }
    const styles = availableStyles(entry);
    if (!styles.includes(activeStyle)) activeStyle = styles[0];
    box.innerHTML = `
      <div class="head">
        <button data-act="back" ${histPos > 0 ? '' : 'disabled'}>‹</button>
        <button data-act="fwd" ${histPos < hist.length - 1 ? '' : 'disabled'}>›</button>
        <div class="term"></div>
        <button data-act="edit" title="写我自己的注释">✎</button>
        <button data-act="close" title="关闭 (Esc)">✕</button>
      </div>
      <div class="tabs">${styles.length > 1 ? styles.map(k =>
        `<button class="tab ${k === activeStyle ? 'on' : ''}" data-style="${escapeHtml(k)}">${escapeHtml(STYLE_LABELS[k] || k)}</button>`
      ).join('') : ''}</div>
      <div class="body">${renderText(entry.versions[activeStyle])}</div>`;
    box.querySelector('.term').textContent = term;
    box.dataset.term = term;
    markIn(box.querySelector('.body'), term); // terms inside an explanation are clickable too
    box.classList.add('open');
    if (rect) placeNear(rect);
  }

  function openEditor(term, rect) {
    ensureUI();
    const existing = (glossary[term] && glossary[term].versions && glossary[term].versions.mine) || '';
    box.innerHTML = `
      <div class="head"><div class="term">加入随身词典</div><button data-act="close">✕</button></div>
      <div class="body">
        <div class="hint">以后任何网页出现这个词，都会加下划线，点一下就能看到你写的解释。</div>
        <input class="f-term" placeholder="词">
        <textarea class="f-def" placeholder="这个词的意思…（支持 **加粗**、- 列表）"></textarea>
        <div class="row">
          ${glossary[term] ? '<button data-act="delete">删除这个词</button>' : ''}
          <button class="primary" data-act="save">保存</button>
        </div>
      </div>`;
    box.querySelector('.f-term').value = term || '';
    box.querySelector('.f-def').value = existing;
    box.dataset.term = term || '';
    box.classList.add('open');
    placeNear(rect || { left: window.innerWidth / 2 - 190, top: 80, bottom: 80 });
    (term ? box.querySelector('.f-def') : box.querySelector('.f-term')).focus();
  }

  function closeBox() {
    if (box) box.classList.remove('open');
    hist = []; histPos = -1;
  }

  async function saveFromEditor() {
    const term = box.querySelector('.f-term').value.trim();
    const def = box.querySelector('.f-def').value.trim();
    if (!term || !def) return;
    const { glossary: stored = {} } = await chrome.storage.local.get('glossary');
    const entry = stored[term] || { versions: {}, _from: 'manual' };
    entry.versions.mine = def;
    stored[term] = entry;
    await chrome.storage.local.set({ glossary: stored });
    activeStyle = 'mine';
    glossary = stored; matcher = buildMatcher();
    openTerm(term, box.getBoundingClientRect());
  }

  async function deleteTerm(term) {
    const { glossary: stored = {} } = await chrome.storage.local.get('glossary');
    if (!stored[term]) return;
    if (stored[term]._from === 'reader') {
      // Reader terms come back on the next sync; only drop the personal note.
      delete stored[term].versions.mine;
    } else {
      delete stored[term];
    }
    await chrome.storage.local.set({ glossary: stored });
    closeBox();
  }

  function onShadowClick(e) {
    const t = e.target.closest('[data-act],[data-style],.lhg-mark');
    if (!t) return;
    const term = box.dataset.term;
    if (t.classList.contains('lhg-mark')) {
      openTerm(t.dataset.lhgTerm, null);
    } else if (t.dataset.style) {
      activeStyle = t.dataset.style;
      openTerm(term, null, true);
    } else switch (t.dataset.act) {
      case 'close': closeBox(); break;
      case 'back': histPos--; openTerm(hist[histPos], null, true); break;
      case 'fwd': histPos++; openTerm(hist[histPos], null, true); break;
      case 'edit': openEditor(term, box.getBoundingClientRect()); break;
      case 'save': saveFromEditor(); break;
      case 'delete': deleteTerm(term); break;
    }
  }

  // Clicks on underlined words. Capture phase + preventDefault so a term
  // inside a link opens the explanation instead of navigating away.
  document.addEventListener('click', e => {
    const mark = e.target.closest && e.target.closest('.lhg-mark');
    if (mark) {
      e.preventDefault();
      e.stopPropagation();
      hist = []; histPos = -1;
      openTerm(mark.dataset.lhgTerm, mark.getBoundingClientRect());
      return;
    }
    if (box && box.classList.contains('open') && !e.composedPath().includes(box)) closeBox();
  }, true);
  document.addEventListener('keydown', e => { if (e.key === 'Escape') closeBox(); });

  chrome.runtime.onMessage.addListener(msg => {
    if (msg.type !== 'lhg-add') return;
    const sel = window.getSelection();
    const rect = sel && sel.rangeCount ? sel.getRangeAt(0).getBoundingClientRect() : null;
    openEditor(msg.text, rect);
  });

  // ---------- boot ----------

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== 'local') return;
    if (changes.glossary) glossary = changes.glossary.newValue || {};
    if (changes.enabled) enabled = changes.enabled.newValue !== false;
    if (changes.disabledHosts) disabledHosts = changes.disabledHosts.newValue || [];
    if (changes.glossary || changes.enabled || changes.disabledHosts) refresh();
  });

  (async () => {
    if (isReaderPage()) {
      await syncFromReader();
      // The reader writes new terms while you read — pick them up as they appear.
      setInterval(syncFromReader, 4000);
      document.addEventListener('visibilitychange', () => { if (document.hidden) syncFromReader(); });
    }
    const s = await chrome.storage.local.get(['glossary', 'enabled', 'disabledHosts']);
    glossary = s.glossary || {};
    enabled = s.enabled !== false;
    disabledHosts = s.disabledHosts || [];
    matcher = buildMatcher();
    if (isActive() && document.body) {
      withoutObserver(() => markIn(document.body));
    }
  })();
})();
