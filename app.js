const STORAGE_KEYS = {
  URL: 'tb_api_url',
  PIN: 'tb_pin',
  CACHE: 'tb_cache_items'
};

let allItems = [];
let toastTimer = null;

// Elements
const els = {
  pageTitle: document.getElementById('pageTitle'),
  refreshBtn: document.getElementById('refreshBtn'),
  settingsBtn: document.getElementById('settingsBtn'),
  setupBanner: document.getElementById('setupBanner'),
  openSetupFromBanner: document.getElementById('openSetupFromBanner'),
  tabBtns: document.querySelectorAll('.tab-btn'),
  tabAdd: document.getElementById('tabAdd'),
  tabMonthly: document.getElementById('tabMonthly'),
  addForm: document.getElementById('addForm'),
  addDate: document.getElementById('addDate'),
  addItems: document.getElementById('addItems'),
  addHkd: document.getElementById('addHkd'),
  submitAddBtn: document.getElementById('submitAddBtn'),
  recentMonthBadge: document.getElementById('recentMonthBadge'),
  recentList: document.getElementById('recentList'),
  monthInput: document.getElementById('monthInput'),
  prevMonthBtn: document.getElementById('prevMonthBtn'),
  nextMonthBtn: document.getElementById('nextMonthBtn'),
  monthlyTotal: document.getElementById('monthlyTotal'),
  monthlyCount: document.getElementById('monthlyCount'),
  monthlyList: document.getElementById('monthlyList'),
  settingsModal: document.getElementById('settingsModal'),
  settingsForm: document.getElementById('settingsForm'),
  cfgUrl: document.getElementById('cfgUrl'),
  cfgPin: document.getElementById('cfgPin'),
  closeSettingsBtn: document.getElementById('closeSettingsBtn'),
  saveSettingsBtn: document.getElementById('saveSettingsBtn'),
  editModal: document.getElementById('editModal'),
  editForm: document.getElementById('editForm'),
  editRow: document.getElementById('editRow'),
  editDate: document.getElementById('editDate'),
  editItems: document.getElementById('editItems'),
  editHkd: document.getElementById('editHkd'),
  closeEditBtn: document.getElementById('closeEditBtn'),
  deleteItemBtn: document.getElementById('deleteItemBtn'),
  saveEditBtn: document.getElementById('saveEditBtn'),
  toast: document.getElementById('toast')
};

function normalizeDateStr(val) {
  const s = String(val || '').trim();
  if (!s) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const parsed = new Date(s);
  if (!isNaN(parsed.getTime())) {
    const y = parsed.getFullYear();
    const m = String(parsed.getMonth() + 1).padStart(2, '0');
    const d = String(parsed.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
  return s;
}

const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function formatDisplayDate(isoDate) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate || '');
  if (!m) return isoDate || '';
  const mon = MONTH_NAMES[Number(m[2]) - 1] || m[2];
  return `${m[1]}-${mon}-${m[3]}`;
}

function getTodayStr() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getCurrentMonthStr() {
  return getTodayStr().slice(0, 7);
}

function formatHKD(num) {
  const val = Number(num) || 0;
  return 'HK$' + val.toLocaleString('en-HK', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });
}

function showToast(msg) {
  els.toast.textContent = msg;
  els.toast.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    els.toast.classList.add('hidden');
  }, 2400);
}

function getConfig() {
  return {
    url: (localStorage.getItem(STORAGE_KEYS.URL) || '').trim(),
    pin: (localStorage.getItem(STORAGE_KEYS.PIN) || '').trim()
  };
}

function isConfigured() {
  const { url, pin } = getConfig();
  return Boolean(url && pin);
}

function updateSetupBanner() {
  if (isConfigured()) {
    els.setupBanner.classList.add('hidden');
  } else {
    els.setupBanner.classList.remove('hidden');
  }
}

async function apiGetAll() {
  const { url, pin } = getConfig();
  if (!url || !pin) return;

  els.refreshBtn.classList.add('spinning');
  try {
    const reqUrl = `${url}${url.includes('?') ? '&' : '?'}pin=${encodeURIComponent(pin)}`;
    const res = await fetch(reqUrl, { method: 'GET' });
    const data = await res.json();
    if (!data.ok) {
      throw new Error(data.error || '讀取失敗');
    }
    const rawList = Array.isArray(data.items) ? data.items : [];
    allItems = rawList.map((i) => ({ ...i, date: normalizeDateStr(i.date) }));
    localStorage.setItem(STORAGE_KEYS.CACHE, JSON.stringify(allItems));
    renderAll();
  } finally {
    els.refreshBtn.classList.remove('spinning');
  }
}

