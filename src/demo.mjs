import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { parseInvoice } from './parser.mjs';
import { fingerprint } from './normalize.mjs';
import { evaluate, OK } from './rules.mjs';
import { Registry, STATUS, STATUS_NAME } from './registry.mjs';
import { chainQuery, chainRegister, CONTRACT_ID } from './chain.mjs';

const noPay = process.argv.includes('--no-pay');
const onchain = process.argv.includes('--onchain');
const run = Date.now().toString(); // 再実行できるよう毎回別の請求書番号にする(オンチェーン時)
const load = (n) => {
  const i = parseInvoice(readFileSync(new URL(`../samples/${n}.xml`, import.meta.url), 'utf8'));
  if (onchain && n !== 'over60') i.invoiceNumber += `-${run}`;
  return i;
};
const log = (s) => console.log(s);
const fpOf = (i) => fingerprint(i);

// 台帳: オンチェーン or ローカル参照実装
const mem = new Registry();
const ledger = onchain
  ? {
      query: (fp) => chainQuery(fp),
      register: (fp, lender, st) => {
        const r = chainRegister(fp, lender, st);
        if (!r.ok) throw new Error(r.errorCode === '1' ? 'DUPLICATE_FINANCING (Error(Contract, #1))' : `rejected: ${r.raw}`);
        if (r.txHash) log(`    tx: https://stellar.expert/explorer/testnet/tx/${r.txHash}`);
      },
    }
  : { query: (fp) => mem.query(fp), register: (fp, l, st) => mem.register(fp, l, st) };
const lenderA = onchain ? 'me' : 'LenderA';
const lenderB = onchain ? 'lenderb' : 'LenderB';

log(`=== invoice-registry demo (${onchain ? `on-chain testnet ${CONTRACT_ID}` : 'local'} / ${noPay ? 'no-pay' : 'x402'}) ===\n`);

const a = load('normal');
log(`[1] normal: ${a.invoiceNumber} / ${a.amount} ${a.currency}`);
log(`    ルール(JP_TORITEKI_2026): ${JSON.stringify(evaluate('JP_TORITEKI_2026', a))}`);
ledger.register(fpOf(a), lenderA, STATUS.FINANCED);
log(`    登録 -> ${STATUS_NAME[ledger.query(fpOf(a))]}\n`);

log(`[2] 貸しBが照会${noPay ? '' : ' (x402: 0.001 USDC を支払い)'}`);
if (noPay) {
  log(`    -> ${STATUS_NAME[ledger.query(fpOf(a))]}\n`);
} else {
  // 有料API(別ターミナルで npm run server を起動しておく)に x402 で支払って照会
  const r = spawnSync(process.execPath, [new URL('./client.mjs', import.meta.url).pathname, fpOf(a)], { encoding: 'utf8' });
  if (r.status !== 0) {
    log(`    !! 有料照会に失敗: ${(r.stderr || r.stdout).trim().split('\n').slice(-3).join(' / ')}`);
    log('    (別ターミナルで `npm run server` を起動していますか? 課金なしで試すなら --no-pay)\n');
  } else {
    log(r.stdout.trim().split('\n').map((l) => '    ' + l).join('\n') + '\n');
  }
}

const d = load('duplicate');
log(`[3] duplicate(表記ゆれ: 全角・カンマ): ${d.invoiceNumber} / ${d.amount}`);
log(`    同一フィンガープリント: ${fpOf(d) === fpOf(a)}`);
try { ledger.register(fpOf(d), lenderB, STATUS.FINANCED); log('    !! 登録できてしまった'); }
catch (e) { log(`    ブロック -> ${e.message}\n`); }

const o = load('over60');
const r = evaluate('JP_TORITEKI_2026', o);
log(`[4] over60: ${o.invoiceNumber} -> ${r.result} (${r.reason})`);
log(r.result === OK ? '    登録可' : '    融資対象外としてブロック(チェーンには登録しない)');
