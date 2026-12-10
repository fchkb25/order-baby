import {
  code39Svg, normalizeCarrier, isValidCarrier,
  normalizeTaxId, isValidTaxId, normalizePhone, isValidPhone, formatPhone, parseOrder,
  PHRASE_GROUPS, phraseGroup,
} from './lib.js';

// ───────── 資料（只存在這支手機的 localStorage）─────────
const KEY = 'orderbaby.v1';
const SAMPLE_PHRASES = ['大杯', '中杯', '半糖', '微糖', '無糖', '少冰', '微冰', '去冰', '熱的', '焙烏龍'];
// 第一版的範例片語；使用者沒改過的話，自動換成新的範例
const OLD_SAMPLE_PHRASES = ['大杯', '中杯', '半糖', '微糖', '無糖', '少冰', '去冰', '熱的', '內用', '外帶', '不要袋子', '不要吸管', '不要餐具'];

function blank() {
  return {
    phrases: [], favorites: [], carrier: '', phone: '', taxId: '',
    draft: '', useCarrier: true, usePhone: true, brightTipSeen: false,
  };
}

function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const d = sanitize(JSON.parse(raw));
      if (d.phrases.join('|') === OLD_SAMPLE_PHRASES.join('|')) d.phrases = [...SAMPLE_PHRASES];
      return d;
    }
  } catch { /* 私密模式或讀取失敗 → 用預設值 */ }
  return { ...blank(), phrases: [...SAMPLE_PHRASES] };
}

function sanitize(d) {
  const b = blank();
  if (!d || typeof d !== 'object') return b;
  const str = v => (typeof v === 'string' ? v : '');
  return {
    phrases: Array.isArray(d.phrases) ? d.phrases.filter(p => typeof p === 'string' && p.trim()).map(p => p.trim().slice(0, 30)) : b.phrases,
    favorites: Array.isArray(d.favorites)
      ? d.favorites.filter(f => f && typeof f.text === 'string' && f.text.trim()).map(f => ({ id: str(f.id) || uid(), text: f.text }))
      : b.favorites,
    carrier: isValidCarrier(normalizeCarrier(d.carrier)) ? normalizeCarrier(d.carrier) : '',
    phone: isValidPhone(normalizePhone(d.phone)) ? normalizePhone(d.phone) : '',
    taxId: isValidTaxId(normalizeTaxId(d.taxId)) ? normalizeTaxId(d.taxId) : '',
    draft: str(d.draft),
    useCarrier: d.useCarrier !== false,
    usePhone: d.usePhone !== false,
    brightTipSeen: d.brightTipSeen === true,
  };
}

let state = load();
let useTaxId = false; // 統編每次結帳時決定，不記住

function save() {
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* 空間不足或被封鎖時略過 */ }
}

function uid() { return Math.random().toString(36).slice(2, 10) + Date.now().toString(36); }

const $ = id => document.getElementById(id);
const el = (tag, cls, text) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
};
const ICON_X = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';

// ───────── 主畫面 ─────────
const draft = $('draft');

function renderHome() {
  if (draft.value !== state.draft) draft.value = state.draft;
  renderChips();
  renderFavs();
  renderToggles();
  updateDraftUi();
}

function updateDraftUi() {
  const text = draft.value.trim();
  $('clear-draft').hidden = !text;
  const saved = state.favorites.some(f => f.text.trim() === text);
  const btn = $('save-fav');
  btn.disabled = !text || saved;
  btn.textContent = text && saved ? '已在常點' : '＋ 存成常點';
  $('show-card').disabled = !text && checkoutItems().length === 0;
}

