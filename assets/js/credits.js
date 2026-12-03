/* ============================================================
   세금체크 KR · 연말정산 카드·월세 절세 비교 (2026년 귀속)
   - 기존 tax-engine.js(TaxKR.yearend)를 그대로 쓰고, 카드·월세를 넣기 전/후를 비교한다.
   - 근거: 조세특례제한법 §95의2(월세)·§126의2(신용카드), 소득세법 §59의4(표준세액공제)
   ============================================================ */
(function (root) {
  'use strict';

  function num(v) {
    if (v === null || v === undefined || v === '') return 0;
    if (typeof v === 'number') return isFinite(v) ? v : 0;
    var n = Number(String(v).replace(/[^0-9.\-]/g, ''));
    return isFinite(n) ? n : 0;
  }
  function won(v) { return Math.round(isFinite(v) ? v : 0); }

  function compare(input) {
    var i = input || {};
    var T = root.TaxKR;
    if (!T) throw new Error('TaxKR engine is not loaded');

    var gross = Math.max(0, num(i.gross));
    var dependents = Math.floor(Math.max(0, num(i.dependents)));
    var children = Math.floor(Math.max(0, num(i.children)));
    var paidTax = Math.max(0, num(i.paidTax));

    var cardInput = {
      credit: Math.max(0, num(i.credit)),
      debit: Math.max(0, num(i.debit)),
      market: Math.max(0, num(i.market)),
      transit: Math.max(0, num(i.transit)),
      culture: Math.max(0, num(i.culture))
    };
    var rentAnnual = Math.max(0, num(i.rent));
    var rentEligible = !!i.rentEligible;

    var base = T.yearend({
      gross: gross, dependents: dependents, children: children, paidTax: paidTax,
      credit: 0, debit: 0, market: 0, transit: 0, culture: 0,
      rent: 0, rentEligible: false
    });
    var full = T.yearend({
      gross: gross, dependents: dependents, children: children, paidTax: paidTax,
      credit: cardInput.credit, debit: cardInput.debit, market: cardInput.market,
      transit: cardInput.transit, culture: cardInput.culture,
      rent: rentAnnual, rentEligible: rentEligible
    });
    /* 표준세액공제(13만원)가 월세 세액공제보다 크면 월세 공제를 포기하는 편이 유리하다 */
    var standardCredit = T.STANDARD_CREDIT || 130000;
    var rentSkipped = false;
    if (rentEligible && rentAnnual > 0 && full.rent.credit > 0 && full.rent.credit < standardCredit) {
      rentSkipped = true;
      full = T.yearend({
        gross: gross, dependents: dependents, children: children, paidTax: paidTax,
        credit: cardInput.credit, debit: cardInput.debit, market: cardInput.market,
        transit: cardInput.transit, culture: cardInput.culture,
        rent: 0, rentEligible: false
      });
    }

    var baseTotalTax = base.finalTax + base.localTax;
    var fullTotalTax = full.finalTax + full.localTax;
    var savings = baseTotalTax - fullTotalTax;

    var used = cardInput.credit + cardInput.debit + cardInput.market + cardInput.transit + cardInput.culture;
    var threshold = won(gross * 0.25);

    return {
      gross: won(gross), dependents: dependents, children: children,
      card: full.card,
      cardUsed: won(used), threshold: threshold,
      thresholdLeft: won(Math.max(0, threshold - used)),
      thresholdPassed: used > threshold,
      usedOverThreshold: won(Math.max(0, used - threshold)),
      cultureEligible: gross > 0 && gross <= 70000000,
      rent: full.rent, rentAnnual: won(rentAnnual), rentSkipped: rentSkipped,
      taxBaseBefore: base.taxBase, taxBaseAfter: full.taxBase, taxBaseDrop: won(base.taxBase - full.taxBase),
      taxBefore: baseTotalTax, taxAfter: fullTotalTax,
      savings: won(savings), savingsRate: baseTotalTax > 0 ? savings / baseTotalTax : 0,
      base: base, full: full,
      refund: paidTax > 0 ? full.totalDiff : null
    };
  }

  var API = { num: num, won: won, compare: compare };
  root.CreditsKR = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
})(typeof window !== 'undefined' ? window : globalThis);
