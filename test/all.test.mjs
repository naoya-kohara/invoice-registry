import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseInvoice } from '../src/parser.mjs';
import { fingerprint, normalizeAmount } from '../src/normalize.mjs';
import { evaluate, OK, VIOLATION, UNDETERMINED } from '../src/rules.mjs';
import { Registry, STATUS } from '../src/registry.mjs';
const load = (n) => parseInvoice(readFileSync(new URL(`../samples/${n}.xml`, import.meta.url), 'utf8'));

test('parser extracts fields', () => {
  const i = load('normal');
  assert.equal(i.invoiceNumber, 'INV-2026-001');
  assert.equal(i.sellerId, 'T1234567890123');
  assert.equal(i.amount, '1100000');
  assert.equal(i.actualDeliveryDate, '2026-12-01');
});
test('fingerprint absorbs notation variance', () => {
  assert.equal(fingerprint(load('normal')), fingerprint(load('duplicate')));
  assert.notEqual(fingerprint(load('normal')), fingerprint(load('over60')));
});
test('amount normalization', () => {
  assert.equal(normalizeAmount('1,100,000'), '1100000');
  assert.equal(normalizeAmount('10.50'), '10.5');
  assert.throws(() => normalizeAmount('abc'));
});
test('JP rule: ok / violation / undetermined', () => {
  assert.equal(evaluate('JP_TORITEKI_2026', load('normal')).result, OK);
  assert.equal(evaluate('JP_TORITEKI_2026', load('over60')).result, VIOLATION);
  assert.equal(evaluate('JP_TORITEKI_2026', { dueDate: '2027-01-01' }).result, UNDETERMINED);
  assert.equal(evaluate('JP_TORITEKI_2026', { dueDate: '2027-01-30', actualDeliveryDate: '2026-12-01' }).result, OK); // ちょうど60日
});
test('registry blocks duplicate financing', () => {
  const r = new Registry(); const fp = fingerprint(load('normal'));
  assert.equal(r.query(fp), STATUS.UNREGISTERED);
  r.register(fp, 'A', STATUS.FINANCED);
  assert.throws(() => r.register(fp, 'B', STATUS.FINANCED), /DUPLICATE/);
  assert.throws(() => r.register(fp, 'B', STATUS.CANCELLED), /FORBIDDEN/);
  r.register(fp, 'A', STATUS.CANCELLED);
  assert.equal(r.query(fp), STATUS.CANCELLED);
});

test('optional shared salt: same group matches, outsiders and other salts differ', () => {
  const a = fingerprint(load('normal'), { salt: 'group-secret' });
  assert.equal(a, fingerprint(load('duplicate'), { salt: 'group-secret' }));
  assert.notEqual(a, fingerprint(load('normal')));
  assert.notEqual(a, fingerprint(load('normal'), { salt: 'other-secret' }));
});