function renderChips() {
  const box = $('phrase-chips');
  // 照點餐卡的欄位分組：飲料／糖／冰／杯，每組一排，組內維持使用者排的順序
  const groups = PHRASE_GROUPS.map(g => {
    const list = state.phrases.filter(p => phraseGroup(p) === g);
    if (!list.length) return null;
    const row = el('div', 'chip-group');
    row.setAttribute('role', 'group');
    row.setAttribute('aria-label', g);
    row.append(el('span', 'chip-group-label', g));
    const chips = el('div', 'chip-group-chips');
    chips.append(...list.map(p => {
      const b = el('button', 'chip', p);
      b.type = 'button';
      if ([...p].length >= 4) b.classList.add('wide'); // 長的片語佔兩格，格線才對得齊
      // 按住時不要讓輸入框失去焦點，鍵盤才不會收起來
      b.addEventListener('pointerdown', e => { if (document.activeElement === draft) e.preventDefault(); });
      b.addEventListener('click', () => insertPhrase(p));
      return b;
    }));
    row.append(chips);
    return row;
  }).filter(Boolean);
  box.replaceChildren(...groups);
  $('phrase-empty').hidden = state.phrases.length > 0;
}

function insertPhrase(p) {
  const v = draft.value;
  const s = draft.selectionStart ?? v.length;
  const e = draft.selectionEnd ?? v.length;
  const before = v.slice(0, s);
  const after = v.slice(e);
  const sepBefore = before && !/[\s、，,]$/.test(before) ? ' ' : '';
  const sepAfter = after && !/^[\s、，,]/.test(after) ? ' ' : '';
  draft.value = before + sepBefore + p + sepAfter + after;
  const pos = (before + sepBefore + p).length;
  draft.setSelectionRange(pos, pos);
  onDraftInput();
}

function onDraftInput() {
  state.draft = draft.value;
  save();
  updateDraftUi();
}

function renderFavs() {
  const list = $('fav-list');
  list.replaceChildren(...state.favorites.map(f => {
    const li = el('li');
    const b = el('button', 'fav-item', f.text);
    b.type = 'button';
    b.addEventListener('click', () => loadFav(f));
    li.append(b);
    return li;
  }));
  $('fav-empty').hidden = state.favorites.length > 0;
}

function loadFav(f) {
  const prev = state.draft;
  state.draft = f.text;
  draft.value = f.text;
  save();
  updateDraftUi();
  if (prev.trim() && prev !== f.text) {
    toast('已換成常點', '復原', () => { state.draft = prev; draft.value = prev; save(); updateDraftUi(); });
  }
}

function checkoutItems() {
  const items = [];
  if (state.carrier && state.useCarrier) items.push('carrier');
  if (state.phone && state.usePhone) items.push('phone');
  if (state.taxId && useTaxId) items.push('tax');
  return items;
}

function renderToggles() {
  const rows = [
    { key: 'carrier', name: '手機載具', value: state.carrier, on: state.useCarrier,
      set: v => { state.useCarrier = v; save(); } },
    { key: 'phone', name: '會員電話', value: state.phone && formatPhone(state.phone), on: state.usePhone,
      set: v => { state.usePhone = v; save(); } },
    { key: 'tax', name: '公司統編', value: state.taxId, on: useTaxId, note: '只限這一次',
      set: v => { useTaxId = v; } },
  ];
  $('checkout-toggles').replaceChildren(...rows.map(r => {
    const b = el('button', 'toggle');
    b.type = 'button';
    const text = el('span', 'toggle-text');
    text.append(el('span', 'toggle-name', r.name));
    if (r.value) {
      text.append(el('span', 'toggle-value', r.note && r.on ? `${r.value}・${r.note}` : r.value));
      b.setAttribute('aria-pressed', String(r.on));
      b.append(text, el('span', 'switch'));
      b.addEventListener('click', () => { r.set(!r.on); renderToggles(); updateDraftUi(); });
    } else {
      b.classList.add('unset');
      text.append(el('span', 'toggle-value', '尚未設定，點這裡設定'));
      b.append(text);
      b.addEventListener('click', () => openSettings(r.key));
    }
    return b;
  }));
}

draft.addEventListener('input', onDraftInput);
$('clear-draft').addEventListener('click', () => {
  const prev = state.draft;
  state.draft = ''; draft.value = ''; save(); updateDraftUi();
  toast('已清空點單', '復原', () => { state.draft = prev; draft.value = prev; save(); updateDraftUi(); });
});
$('save-fav').addEventListener('click', () => {
  const text = draft.value.trim();
  if (!text) return;
  state.favorites.unshift({ id: uid(), text });
  save(); renderFavs(); updateDraftUi();
  toast('已存成常點');
});

