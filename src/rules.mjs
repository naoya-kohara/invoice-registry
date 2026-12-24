// 支払条件ルールエンジン。国・制度ごとに RuleSet を差し替えられる。
export const OK = 'OK', VIOLATION = 'VIOLATION', UNDETERMINED = 'UNDETERMINED';

const DAY = 86400000;
const days = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / DAY);

export const RULESETS = {
  // 取適法(2026-01-01施行): 物品等の受領日から支払期日まで60日以内を目安とする基準。
  // 受領日(ActualDeliveryDate)が無ければ判定しない(通したことにしない)。
  JP_TORITEKI_2026: (inv) => {
    if (!inv.dueDate) return { result: UNDETERMINED, reason: '支払期日(DueDate)がありません' };
    if (!inv.actualDeliveryDate)
      return { result: UNDETERMINED, reason: '受領日(ActualDeliveryDate)がないため60日基準を判定できません' };
    const d = days(inv.actualDeliveryDate, inv.dueDate);
    return d <= 60
      ? { result: OK, reason: `受領日から${d}日(60日以内)` }
      : { result: VIOLATION, reason: `受領日から${d}日(60日超)` };
  },
  // 他国は日数を設定値として渡す汎用ルール(法的内容は未検証のため断定しない)
  generic: (inv, { maxDays }) => {
    if (!inv.dueDate || !inv.actualDeliveryDate) return { result: UNDETERMINED, reason: '日付不足' };
    const d = days(inv.actualDeliveryDate, inv.dueDate);
    return d <= maxDays ? { result: OK, reason: `${d}日` } : { result: VIOLATION, reason: `${d}日 > ${maxDays}日` };
  },
};

export function evaluate(ruleName, inv, params = {}) {
  const r = RULESETS[ruleName];
  if (!r) throw new Error(`unknown ruleset: ${ruleName}`);
  return r(inv, params);
}