async function apiPost(payload) {
  const { url, pin } = getConfig();
  if (!url || !pin) {
    throw new Error('請先設定 Apps Script 網址與密碼');
  }
  const res = await fetch(url, {
    method: 'POST',
    // Use text/plain to avoid CORS preflight OPTIONS on Google Apps Script
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({ ...payload, pin })
  });
  const data = await res.json();
  if (!data.ok) {
    throw new Error(data.error || '操作失敗');
  }
  return data;
}

function renderAll() {
  renderRecent();
  renderMonthly();
}

function createExpenseRowEl(item) {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'expense-row';

  const info = document.createElement('div');
  info.className = 'expense-info';

  const title = document.createElement('div');
  title.className = 'expense-title';
  title.textContent = item.items || '(無項目名稱)';

  const date = document.createElement('div');
  date.className = 'expense-date';
  date.textContent = formatDisplayDate(item.date);

  info.appendChild(title);
  info.appendChild(date);

  const amt = document.createElement('div');
  amt.className = 'expense-amount';
  amt.textContent = formatHKD(item.hkd);

  btn.appendChild(info);
  btn.appendChild(amt);
  btn.addEventListener('click', () => openEditModal(item));
  return btn;
}

function renderRecent() {
  const sorted = [...allItems].sort((a, b) => {
    if (a.date !== b.date) return b.date.localeCompare(a.date);
    return b.row - a.row;
  });

  const curMonth = getCurrentMonthStr();
  const monthSum = allItems
    .filter((i) => i.date.startsWith(curMonth))
    .reduce((sum, i) => sum + (Number(i.hkd) || 0), 0);
  els.recentMonthBadge.textContent = `本月累計 ${formatHKD(monthSum)}`;

  els.recentList.innerHTML = '';
  const recent = sorted.slice(0, 6);
  if (recent.length === 0) {
    els.recentList.innerHTML = '<div class="empty-state">尚無資料，請先新增一筆或同步試算表</div>';
    return;
  }
  recent.forEach((item) => els.recentList.appendChild(createExpenseRowEl(item)));
}

function renderMonthly() {
  const targetMonth = els.monthInput.value || getCurrentMonthStr();
  const filtered = allItems
    .filter((i) => i.date.startsWith(targetMonth))
    .sort((a, b) => {
      if (a.date !== b.date) return b.date.localeCompare(a.date);
      return b.row - a.row;
    });

  const total = filtered.reduce((sum, i) => sum + (Number(i.hkd) || 0), 0);
  els.monthlyTotal.textContent = formatHKD(total);
  els.monthlyCount.textContent = `共 ${filtered.length} 筆`;

  els.monthlyList.innerHTML = '';
  if (filtered.length === 0) {
    els.monthlyList.innerHTML = '<div class="empty-state">本月尚無支出紀錄</div>';
    return;
  }
  filtered.forEach((item) => els.monthlyList.appendChild(createExpenseRowEl(item)));
}

function shiftMonth(delta) {
  const [y, m] = (els.monthInput.value || getCurrentMonthStr()).split('-').map(Number);
  const dt = new Date(y, m - 1 + delta, 1);
  const nextY = dt.getFullYear();
  const nextM = String(dt.getMonth() + 1).padStart(2, '0');
  els.monthInput.value = `${nextY}-${nextM}`;
  renderMonthly();
}

function switchTab(tabName) {
  els.tabBtns.forEach((b) => {
    b.classList.toggle('active', b.dataset.tab === tabName);
  });
  els.tabAdd.classList.toggle('active', tabName === 'add');
  els.tabMonthly.classList.toggle('active', tabName === 'monthly');
  els.pageTitle.textContent = tabName === 'add' ? '淘寶記帳' : '按月支出';
}

function openSettingsModal() {
  const { url, pin } = getConfig();
  els.cfgUrl.value = url;
  els.cfgPin.value = pin;
  els.settingsModal.classList.remove('hidden');
}

function closeSettingsModal() {
  els.settingsModal.classList.add('hidden');
}

function openEditModal(item) {
  els.editRow.value = item.row;
  els.editDate.value = item.date;
  els.editItems.value = item.items;
  els.editHkd.value = item.hkd;
  els.editModal.classList.remove('hidden');
}

function closeEditModal() {
  els.editModal.classList.add('hidden');
}

