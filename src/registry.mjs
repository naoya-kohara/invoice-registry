// コントラクト(contract/src/lib.rs)と同じ振る舞いのリファレンス実装。
// --no-pay / オフライン時のデモとテストで使う。
export const STATUS = { UNREGISTERED: 0, REGISTERED_UNFINANCED: 1, FINANCED: 2, CANCELLED: 3 };
export const STATUS_NAME = ['未登録', '登録済み・未融資', '融資済み', '取消'];

export class Registry {
  #m = new Map();
  query(fp) { return this.#m.get(fp)?.status ?? STATUS.UNREGISTERED; }
  /** 二重融資防止: 既に融資済みの請求書は融資済みで再登録できない */
  register(fp, lender, status) {
    const cur = this.#m.get(fp);
    if (cur && cur.status === STATUS.FINANCED && status === STATUS.FINANCED)
      throw new Error('DUPLICATE_FINANCING: 既に融資済みです');
    if (cur && cur.status === STATUS.FINANCED && cur.lender !== lender)
      throw new Error('FORBIDDEN: 融資した貸し手のみ状態を変更できます');
    this.#m.set(fp, { status, lender });
  }
}
