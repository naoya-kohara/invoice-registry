# invoice-registry

**An open duplicate-financing check for invoices on Stellar, with pluggable payment-term rules.**
Built for Stellar Hacks: Full Orbit.

Before a lender funds an invoice, it can ask a shared, permissionless registry:
*"Has this invoice already been financed?"* and *"Does its payment term comply with the local rule?"*
Lookups are paid per query with **x402 (USDC on Stellar)**, so DeFi protocols and AI agents can call it without accounts or API keys.

No yield, no custody, no token. One small, verifiable primitive.

## What is verified on Stellar testnet

| Item | Evidence |
|---|---|
| Soroban contract (`query`, `register`) | `CCAPB5BLV4ZX4VFFFXGFDDAM2Y35TCCRGQGTJTMYYEPPIGQPWOFBVRL7` |
| Deploy tx | https://stellar.expert/explorer/testnet/tx/2c56f9edadff554d621b98f7d80649cba436f588f1512e48dcea7718486de11b |
| Register tx (invoice marked financed) | https://stellar.expert/explorer/testnet/tx/b9b082d847e99d561cecb7254c8bc654680e78894a02807e8df588855dbf746b |
| Register tx from `npm run demo:onchain` | https://stellar.expert/explorer/testnet/tx/e8b9ed2d43314ab94264d65e57142ab7efb4bee63ac8b24c502679d328661cd5 |
| Duplicate financing by a second lender | rejected by the contract with `Error(Contract, #1)` (DuplicateFinancing) |
| Paid lookup via x402 (testnet USDC) | https://stellar.expert/explorer/testnet/tx/5165bcefc354f629c619ee512c13d2cc8a9729aca0e7860080f065c3a4610ba7 |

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

- **Public hashes can be guessed offline.** Seller registration numbers are public, and invoice numbers and amounts have low entropy, so someone can brute-force a fingerprint against the chain. Paying per query only raises the cost of using the API, not of guessing from public chain data. A privacy-preserving version (e.g., zero-knowledge membership proofs) is future work.
- **Invoice authenticity is not verified.** The registry stores fingerprints; it does not check that an invoice is genuine. That would rely on Peppol-level signatures and the lender's own diligence.
- **Cold start.** A duplicate check only helps once lenders register invoices through it.
- **The rule is a configuration of a date check, not legal advice.** `JP_TORITEKI_2026` implements a 60-day-from-delivery heuristic. Check the current law before relying on it.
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

- Zero-knowledge proof that a payment term complies with a ruleset, without revealing invoice details
- More rulesets and invoice formats
- Mainnet deployment after an audit

## License

To be decided by the repository owner.