// ───────── 點餐卡 ─────────
const card = $('card');
const pagesBox = $('pages');
let wakeLock = null;
let lastFocus = null;

function buildCard() {
  const text = draft.value.trim();
  const items = checkoutItems();
  const pages = [];
  const showCarrier = items.includes('carrier');
  const rest = items.filter(i => i !== 'carrier');

  // 第一頁：點單＋手機載具（載具常常一開始就要刷）
  if (text || showCarrier) {
    const p = el('section', 'page');
    p.setAttribute('aria-label', text ? '點單' : '結帳');
    const order = text ? parseOrder(text) : null;
    if (!order || !order.isDrinks) p.append(el('p', 'page-label', text ? '點餐' : '結帳'));
    if (order && order.isDrinks) {
      // 飲料單：照「飲料／糖／冰／杯」分欄，一杯一列
      const box = el('div', 'order-box drinks');
      const table = el('table', 'order-table');
      const head = el('tr');
      for (const h of ['飲料', '糖', '冰', '杯']) head.append(el('th', null, h));
      table.append(el('thead'));
      table.tHead.append(head);
      const body = el('tbody');
      for (const r of order.rows) {
        const tr = el('tr');
        tr.append(el('td', 'c-name', r.name || '—'), el('td', null, r.sugar), el('td', null, r.ice), el('td', 'c-qty', String(r.qty)));
        body.append(tr);
      }
      table.append(body);
      box.append(table);
      p.append(box);
    } else if (text) {
      const box = el('div', 'order-box');
      box.append(el('p', 'order-text', text));
      p.append(box);
    }
    if (showCarrier) {
      const it = el('div', 'co-item first-carrier' + (text ? '' : ' alone'));
      it.append(el('h3', null, '手機載具'));
      const bc = el('div', 'co-barcode');
      bc.innerHTML = code39Svg(state.carrier, { label: '手機條碼 ' + state.carrier });
      bc.append(el('p', 'co-value', state.carrier));
      it.append(bc);
      p.append(it);
    }
    if (rest.length) p.append(el('p', 'swipe-hint', '會員／統編 →'));
    pages.push(p);
  }

  // 第二頁：會員電話、統編
  if (rest.length) {
    const p = el('section', 'page');
    p.setAttribute('aria-label', '結帳');
    p.append(el('p', 'page-label', '結帳'));
    const co = el('div', 'checkout');
    if (items.includes('phone')) {
      const it = el('div', 'co-item');
      it.append(el('h3', null, '會員電話'), el('p', 'co-value', formatPhone(state.phone)));
      co.append(it);
    }
    if (items.includes('tax')) {
      const it = el('div', 'co-item');
      it.append(el('h3', null, '統一編號'), el('p', 'co-value', state.taxId));
      co.append(it);
    }
    p.append(co);
    pages.push(p);
  }

  pagesBox.replaceChildren(...pages);
  const dots = $('dots');
  dots.replaceChildren(...(pages.length > 1 ? pages.map((_, i) => el('span', i === 0 ? 'on' : '')) : []));
  return items;
}

function fitOrderTable(t) {
  const box = t.parentElement;
  const cs = getComputedStyle(box);
  const maxH = box.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
  const maxW = box.clientWidth;
  const MIN = 18, MAX = 44; // 上限比整段大字小一點，四欄才排得下
  const names = [...t.querySelectorAll('.c-name')];
  const search = () => {
    let lo = MIN, hi = MAX, best = 0;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      t.style.fontSize = mid + 'px';
      if (t.offsetHeight <= maxH && t.offsetWidth <= maxW) { best = mid; lo = mid + 1; } else { hi = mid - 1; }
    }
    return best;
  };
  const breakOnly = pick => names.forEach(n => n.classList.toggle('break-any', pick(n)));
  // 先算全部都能任意斷行時最大能多大，當作比較基準
  breakOnly(() => true);
  const anyBreak = search() || MIN;
  const good = size => size && size >= anyBreak * 0.7;
  // 品名優先不拆字（「焙烏龍」不會變成「焙烏／龍」）
  breakOnly(() => false);
  let size = search();
  if (!good(size)) {
    // 只讓特別長、沒空白的品名斷行，其他品名照樣不拆
    breakOnly(n => Math.max(...n.textContent.split(/\s+/).map(w => w.length)) >= 6);
    size = search();
    if (!good(size)) { breakOnly(() => true); size = anyBreak; }
  }
  t.style.fontSize = size + 'px';
}

