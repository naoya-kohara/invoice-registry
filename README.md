# invoice-registry (Stellar Hacks: Full Orbit)

請求書の二重融資を防ぐ、オープンな重複チェックレジストリ + 国別の支払条件ルールエンジン。利回りなし。

## いま動くもの(オフライン)
    npm test            # 5テスト
    npm run demo:nopay  # 登録→照会→二重融資ブロック→60日超過ブロック

- `src/normalize.mjs` 表記ゆれ(全角/半角・ハイフン・カンマ)を吸収し sha256 フィンガープリントを作る(ソルトなし=重複検知のため)
- `src/parser.mjs`    JP PINT(UBL)から 登録番号/請求書番号/金額/期日/受領日 を抽出
- `src/rules.mjs`     `JP_TORITEKI_2026`: 受領日→期日が60日以内か。受領日が無ければ「判定不能」
- `src/registry.mjs`  コントラクトと同じ振る舞いのリファレンス実装
- `contract/`         Soroban コントラクト(未コンパイル。`cargo test` / `stellar contract build` で確認すること)

## testnet デプロイ済み(実機で確認済み)
- Contract ID: `CCAPB5BLV4ZX4VFFFXGFDDAM2Y35TCCRGQGTJTMYYEPPIGQPWOFBVRL7` (Stellar testnet)
- Upload Tx: https://stellar.expert/explorer/testnet/tx/0f40416225a617b629ca78f17e99037dd6e78525a5ded3014536416a2d75d187
- Deploy Tx: https://stellar.expert/explorer/testnet/tx/2c56f9edadff554d621b98f7d80649cba436f588f1512e48dcea7718486de11b
- register(融資済み) Tx: https://stellar.expert/explorer/testnet/tx/b9b082d847e99d561cecb7254c8bc654680e78894a02807e8df588855dbf746b
- 別の貸し手が同じ請求書を登録 → `Error(Contract, #1)` (DuplicateFinancing) で拒否を確認
- demo:onchain 実行例の register Tx: https://stellar.expert/explorer/testnet/tx/e8b9ed2d43314ab94264d65e57142ab7efb4bee63ac8b24c502679d328661cd5
- 取消は専用関数ではなく `register(status=3)`(融資した貸し手のみ)

オンチェーンのデモ(Stellar CLIと `me` / `lenderb` の2アカウントが必要):

    npm run demo:onchain

## 未実装 / 次
1. コントラクトのコンパイル・テスト・testnetデプロイ (Contract ID 記録)
2. x402 有料照会API (`@x402/express` + `@x402/stellar`、facilitatorは自前運用)。tx hash を記録
3. デモをコントラクト呼び出しに接続

## 既知の限界
- 公開チェーン上のフィンガープリントはオフライン辞書攻撃で推測され得る(請求書番号・金額の情報量が低い)
- 請求書の真正性は検証しない(Peppol署名等に依存)
- 最初の貸し手が登録しないと効果が出ない(普及の鶏卵問題)
- 取適法の60日基準は受領日起算の目安をルール化したもの。法的助言ではない

## 動作確認ログ（x402 / Stellar Testnet USDC）
- Endpoint: `GET /lookup?fp=25c36ef341f742c80497cfe08999755b55d7d373833eefd8f3c6a031a7495455`
- Unpaid response: `402 Payment Required` (`PAYMENT-REQUIRED` header)
- Paid client result: `200 OK`, `status: 2`, `statusName: "融資済み"`, `contract: CCAPB5BLV4ZX4VFFFXGFDDAM2Y35TCCRGQGTJTMYYEPPIGQPWOFBVRL7`
- Payer (`buyer`): `GACIOKZCPDVPGFTJFKXU5GMCN7TCQVCMEPK376FAX67SQI6USI5H6OIU`
- Network: `stellar:testnet`
- Tx hash: `5165bcefc354f629c619ee512c13d2cc8a9729aca0e7860080f065c3a4610ba7`
- Explorer: https://stellar.expert/explorer/testnet/tx/5165bcefc354f629c619ee512c13d2cc8a9729aca0e7860080f065c3a4610ba7
