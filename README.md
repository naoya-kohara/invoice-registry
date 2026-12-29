# invoice-registry

**An open duplicate-financing check for invoices on Stellar, with pluggable payment-term rules.**
Built for Stellar Hacks: Full Orbit.

**Live demo (no install):** https://naoya-kohara.github.io/invoice-registry/

Before a lender funds an invoice, it can ask a shared, permissionless registry:
*"Has this invoice already been financed?"* and *"Does its payment term comply with the local rule?"*
Lookups are paid per query with **x402 (USDC on Stellar)**, so DeFi protocols and AI agents can call it without accounts or API keys.

No yield, no custody, no token. One small, verifiable primitive.

**Try it in the browser:** open [`docs/index.html`](docs/index.html) (double-click, no server needed). Paste or pick a JP PINT invoice and see the parsed fields, the fingerprint and the 60-day rule result, and look the fingerprint up on the deployed testnet contract (read-only). Registering in that page is a local sandbox; registering on-chain is done with the CLI demo below. The page also has a visual overview of the flow and the evidence links.

## Quick start for judges (no accounts, keys or Stellar CLI needed)

```bash
git clone https://github.com/naoya-kohara/invoice-registry.git
cd invoice-registry
npm install
npm test               # 5 unit tests
npm run demo:nopay     # the demo: register, lookup, duplicate blocked, 60-day violation blocked
```

`demo:nopay` uses a local in-memory copy of the contract logic, so it runs offline. The same behaviour on the deployed contract, including a paid x402 lookup, is recorded with transaction links in the next section.

To check the deployed contract yourself (needs the Stellar CLI and any funded testnet identity):

```bash
stellar contract invoke --id CCAPB5BLV4ZX4VFFFXGFDDAM2Y35TCCRGQGTJTMYYEPPIGQPWOFBVRL7 \
  --source <your-testnet-identity> --network testnet -- \
  query --fp 25c36ef341f742c80497cfe08999755b55d7d373833eefd8f3c6a031a7495455
# expected: 2  (financed)
```

## What is verified on Stellar testnet

| Item | Evidence |
|---|---|
| Soroban contract (`query`, `register`) | `CCAPB5BLV4ZX4VFFFXGFDDAM2Y35TCCRGQGTJTMYYEPPIGQPWOFBVRL7` |
| Deploy tx | https://stellar.expert/explorer/testnet/tx/2c56f9edadff554d621b98f7d80649cba436f588f1512e48dcea7718486de11b |
| Register tx (invoice marked financed) | https://stellar.expert/explorer/testnet/tx/b9b082d847e99d561cecb7254c8bc654680e78894a02807e8df588855dbf746b |
| Register tx from `npm run demo:onchain` | https://stellar.expert/explorer/testnet/tx/e8b9ed2d43314ab94264d65e57142ab7efb4bee63ac8b24c502679d328661cd5 |
| Duplicate financing by a second lender | rejected by the contract with `Error(Contract, #1)` (DuplicateFinancing) |
| Paid lookup via x402 (testnet USDC) | https://stellar.expert/explorer/testnet/tx/5165bcefc354f629c619ee512c13d2cc8a9729aca0e7860080f065c3a4610ba7 |

### Latest end-to-end run (`npm run demo:full`)

| Step | Result |
|---|---|
| 1. Register a normal invoice as financed (rule `JP_TORITEKI_2026`: OK, 45 days from delivery) | https://stellar.expert/explorer/testnet/tx/9a74e57f77e1fc1943347da039912abe8dde6b944f06463fdf919bf72da728cb |
| 2. Second lender looks it up, paying 0.001 USDC via x402 (HTTP 200, status `2` = financed) | https://stellar.expert/explorer/testnet/tx/06c438e5cc97a172fc4a9fb56d9053acfe2e330d3f791a17dc494db902519276 |
| 3. Same invoice written with full-width characters and commas: same fingerprint, rejected | `DUPLICATE_FINANCING` (`Error(Contract, #1)`) |
| 4. Invoice due 90 days after delivery: blocked by the rule, never registered | `VIOLATION` |

Everything here ran on testnet with test tokens only. Testnet is reset periodically, so these links may expire.

## How it works

1. **Fingerprint.** `sha256(seller registration no. | invoice no. | amount | currency)` after normalization
   (NFKC full/half-width, hyphens, spaces, thousands separators, case). The hash is deterministic and unsalted
   on purpose: two lenders must derive the same value for the same invoice, otherwise duplicates cannot be detected.
2. **Registry (Soroban).** `query(fp)` returns one of four states: `0` unregistered, `1` registered/unfinanced,
   `2` financed, `3` cancelled. `register(fp, lender, status)` requires the lender's signature.
   A second lender trying to mark a financed invoice as financed is rejected. Only the financing lender can cancel.
