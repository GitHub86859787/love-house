const $ = id => document.getElementById(id);
let glossary = {}, host = '';

async function load() {
  const s = await chrome.storage.local.get(['glossary', 'enabled', 'disabledHosts', 'lastReaderSync']);
  glossary = s.glossary || {};
  $('enabled').checked = s.enabled !== false;
  $('hostOff').checked = (s.disabledHosts || []).includes(host);
  $('count').textContent = `共 ${Object.keys(glossary).length} 个词`;
  $('sync').textContent = s.lastReaderSync
    ? `上次从阅读器同步：${new Date(s.lastReaderSync).toLocaleString()}`
    : '还没从阅读器同步过 —— 在 Chrome 里打开一次阅读器页面即可';
  renderList();
}

function renderList() {
  const q = $('q').value.trim().toLowerCase();
  const terms = Object.keys(glossary).filter(t => !q || t.toLowerCase().includes(q)).sort();
  $('list').innerHTML = '';
  terms.slice(0, 300).forEach(t => {
    const li = document.createElement('li');
    const name = document.createElement('span');
    name.textContent = t;
    const tag = document.createElement('span');
    tag.className = 'tag';
    tag.textContent = glossary[t]._from === 'reader' ? '阅读器' : '手动';
    name.appendChild(tag);
    const del = document.createElement('button');
    del.textContent = '删除';
    del.onclick = async () => {
      delete glossary[t];
      await chrome.storage.local.set({ glossary });
      load();
    };
    li.append(name, del);
    $('list').appendChild(li);
  });
}

$('q').oninput = renderList;
$('enabled').onchange = e => chrome.storage.local.set({ enabled: e.target.checked });
$('hostOff').onchange = async e => {
  const { disabledHosts = [] } = await chrome.storage.local.get('disabledHosts');
  const next = disabledHosts.filter(h => h !== host);
  if (e.target.checked) next.push(host);
  chrome.storage.local.set({ disabledHosts: next });
};

$('import').onclick = () => $('file').click();
$('file').onchange = async e => {
  const f = e.target.files[0];
  if (!f) return;
  try {
    const data = JSON.parse(await f.text());
    // Accept a full reader backup ({glossary: {...}}) or a bare glossary object.
    const incoming = data.glossary || data;
    let n = 0;
    for (const [t, entry] of Object.entries(incoming)) {
      if (!entry || typeof entry !== 'object' || !entry.versions) continue;
      const mine = glossary[t] && glossary[t].versions && glossary[t].versions.mine;
      glossary[t] = { versions: { ...entry.versions }, _from: entry._from || 'reader' };
      if (mine) glossary[t].versions.mine = mine;
      n++;
    }
    await chrome.storage.local.set({ glossary });
    alert(`导入了 ${n} 个词`);
    load();
  } catch (err) {
    alert('这个文件读不了：' + err.message);
  }
  e.target.value = '';
};

$('export').onclick = () => {
  const blob = new Blob([JSON.stringify({ glossary }, null, 1)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `随身词典-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
};

$('clear').onclick = async () => {
  if (!confirm('清空随身词典里的所有词？（阅读器里的不会受影响，下次打开阅读器会再同步回来）')) return;
  glossary = {};
  await chrome.storage.local.set({ glossary });
  load();
};

chrome.tabs.query({ active: true, currentWindow: true }, tabs => {
  try { host = new URL(tabs[0].url).hostname || 'file'; } catch (e) { host = ''; }
  $('host').textContent = host || '此页';
  load();
});
