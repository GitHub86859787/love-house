// Right-click a selection → "加入随身词典". The editor itself lives in the
// content script so it can appear on the page right next to the selection.
chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.create({
    id: 'lhg-add',
    title: '加入随身词典：「%s」',
    contexts: ['selection']
  });
});

chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId !== 'lhg-add' || !tab || tab.id == null) return;
  chrome.tabs.sendMessage(tab.id, { type: 'lhg-add', text: (info.selectionText || '').trim() })
    .catch(() => {}); // pages where content scripts can't run (chrome://, web store)
});