function fitOrderText() {
  const table = pagesBox.querySelector('.order-table');
  if (table) return fitOrderTable(table);
  const t = pagesBox.querySelector('.order-text');
  if (!t) return;
  const box = t.parentElement;
  const maxH = box.clientHeight;
  const maxW = box.clientWidth;
  const MIN = 20;
  const MAX = 56; // 上限：太大反而要一個字一個字看
  const fits = size => {
    t.style.fontSize = size + 'px';
    return t.scrollHeight <= maxH && t.scrollWidth <= maxW;
  };
  const search = () => {
    let lo = MIN, hi = MAX, best = 0;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      if (fits(mid)) { best = mid; lo = mid + 1; } else { hi = mid - 1; }
    }
    return best;
  };
  t.classList.remove('break-any');
  const keepWords = search();
  t.classList.add('break-any');
  const anyBreak = search() || MIN;
  // 優先不拆詞；但沒空白的長字串會讓字變太小（或塞不下），這時改成任意處斷行
  if (keepWords && keepWords >= anyBreak * 0.7) {
    t.classList.remove('break-any');
    t.style.fontSize = keepWords + 'px';
  } else {
    t.style.fontSize = anyBreak + 'px';
  }
}

async function requestWake() {
  try {
    if ('wakeLock' in navigator && document.visibilityState === 'visible') {
      wakeLock = await navigator.wakeLock.request('screen');
    }
  } catch { wakeLock = null; }
}

function openCard() {
  const items = buildCard();
  if (!pagesBox.children.length) return;
  lastFocus = document.activeElement;
  draft.blur();
  card.hidden = false;
  document.body.style.overflow = 'hidden';
  pagesBox.scrollLeft = 0;
  fitOrderText(); // 卡片已顯示，量尺寸會強制排版，不用等下一格畫面
  requestWake();
  if (items.includes('carrier') && !state.brightTipSeen) {
    $('bright-tip').hidden = false;
    $('tip-ok').focus();
  } else {
    card.focus({ preventScroll: true });
  }
}

function closeCard() {
  card.hidden = true;
  $('bright-tip').hidden = true;
  document.body.style.overflow = '';
  if (wakeLock) { wakeLock.release().catch(() => {}); wakeLock = null; }
  if (lastFocus && lastFocus !== draft) lastFocus.focus?.({ preventScroll: true });
}

$('show-card').addEventListener('click', openCard);
$('close-card').addEventListener('click', closeCard);
$('tip-ok').addEventListener('click', () => {
  state.brightTipSeen = true; save();
  $('bright-tip').hidden = true;
  card.focus({ preventScroll: true });
});
pagesBox.addEventListener('scroll', () => {
  const i = Math.round(pagesBox.scrollLeft / pagesBox.clientWidth);
  [...$('dots').children].forEach((d, j) => d.classList.toggle('on', i === j));
}, { passive: true });
window.addEventListener('resize', () => { if (!card.hidden) fitOrderText(); });
document.addEventListener('visibilitychange', () => {
  if (!card.hidden && document.visibilityState === 'visible') requestWake();
});
document.addEventListener('keydown', e => {
  if (card.hidden) return;
  if (e.key === 'Escape') closeCard();
  if (e.key === 'ArrowRight') pagesBox.scrollBy({ left: pagesBox.clientWidth, behavior: 'smooth' });
  if (e.key === 'ArrowLeft') pagesBox.scrollBy({ left: -pagesBox.clientWidth, behavior: 'smooth' });
});

