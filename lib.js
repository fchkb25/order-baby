// 點餐寶貝：條碼與格式驗證（純函式，瀏覽器和 Node 都能用）

// Code39：每個字元 9 個元素（條、空交錯，從條開始），1 = 寬、0 = 窄
const CODE39 = {
  '0': '000110100', '1': '100100001', '2': '001100001', '3': '101100000',
  '4': '000110001', '5': '100110000', '6': '001110000', '7': '000100101',
  '8': '100100100', '9': '001100100',
  'A': '100001001', 'B': '001001001', 'C': '101001000', 'D': '000011001',
  'E': '100011000', 'F': '001011000', 'G': '000001101', 'H': '100001100',
  'I': '001001100', 'J': '000011100', 'K': '100000011', 'L': '001000011',
  'M': '101000010', 'N': '000010011', 'O': '100010010', 'P': '001010010',
  'Q': '000000111', 'R': '100000110', 'S': '001000110', 'T': '000010110',
  'U': '110000001', 'V': '011000001', 'W': '111000000', 'X': '010010001',
  'Y': '110010000', 'Z': '011010000',
  '-': '010000101', '.': '110000100', ' ': '011000100', '$': '010101000',
  '/': '010100010', '+': '010001010', '%': '000101010', '*': '010010100',
};

const NARROW = 1;
const WIDE = 3;
const QUIET = 10;

/** 回傳條碼的「條」清單：[{x, w}]，以窄條寬為 1 單位，以及總寬度 */
export function code39Bars(text) {
  const chars = ('*' + text + '*').split('');
  for (const c of chars) {
    if (!CODE39[c]) throw new Error('Code39 不支援的字元：' + c);
  }
  const bars = [];
  let x = QUIET;
  chars.forEach((c, ci) => {
    const p = CODE39[c];
    for (let i = 0; i < 9; i++) {
      const w = p[i] === '1' ? WIDE : NARROW;
      if (i % 2 === 0) bars.push({ x, w });
      x += w;
    }
    if (ci < chars.length - 1) x += NARROW; // 字元間隔
  });
  return { bars, width: x + QUIET };
}

/** 產生可以水平拉伸的 SVG 條碼字串 */
export function code39Svg(text, { label = '條碼' } = {}) {
  const { bars, width } = code39Bars(text);
  const h = 100;
  const rects = bars.map(b => `<rect x="${b.x}" y="0" width="${b.w}" height="${h}"/>`).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${h}" preserveAspectRatio="none" shape-rendering="crispEdges" role="img" aria-label="${escapeAttr(label)}"><rect width="${width}" height="${h}" fill="#fff"/><g fill="#000">${rects}</g></svg>`;
}

function escapeAttr(s) {
  return String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
}

// ── 手機條碼載具：/ 加 7 碼（0-9、A-Z、.、+、-）
export function normalizeCarrier(s) {
  return String(s || '').trim().toUpperCase().replace(/\s+/g, '');
}
export function isValidCarrier(s) {
  return /^\/[0-9A-Z.+\-]{7}$/.test(s);
}

// ── 統一編號：財政部檢查碼規則（2023 起改為可被 5 整除）
export function normalizeTaxId(s) {
  return String(s || '').replace(/\D/g, '');
}
export function isValidTaxId(s) {
  if (!/^\d{8}$/.test(s)) return false;
  const w = [1, 2, 1, 2, 1, 2, 4, 1];
  let sum = 0;
  for (let i = 0; i < 8; i++) {
    const p = Number(s[i]) * w[i];
    sum += Math.floor(p / 10) + (p % 10);
  }
  if (sum % 5 === 0) return true;
  // 第 7 碼是 7 時，7×4=28 → 10 可以視為 1 或 0
  return s[6] === '7' && (sum + 1) % 5 === 0;
}

// ── 電話：手機 09 開頭 10 碼，或市話 0 開頭 9–10 碼
export function normalizePhone(s) {
  return String(s || '').replace(/[^\d]/g, '');
}
export function isValidPhone(s) {
  return /^09\d{8}$/.test(s) || /^0[2-8]\d{7,8}$/.test(s);
}
export function formatPhone(s) {
  if (/^09\d{8}$/.test(s)) return `${s.slice(0, 4)}-${s.slice(4, 7)}-${s.slice(7)}`;
  return s;
}

// ───────── 點單拆欄位：每一行一杯，拆成 飲料／糖／冰／杯 ─────────
const SUGAR_RE = /(全糖|正常糖|多糖|少糖|半糖|微糖|無糖|[0-9一二三四五六七八九十]\s*分糖)/;
const ICE_RE = /(完全去冰|正常冰|多冰|少冰|微冰|去冰|常溫|溫的|熱的|熱飲|溫飲|冰的)/;
const ICE_WORD_RE = /(^|[\s/／、，,])(熱|溫|冰)(?=$|[\s/／、，,])/; // 單獨一個字才算，「熱帶水果茶」不算
const QTY_RE = /([0-9０-９]+|[一二兩三四五六七八九十])\s*杯|[x×*＊]\s*([0-9０-９]+)/;
const CN_NUM = { 一: 1, 二: 2, 兩: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9, 十: 10 };

function toNum(s) {
  if (CN_NUM[s]) return CN_NUM[s];
  const n = parseInt(s.replace(/[０-９]/g, c => String.fromCharCode(c.charCodeAt(0) - 0xFEE0)), 10);
  return n > 0 ? n : 1;
}

export function parseOrderLine(line) {
  let rest = ' ' + line + ' ';
  let sugar = '', ice = '', qty = 1;
  let m = rest.match(SUGAR_RE);
  if (m) { sugar = m[1].replace(/\s+/g, ''); rest = rest.replace(m[0], ' '); }
  m = rest.match(ICE_RE);
  if (m) { ice = m[1]; rest = rest.replace(m[0], ' '); }
  else if ((m = rest.match(ICE_WORD_RE))) { ice = m[2]; rest = rest.replace(m[0], m[1] + ' '); }
  m = rest.match(QTY_RE);
  if (m) { qty = toNum(m[1] || m[2]); rest = rest.replace(m[0], ' '); }
  const name = rest.replace(/[/／、，,]+/g, ' ').replace(/\s+/g, ' ').trim();
  return { name, sugar, ice, qty };
}

// 有任何一行寫了糖或冰，就當成飲料單用表格顯示；不然照原本整段大字
export function parseOrder(text) {
  const rows = String(text).split(/\n+/).map(s => s.trim()).filter(Boolean).map(parseOrderLine);
  const isDrinks = rows.some(r => r.sugar || r.ice);
  return { rows, isDrinks };
}

// 主畫面片語按鈕分組，跟點餐卡欄位同一個順序
export const PHRASE_GROUPS = ['飲料', '糖', '冰', '杯'];
const CUP_RE = /^(?:(特大|大|中|小)杯|([0-9０-９]+|[一二兩三四五六七八九十])\s*杯|[x×*＊]\s*[0-9０-９]+)$/;

export function phraseGroup(p) {
  const s = String(p).trim();
  if (SUGAR_RE.test(s)) return '糖';
  if (ICE_RE.test(s) || /^(熱|溫|冰)$/.test(s)) return '冰';
  if (CUP_RE.test(s)) return '杯';
  return '飲料';
}
