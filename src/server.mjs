// 有料照会API: GET /lookup?fp=<sha256 hex> を x402 で課金し、オンチェーンの状態を返す。
//   node src/server.mjs            # x402 課金あり(Stellar testnet)
//   node src/server.mjs --no-pay   # 課金なし(動作確認用)
import 'dotenv/config';
import express from 'express';
import { chainQuery, CONTRACT_ID } from './chain.mjs';
import { STATUS_NAME } from './registry.mjs';

const PORT = process.env.PORT || 3001;
const NETWORK = 'stellar:testnet';
const PRICE = process.env.PRICE || '$0.001';
const FACILITATOR_URL = process.env.FACILITATOR_URL || 'https://www.x402.org/facilitator';
const PAY_TO = process.env.PAY_TO;
const noPay = process.argv.includes('--no-pay');

const app = express();

if (!noPay) {
  if (!PAY_TO) throw new Error('PAY_TO(受取用のStellarアドレス G...)を .env に設定してください');
  const { paymentMiddlewareFromConfig } = await import('@x402/express');
  const { HTTPFacilitatorClient } = await import('@x402/core/server');
  const { ExactStellarScheme } = await import('@x402/stellar/exact/server');
  app.use(
    paymentMiddlewareFromConfig(
      { 'GET /lookup': { accepts: { scheme: 'exact', price: PRICE, network: NETWORK, payTo: PAY_TO }, description: 'Invoice fingerprint status lookup' } },
      new HTTPFacilitatorClient({ url: FACILITATOR_URL }),
      [{ network: NETWORK, server: new ExactStellarScheme() }],
    ),
  );
}

app.get('/', (_req, res) =>
  res.json({ service: 'invoice-registry lookup', route: 'GET /lookup?fp=<64hex>', price: noPay ? 'free (--no-pay)' : PRICE, network: NETWORK, contract: CONTRACT_ID }),
);

app.get('/lookup', (req, res) => {
  const fp = String(req.query.fp ?? '');
  if (!/^[0-9a-f]{64}$/.test(fp)) return res.status(400).json({ error: 'fp must be 64 hex chars' });
  try {
    const s = chainQuery(fp);
    res.json({ fp, status: s, statusName: STATUS_NAME[s], contract: CONTRACT_ID });
  } catch (e) {
    res.status(502).json({ error: String(e.message) });
  }
});

app.listen(PORT, (err) => {
  // Express 5 は listen 失敗(例: ポート使用中)でもコールバックを呼ぶ。エラーを見逃さない。
  if (err) {
    console.error(`LISTEN ERROR on :${PORT}:`, err.message);
    process.exit(1);
  }
  console.log(`lookup API on :${PORT} (${noPay ? 'NO PAYMENT' : `x402 ${PRICE} via ${FACILITATOR_URL}`})`);
});
process.on('unhandledRejection', (e) => { console.error('UNHANDLED REJECTION:', e); process.exit(1); });
