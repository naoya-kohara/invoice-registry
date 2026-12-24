import { createHash } from 'node:crypto';

/** 全角/半角・ハイフン・空白の揺れを除去して大文字化する */
export function normalizeId(s) {
  return String(s ?? '')
    .normalize('NFKC')
    .replace(/[\s\-‐‑‒–—―ー−]/g, '')
    .toUpperCase();
}

/** 金額を「最小単位の整数文字列」に正規化 (JPYは小数なし) */
export function normalizeAmount(a) {
  const n = String(a ?? '').normalize('NFKC').replace(/[,\s]/g, '');
  if (!/^\d+(\.\d+)?$/.test(n)) throw new Error(`invalid amount: ${a}`);
  const [i, f = ''] = n.split('.');
  return (i.replace(/^0+(?=\d)/, '') + (f ? '.' + f.replace(/0+$/, '') : '')).replace(/\.$/, '');
}

/**
 * 請求書フィンガープリント。ソルトなし(決定論的)。
 * 同一請求書を別の貸し手が登録しても同じ値になる=二重融資を検知できる。
 */
export function fingerprint({ sellerId, invoiceNumber, amount, currency }) {
  const msg = [
    normalizeId(sellerId),
    normalizeId(invoiceNumber),
    normalizeAmount(amount),
    String(currency ?? '').toUpperCase(),
  ].join('|');
  return createHash('sha256').update(msg, 'utf8').digest('hex');
}
