// Stellar CLI 経由で testnet 上のコントラクトを呼ぶ薄いラッパ(外部npm依存なし)。
import { spawnSync } from 'node:child_process';

export const CONTRACT_ID =
  process.env.CONTRACT_ID || 'CCAPB5BLV4ZX4VFFFXGFDDAM2Y35TCCRGQGTJTMYYEPPIGQPWOFBVRL7';

function invoke(source, fn, args) {
  const r = spawnSync(
    'stellar',
    ['contract', 'invoke', '--id', CONTRACT_ID, '--source', source, '--network', 'testnet', '--', fn, ...args],
    { encoding: 'utf8' },
  );
  return { ok: r.status === 0, out: (r.stdout ?? '').trim(), err: (r.stderr ?? '').trim() };
}

export function chainQuery(fp, source = 'me') {
  const r = invoke(source, 'query', ['--fp', fp]);
  if (!r.ok) throw new Error(`query failed: ${r.err}`);
  return Number(r.out.split('\n').pop().trim());
}

/** 戻り値: { ok, txHash?, errorCode? }。拒否時は errorCode にコントラクトエラー番号 */
export function chainRegister(fp, lenderAlias, status) {
  const r = invoke(lenderAlias, 'register', ['--fp', fp, '--lender', lenderAlias, '--status', String(status)]);
  const all = `${r.out}\n${r.err}`;
  if (r.ok) return { ok: true, txHash: all.match(/\/tx\/([0-9a-f]{64})/)?.[1] ?? null };
  return { ok: false, errorCode: all.match(/Error\(Contract, #(\d+)\)/)?.[1] ?? null, raw: r.err };
}