3. **Rule engine.** Payment-term checks are pluggable. The first ruleset, `JP_TORITEKI_2026`, checks that the due date is
   within 60 days of the delivery date (Japan's amended subcontracting act, effective 2026-01-01, targets payment
   periods counted from receipt of goods). If the delivery date is missing, the result is `UNDETERMINED`, never a pass.
   A `generic` ruleset takes a day limit as a parameter. Other countries' legal content is intentionally not asserted.
4. **Parser.** Reads Japan's Peppol-based e-invoice format (JP PINT, UBL XML): seller registration number, invoice number,
   payable amount, due date, and `ActualDeliveryDate` (optional in the format).
5. **Paid lookup API.** `GET /lookup?fp=...` is protected by x402 middleware (0.001 USDC, `stellar:testnet`).
   The client pays, the API reads the contract, and returns the status.

```
 invoice XML ──parse──▶ normalize ──▶ fingerprint ──▶ rule check ──▶ register (lender signs)
                                          │
 other lender ──x402 pay──▶ /lookup?fp= ──┴──▶ Soroban contract ──▶ status
```

## Run it

Requirements: Node 20+, Stellar CLI, Rust with `wasm32v1-none` (only for the contract).

```bash
npm install
npm test                 # 5 unit tests (parser, fingerprint, rules, registry)
npm run demo:nopay       # local, no network
```

On-chain demo (needs two testnet identities, `me` and `lenderb`, created with `stellar keys generate <name> --network testnet --fund`):

```bash
npm run demo:onchain     # register / lookup / duplicate blocked / 60-day violation, on testnet
```

Paid lookup with x402 (needs a seller address with a USDC trustline in `PAY_TO` and a funded buyer key in `BUYER_SECRET`; copy `.env.example` to `.env`):

```bash
npm run server           # terminal 1
npm run demo:full        # terminal 2: includes a real x402 payment
```

Contract:

```bash
cd contract
cargo test                       # 3 tests
stellar contract build
```

`contract/Cargo.lock` is committed because `ed25519-dalek` must stay on 2.x to compile Soroban tests.

Sample invoices in `samples/` are synthetic: a normal one, a 90-day one, and a duplicate written with full-width characters and commas.

## Known limitations (please read)

Each item says what is limited, what is already in this repo, and what is left.

- **Public hashes can be guessed offline.** Seller registration numbers are public, and invoice numbers and amounts have low entropy, so someone can brute-force a fingerprint against the chain. Paying per query only raises the cost of using the API, not of guessing from public chain data.
  - *In this repo:* an optional private-group mode. Lenders who share a secret salt use `fingerprint(invoice, { salt })` (HMAC-SHA256), which outsiders cannot brute-force. It is covered by a test. Members of one group only see each other's invoices, so the open mode stays the default for cross-lender checks.
  - *Left:* zero-knowledge membership proofs, so the open registry can answer "is it registered?" without exposing guessable hashes.
- **Invoice authenticity is not verified.** The registry stores fingerprints; it does not check that an invoice is genuine.
  - *Left:* verify the Peppol / issuer signature before accepting a registration, and keep the lender's own diligence.
- **Cold start.** A duplicate check only helps once lenders register invoices through it. The x402 API and the plain contract call are meant to make that a one-line step for a lender or an agent.
- **The rule is a configuration of a date check, not legal advice.** `JP_TORITEKI_2026` implements a 60-day-from-delivery heuristic, and a missing delivery date is `UNDETERMINED`, never a pass. Rules are plug-ins, so a lawyer-reviewed ruleset can replace it without touching the contract.
- **Testnet only.** No audit, no mainnet deployment.

## Prior art

Shared invoice-fingerprint registries exist in traditional trade finance (for example MonetaGo's Secure Financing,
which exposes the same unfinanced / financed / cancelled states to banks). This project is not claiming to invent that idea.
The difference is access and settlement: an open, permissionless registry on Stellar that on-chain lending protocols and
AI agents can call with a per-query micropayment, plus country-specific payment-term rules as plug-ins.

## Repository layout

```
contract/        Soroban contract and tests (Rust)
src/normalize    fingerprint and normalization
src/parser       JP PINT (UBL) field extraction
src/rules        pluggable payment-term rules
src/registry     in-memory reference implementation of the contract
src/chain        thin wrapper around the Stellar CLI
src/server       x402-protected lookup API
src/client       x402 paying client
src/demo         end-to-end demo
samples/         synthetic invoices
```

## Next

- Zero-knowledge membership proofs, so the open registry does not expose guessable hashes
- Signature checks (Peppol / issuer) before a registration is accepted
- Zero-knowledge proof that a payment term complies with a ruleset, without revealing invoice details
- Lawyer-reviewed rulesets, more countries and invoice formats
- A small SDK so a lender can add the lookup in one line
- Mainnet deployment after an audit

## License

MIT. See `LICENSE`.