// Event Listeners
els.tabBtns.forEach((btn) => {
  btn.addEventListener('click', () => switchTab(btn.dataset.tab));
});

els.refreshBtn.addEventListener('click', async () => {
  if (!isConfigured()) {
    openSettingsModal();
    return;
  }
  try {
    await apiGetAll();
    showToast('已同步最新資料');
  } catch (err) {
    showToast('同步失敗：' + err.message);
  }
});

els.settingsBtn.addEventListener('click', openSettingsModal);
els.openSetupFromBanner.addEventListener('click', openSettingsModal);
els.closeSettingsBtn.addEventListener('click', closeSettingsModal);
els.settingsModal.querySelector('.modal-backdrop').addEventListener('click', closeSettingsModal);

els.closeEditBtn.addEventListener('click', closeEditModal);
els.editModal.querySelector('.modal-backdrop').addEventListener('click', closeEditModal);

els.monthInput.addEventListener('change', renderMonthly);
els.prevMonthBtn.addEventListener('click', () => shiftMonth(-1));
els.nextMonthBtn.addEventListener('click', () => shiftMonth(1));

els.settingsForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const url = els.cfgUrl.value.trim();
  const pin = els.cfgPin.value.trim();
  localStorage.setItem(STORAGE_KEYS.URL, url);
  localStorage.setItem(STORAGE_KEYS.PIN, pin);
  updateSetupBanner();

  els.saveSettingsBtn.disabled = true;
  els.saveSettingsBtn.textContent = '連線測試中...';
  try {
    await apiGetAll();
    closeSettingsModal();
    showToast('連線成功，已載入資料');
  } catch (err) {
    showToast('連線失敗：' + err.message);
  } finally {
    els.saveSettingsBtn.disabled = false;
    els.saveSettingsBtn.textContent = '儲存並測試連線';
  }
});

els.addForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  if (!isConfigured()) {
    openSettingsModal();
    return;
  }

  const date = els.addDate.value;
  const items = els.addItems.value.trim();
  const hkd = parseFloat(els.addHkd.value);

  if (!date || !items || isNaN(hkd) || hkd < 0) {
    showToast('請完整填寫日期、項目與金額');
    return;
  }

  els.submitAddBtn.disabled = true;
  els.submitAddBtn.textContent = '寫入中...';
  try {
    await apiPost({ action: 'add', date, items, hkd });
    els.addItems.value = '';
    els.addHkd.value = '';
    await apiGetAll();
    showToast('已寫入 Google Sheet');
  } catch (err) {
    showToast('寫入失敗：' + err.message);
  } finally {
    els.submitAddBtn.disabled = false;
    els.submitAddBtn.textContent = '寫入 Google Sheet';
  }
});

els.editForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const row = Number(els.editRow.value);
  const date = els.editDate.value;
  const items = els.editItems.value.trim();
  const hkd = parseFloat(els.editHkd.value);

  els.saveEditBtn.disabled = true;
  els.saveEditBtn.textContent = '儲存中...';
  try {
    await apiPost({ action: 'update', row, date, items, hkd });
    closeEditModal();
    await apiGetAll();
    showToast('已更新紀錄');
  } catch (err) {
    showToast('更新失敗：' + err.message);
  } finally {
    els.saveEditBtn.disabled = false;
    els.saveEditBtn.textContent = '儲存修改';
  }
});

els.deleteItemBtn.addEventListener('click', async () => {
  const row = Number(els.editRow.value);
  const itemText = els.editItems.value;
  if (!confirm(`確定要刪除「${itemText}」嗎？此操作會同步從 Google Sheet 移除。`)) {
    return;
  }

  els.deleteItemBtn.disabled = true;
  try {
    await apiPost({ action: 'delete', row });
    closeEditModal();
    await apiGetAll();
    showToast('已刪除紀錄');
  } catch (err) {
    showToast('刪除失敗：' + err.message);
  } finally {
    els.deleteItemBtn.disabled = false;
  }
});

// Init
(function init() {
  els.addDate.value = getTodayStr();
  els.monthInput.value = getCurrentMonthStr();
  updateSetupBanner();

  const cached = localStorage.getItem(STORAGE_KEYS.CACHE);
  if (cached) {
    try {
      const parsedCache = JSON.parse(cached) || [];
      allItems = parsedCache.map((i) => ({ ...i, date: normalizeDateStr(i.date) }));
      renderAll();
    } catch {}
  }

  if (isConfigured()) {
    apiGetAll().catch((err) => showToast('背景同步失敗：' + err.message));
  }

  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }
})();
