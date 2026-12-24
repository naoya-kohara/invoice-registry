// JP PINT (Peppol UBL Invoice) から必要項目だけを取り出す最小パーサ。
// 依存ゼロ。名前空間プレフィックスの違い(cbc:/cac:/なし)を許容する。
function tag(xml, name) {
  const re = new RegExp(`<(?:\\w+:)?${name}(?:\\s[^>]*)?>([\\s\\S]*?)</(?:\\w+:)?${name}>`);
  const m = xml.match(re);
  return m ? m[1].trim() : null;
}
function block(xml, name) {
  return tag(xml, name);
}

export function parseInvoice(xml) {
  const supplier = block(xml, 'AccountingSupplierParty') ?? '';
  // 適格請求書発行事業者登録番号 (T+13桁)。PartyTaxScheme/CompanyID または PartyIdentification/ID
  const sellerId =
    tag(block(supplier, 'PartyTaxScheme') ?? '', 'CompanyID') ??
    tag(block(supplier, 'PartyIdentification') ?? '', 'ID');
  const total = block(xml, 'LegalMonetaryTotal') ?? '';
  const amountRe = /<(?:\w+:)?PayableAmount[^>]*currencyID="([^"]+)"[^>]*>([^<]+)</;
  const am = total.match(amountRe);
  const delivery = block(xml, 'Delivery') ?? '';
  const inv = {
    invoiceNumber: xml.replace(/<(?:\w+:)?AccountingSupplierParty[\s\S]*?<\/(?:\w+:)?AccountingSupplierParty>/, '')
      .match(/<(?:\w+:)?ID>([^<]+)<\/(?:\w+:)?ID>/)?.[1]?.trim() ?? null,
    sellerId,
    amount: am ? am[2].trim() : null,
    currency: am ? am[1] : null,
    dueDate: tag(xml, 'DueDate'),
    actualDeliveryDate: tag(delivery, 'ActualDeliveryDate'), // IBT-072 (任意項目)
  };
  for (const k of ['invoiceNumber', 'sellerId', 'amount', 'currency']) {
    if (!inv[k]) throw new Error(`required field missing: ${k}`);
  }
  return inv;
}