// ───────── 設定 ─────────
const home = $('home');
const settings = $('settings');

function openSettings(focusKey) {
  home.hidden = true;
  settings.hidden = false;
  renderSettings();
  window.scrollTo(0, 0);
  const target = { carrier: 'in-carrier', phone: 'in-phone', tax: 'in-tax', phrases: 'in-phrase' }[focusKey];
  if (target) {
    const n = $(target);
    n.scrollIntoView({ block: 'center' });
    n.focus({ preventScroll: true });
  }
}

function closeSettings() {
  settings.hidden = true;
  home.hidden = false;
  renderHome();
  window.scrollTo(0, 0);
}

function renderSettings() {
  $('in-carrier').value = state.carrier;
  $('in-phone').value = state.phone;
  $('in-tax').value = state.taxId;
  checkCarrier(); checkPhone(); checkTax();
  renderPhraseManage();
  renderFavManage();
}

function setMsg(id, input, kind, text) {
  const m = $(id);
  m.textContent = text;
  m.className = 'field-msg' + (kind ? ' ' + kind : '');
  input.setAttribute('aria-invalid', String(kind === 'err'));
}

function checkCarrier() {
  const input = $('in-carrier');
  const v = normalizeCarrier(input.value);
  const preview = $('carrier-preview');
  if (!v) {
    state.carrier = ''; save();
    preview.hidden = true;
    return setMsg('msg-carrier', input, '', '斜線開頭共 8 碼，在財政部「統一發票兌獎」App 可以查到。');
  }
  if (isValidCarrier(v)) {
    state.carrier = v; save();
    preview.innerHTML = code39Svg(v, { label: '手機條碼預覽' });
    preview.hidden = false;
    return setMsg('msg-carrier', input, 'ok', '格式正確，已儲存。');
  }
  preview.hidden = true;
  const hint = !v.startsWith('/') ? '要用斜線 / 開頭。'
    : v.length !== 8 ? `要剛好 8 碼，現在是 ${v.length} 碼。`
    : '只能有數字、大寫英文和 . + - 符號。';
  setMsg('msg-carrier', input, 'err', hint + '格式正確才會儲存。');
}

function checkPhone() {
  const input = $('in-phone');
  const v = normalizePhone(input.value);
  if (!v) { state.phone = ''; save(); return setMsg('msg-phone', input, '', '很多店可以用電話查會員，結帳時會大字顯示給店員看。'); }
  if (isValidPhone(v)) { state.phone = v; save(); return setMsg('msg-phone', input, 'ok', `已儲存：${formatPhone(v)}`); }
  setMsg('msg-phone', input, 'err', '電話號碼看起來不完整。手機是 09 開頭 10 碼。');
}

function checkTax() {
  const input = $('in-tax');
  const v = normalizeTaxId(input.value);
  if (!v) { state.taxId = ''; save(); return setMsg('msg-tax', input, '', '設定後，每次結帳可以選這次要不要打統編。'); }
  if (v.length !== 8) return setMsg('msg-tax', input, 'err', `統編是 8 位數字，現在是 ${v.length} 位。`);
  if (isValidTaxId(v)) { state.taxId = v; save(); return setMsg('msg-tax', input, 'ok', '檢查碼正確，已儲存。'); }
  setMsg('msg-tax', input, 'err', '這組統編的檢查碼不對，請再確認一次。');
}

$('in-carrier').addEventListener('input', e => {
  const n = normalizeCarrier(e.target.value);
  if (n !== e.target.value) {
    const pos = e.target.selectionStart;
    e.target.value = n;
    try { e.target.setSelectionRange(pos, pos); } catch { /* 部分輸入類型不支援 */ }
  }
  checkCarrier();
});
$('in-phone').addEventListener('input', checkPhone);
$('in-tax').addEventListener('input', checkTax);

