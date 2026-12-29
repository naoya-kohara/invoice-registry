/* invoice-registry: browser-side copy of the core logic (same rules as src/*.mjs).
   Classic script (no modules) so docs/index.html also works when opened from disk. */
(function (root) {
  var DAY = 86400000;

  function normalizeId(s) {
    return String(s == null ? '' : s).normalize('NFKC')
      .replace(/[\s\-\u2010\u2011\u2012\u2013\u2014\u2015\u30fc\u2212]/g, '').toUpperCase();
  }
  function normalizeAmount(a) {
    var n = String(a == null ? '' : a).normalize('NFKC').replace(/[,\s]/g, '');
    if (!/^\d+(\.\d+)?$/.test(n)) throw new Error('invalid amount: ' + a);
    var parts = n.split('.'), i = parts[0], f = parts[1] || '';
    return (i.replace(/^0+(?=\d)/, '') + (f ? '.' + f.replace(/0+$/, '') : '')).replace(/\.$/, '');
  }
  function fingerprintInput(inv) {
    return [normalizeId(inv.sellerId), normalizeId(inv.invoiceNumber),
      normalizeAmount(inv.amount), String(inv.currency == null ? '' : inv.currency).toUpperCase()].join('|');
  }
  async function fingerprint(inv) {
    var data = new TextEncoder().encode(fingerprintInput(inv));
    var buf = await crypto.subtle.digest('SHA-256', data);
    return Array.prototype.map.call(new Uint8Array(buf), function (b) { return b.toString(16).padStart(2, '0'); }).join('');
  }

  function tag(xml, name) {
    var m = xml.match(new RegExp('<(?:\\w+:)?' + name + '(?:\\s[^>]*)?>([\\s\\S]*?)</(?:\\w+:)?' + name + '>'));
    return m ? m[1].trim() : null;
  }
  function parseInvoice(xml) {
    var supplier = tag(xml, 'AccountingSupplierParty') || '';
    var sellerId = tag(tag(supplier, 'PartyTaxScheme') || '', 'CompanyID') ||
      tag(tag(supplier, 'PartyIdentification') || '', 'ID');
    var total = tag(xml, 'LegalMonetaryTotal') || '';
    var am = total.match(/<(?:\w+:)?PayableAmount[^>]*currencyID="([^"]+)"[^>]*>([^<]+)</);
    var delivery = tag(xml, 'Delivery') || '';
    var rest = xml.replace(/<(?:\w+:)?AccountingSupplierParty[\s\S]*?<\/(?:\w+:)?AccountingSupplierParty>/, '');
    var idm = rest.match(/<(?:\w+:)?ID>([^<]+)<\/(?:\w+:)?ID>/);
    var inv = {
      invoiceNumber: idm ? idm[1].trim() : null,
      sellerId: sellerId,
      amount: am ? am[2].trim() : null,
      currency: am ? am[1] : null,
      dueDate: tag(xml, 'DueDate'),
      actualDeliveryDate: tag(delivery, 'ActualDeliveryDate')
    };
    ['invoiceNumber', 'sellerId', 'amount', 'currency'].forEach(function (k) {
      if (!inv[k]) throw new Error('required field missing: ' + k);
    });
    return inv;
  }

  function days(a, b) { return Math.round((Date.parse(b) - Date.parse(a)) / DAY); }
  function evaluateRule(inv) { // JP_TORITEKI_2026
    if (!inv.dueDate) return { result: 'UNDETERMINED', reason: 'DueDate is missing' };
    if (!inv.actualDeliveryDate)
      return { result: 'UNDETERMINED', reason: 'ActualDeliveryDate is missing, so the 60-day rule cannot be judged' };
    var d = days(inv.actualDeliveryDate, inv.dueDate);
    return d <= 60 ? { result: 'OK', reason: d + ' days from delivery to due date (60 or fewer)' }
                   : { result: 'VIOLATION', reason: d + ' days from delivery to due date (more than 60)' };
  }

  var api = { normalizeId: normalizeId, normalizeAmount: normalizeAmount, fingerprintInput: fingerprintInput,
    fingerprint: fingerprint, parseInvoice: parseInvoice, evaluateRule: evaluateRule };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.InvoiceLib = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
