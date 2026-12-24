// 照会クライアント。x402で支払って /lookup を呼び、決済txハッシュを表示する。
//   node src/client.mjs <fp>            # 有料(要 BUYER_SECRET)
//   node src/client.mjs <fp> --no-pay   # 課金なしサーバー向け
import 'dotenv/config';

const BASE = process.env.SERVER_URL || 'http://localhost:3001';
const NETWORK = 'stellar:testnet';
const RPC = process.env.STELLAR_RPC_URL || 'https://soroban-testnet.stellar.org';
const fp = process.argv[2];
if (!fp) throw new Error('usage: node src/client.mjs <fp-hex> [--no-pay]');
const url = `${BASE}/lookup?fp=${fp}`;

let doFetch = fetch;
if (!process.argv.includes('--no-pay')) {
  const secret = process.env.BUYER_SECRET;
  if (!secret) throw new Error('BUYER_SECRET(支払い側の秘密鍵 S...)を .env に設定してください');
  const { x402Client, wrapFetchWithPayment } = await import('@x402/fetch');
  const { createEd25519Signer } = await import('@x402/stellar');
  const { ExactStellarScheme } = await import('@x402/stellar/exact/client');
  const signer = createEd25519Signer(secret, NETWORK);
  const client = new x402Client().register('stellar:*', new ExactStellarScheme(signer, { url: RPC }));
  doFetch = wrapFetchWithPayment(fetch, client);
}

const res = await doFetch(url);
console.log('status:', res.status);
const hdr = res.headers.get('payment-response') ?? res.headers.get('x-payment-response');
if (hdr) {
  try {
    const s = JSON.parse(Buffer.from(hdr, 'base64').toString('utf8'));
    console.log('settlement:', JSON.stringify(s));
    if (s.transaction) console.log(`tx: https://stellar.expert/explorer/testnet/tx/${s.transaction}`);
  } catch { console.log('payment-response(raw):', hdr); }
}
console.log(await res.text());