function renderPhraseManage() {
  $('phrase-list').replaceChildren(...state.phrases.map((p, i) => {
    const li = el('li');
    li.append(el('span', 'manage-text', p));
    const del = el('button', 'icon-btn');
    del.type = 'button';
    del.setAttribute('aria-label', `刪除片語「${p}」`);
    del.innerHTML = ICON_X;
    del.addEventListener('click', () => {
      state.phrases.splice(i, 1); save(); renderPhraseManage();
      toast(`已刪除「${p}」`, '復原', () => {
        state.phrases.splice(Math.min(i, state.phrases.length), 0, p); save(); renderPhraseManage();
      });
    });
    li.append(del);
    return li;
  }));
}

$('add-phrase').addEventListener('submit', e => {
  e.preventDefault();
  const input = $('in-phrase');
  const p = input.value.trim();
  if (!p) return;
  if (state.phrases.includes(p)) { toast('已經有這個片語了'); return; }
  state.phrases.push(p); save();
  input.value = '';
  renderPhraseManage();
});

function renderFavManage() {
  $('fav-manage').replaceChildren(...state.favorites.map((f, i) => {
    const li = el('li');
    li.append(el('span', 'manage-text', f.text));
    const del = el('button', 'icon-btn');
    del.type = 'button';
    del.setAttribute('aria-label', '刪除這筆常點');
    del.innerHTML = ICON_X;
    del.addEventListener('click', () => {
      state.favorites.splice(i, 1); save(); renderFavManage();
      toast('已刪除常點', '復原', () => {
        state.favorites.splice(Math.min(i, state.favorites.length), 0, f); save(); renderFavManage();
      });
    });
    li.append(del);
    return li;
  }));
  $('fav-manage-empty').hidden = state.favorites.length > 0;
}

// 備份
$('export').addEventListener('click', async () => {
  const data = { app: 'orderbaby', version: 1, exportedAt: new Date().toISOString(), data: state };
  const name = `點餐寶貝備份-${new Date().toISOString().slice(0, 10)}.json`;
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  try {
    const file = new File([blob], name, { type: 'application/json' });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      await navigator.share({ files: [file], title: '點餐寶貝備份' });
      return;
    }
  } catch (err) {
    if (err && err.name === 'AbortError') return;
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
});

$('import').addEventListener('click', () => $('import-file').click());
$('import-file').addEventListener('change', async e => {
  const f = e.target.files && e.target.files[0];
  e.target.value = '';
  if (!f) return;
  try {
    const obj = JSON.parse(await f.text());
    if (!obj || obj.app !== 'orderbaby' || !obj.data) throw new Error('not ours');
    if (!confirm('匯入會取代現在手機裡的片語、常點和結帳資料，確定嗎？')) return;
    state = sanitize(obj.data);
    save(); renderSettings();
    toast('已匯入備份');
  } catch {
    toast('這不是點餐寶貝的備份檔');
  }
});

$('wipe').addEventListener('click', () => {
  if (!confirm('確定要清除所有資料？片語、常點、載具、電話和統編都會刪掉，而且無法復原。')) return;
  state = { ...blank(), phrases: [...SAMPLE_PHRASES] };
  useTaxId = false;
  save(); renderSettings();
  toast('已清除，片語恢復成範例');
});

$('open-settings').addEventListener('click', () => openSettings());
$('close-settings').addEventListener('click', closeSettings);
document.querySelectorAll('[data-goto]').forEach(b => b.addEventListener('click', () => openSettings(b.dataset.goto)));

// ───────── 提示訊息 ─────────
let toastTimer = null;
function toast(text, actionLabel, action) {
  const t = $('toast');
  $('toast-text').textContent = text;
  const btn = $('toast-action');
  if (actionLabel) {
    btn.textContent = actionLabel;
    btn.hidden = false;
    btn.onclick = () => { action(); hideToast(); };
  } else {
    btn.hidden = true;
    btn.onclick = null;
  }
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(hideToast, actionLabel ? 5000 : 2200);
}
function hideToast() { $('toast').hidden = true; }

// ───────── 啟動 ─────────
renderHome();
save(); // 第一次打開時把範例片語存起來

if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
  window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
}
