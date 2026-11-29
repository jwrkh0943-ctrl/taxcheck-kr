/* ============================================================
   세금체크 KR · 계산 엔진 (2026년 귀속 기준)
   - 100% 브라우저 로컬 계산. 서버 전송 없음.
   - 근거: 소득세법 §47·§50·§55·§59·§59의3, 조세특례제한법 §95의2·§126의2,
           부가가치세법 §61·§63·§69 (2026년 시행령 기준)
   ============================================================ */
(function (root) {
  'use strict';

  var BASIC_DEDUCTION = 1500000;      // 기본공제 1인당
  var PENSION_LIMIT = 9000000;        // 연금저축+IRP 세액공제 한도
  var PENSION_SAVING_LIMIT = 6000000; // 연금저축 단독 한도
  var RENT_LIMIT = 10000000;          // 월세 세액공제 대상 월세 한도
  var STANDARD_CREDIT = 130000;       // 표준세액공제
  var LOCAL_RATE = 0.1;               // 개인지방소득세

  var BRACKETS = [
    { limit: 14000000, rate: 0.06, progressive: 0 },
    { limit: 50000000, rate: 0.15, progressive: 1260000 },
    { limit: 88000000, rate: 0.24, progressive: 5760000 },
    { limit: 150000000, rate: 0.35, progressive: 15440000 },
    { limit: 300000000, rate: 0.38, progressive: 19940000 },
    { limit: 500000000, rate: 0.40, progressive: 25940000 },
    { limit: 1000000000, rate: 0.42, progressive: 35940000 },
    { limit: Infinity, rate: 0.45, progressive: 65940000 }
  ];

  function num(v) {
    if (v === null || v === undefined || v === '') return 0;
    if (typeof v === 'number') return isFinite(v) ? v : 0;
    var n = Number(String(v).replace(/[^0-9.\-]/g, ''));
    return isFinite(n) ? n : 0;
  }
  function won(v) { return Math.round(v); }
  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

  /* ---------- 근로소득공제 (소득세법 §47) ---------- */
  function workDeduction(gross) {
    var g = Math.max(0, num(gross));
    var d;
    if (g <= 5000000) d = g * 0.7;
    else if (g <= 15000000) d = 3500000 + (g - 5000000) * 0.4;
    else if (g <= 45000000) d = 7500000 + (g - 15000000) * 0.15;
    else if (g <= 100000000) d = 12000000 + (g - 45000000) * 0.05;
    else d = 14750000 + (g - 100000000) * 0.02;
    return won(Math.min(d, 20000000));
  }

  /* ---------- 기본세율 (소득세법 §55) ---------- */
  function taxBracket(base) {
    var b = Math.max(0, num(base));
    for (var i = 0; i < BRACKETS.length; i++) {
      if (b <= BRACKETS[i].limit) {
        return {
          tax: won(Math.max(0, b * BRACKETS[i].rate - BRACKETS[i].progressive)),
          rate: BRACKETS[i].rate,
          progressive: BRACKETS[i].progressive
        };
      }
    }
    return { tax: 0, rate: 0.06, progressive: 0 };
  }

  /* ---------- 근로소득세액공제 (소득세법 §59) ---------- */
  function employmentCreditLimit(gross) {
    var g = num(gross);
    if (g <= 33000000) return 740000;
    if (g <= 70000000) return Math.max(660000, 740000 - (g - 33000000) * 0.008);
    if (g <= 120000000) return Math.max(500000, 660000 - (g - 70000000) * 0.5);
    return Math.max(200000, 500000 - (g - 120000000) * 0.5);
  }
  function employmentCredit(tax, gross) {
    var t = Math.max(0, num(tax));
    var raw = t <= 1300000 ? t * 0.55 : 715000 + (t - 1300000) * 0.3;
    var limit = employmentCreditLimit(gross);
    return { amount: won(Math.min(raw, limit, t)), raw: won(raw), limit: won(limit) };
  }

  /* ---------- 자녀세액공제 (8~20세, 2026년 귀속) ---------- */
  function childCredit(children) {
    var n = Math.floor(clamp(num(children), 0, 10));
    if (n <= 0) return 0;
    if (n === 1) return 250000;
    if (n === 2) return 550000;
    return 550000 + (n - 2) * 400000;
  }

  /* ---------- 신용카드 등 소득공제 (조특법 §126의2) ---------- */
  function cardDeduction(o) {
    o = o || {};
    var gross = Math.max(0, num(o.gross));
    var children = Math.floor(clamp(num(o.children), 0, 10));
    var credit = Math.max(0, num(o.credit));            // 신용카드
    var debit = Math.max(0, num(o.debit));              // 체크·직불·현금영수증
    var market = Math.max(0, num(o.market));            // 전통시장
    var transit = Math.max(0, num(o.transit));          // 대중교통
    var culture = Math.max(0, num(o.culture));          // 문화체육 (총급여 7천만 이하만)

    var cultureEligible = gross <= 70000000;
    if (!cultureEligible) { credit += culture; culture = 0; } // 7천만 초과분은 결제수단별로 반영

    var threshold = gross * 0.25;
    var used = credit + debit + market + transit + culture;
    var limitTiers = gross <= 70000000 ? [3000000, 3500000, 4000000] : [2500000, 2750000, 3000000];
    var limit = limitTiers[children >= 2 ? 2 : children];
    var extraLimit = gross <= 70000000 ? 3000000 : 2000000;

    var result = {
      threshold: won(threshold), used: won(used), limit: limit, extraLimit: extraLimit,
      beforeLimit: 0, deduction: 0, extra: 0, capped: false, cultureEligible: cultureEligible,
      rates: { credit: 0.15, debit: 0.30, market: 0.40, transit: 0.40, culture: 0.30 }
    };
    if (used <= threshold) {
      result.reason = 'threshold';
      return result;
    }

    // 공제액 = 결제수단별 공제액 합계 − 최저사용금액(낮은 공제율 순서로 차감)
    var value = credit * 0.15 + (debit + culture) * 0.30 + market * 0.40 + transit * 0.40;
    var remain = threshold;
    var take = Math.min(credit, remain); value -= take * 0.15; remain -= take;
    var take2 = Math.min(debit + culture, remain); value -= take2 * 0.30; remain -= take2;
    var take3 = Math.min(market + transit, remain); value -= take3 * 0.40; remain -= take3;

    var beforeLimit = Math.max(0, value);
    var extraPool = market * 0.40 + transit * 0.40 + (cultureEligible ? culture * 0.30 : 0);

    result.beforeLimit = won(beforeLimit);
    if (beforeLimit <= limit) {
      result.deduction = won(beforeLimit);
    } else {
      result.capped = true;
      var extra = Math.min(beforeLimit - limit, extraPool, extraLimit);
      result.extra = won(extra);
      result.deduction = won(limit + extra);
    }
    return result;
  }

  /* ---------- 연금계좌 세액공제 (소득세법 §59의3) ---------- */
  function pensionCredit(amount, grossOrIncome, isComprehensive) {
    var paid = Math.max(0, num(amount));
    var base = Math.max(0, num(grossOrIncome));
    var threshold = isComprehensive ? 45000000 : 55000000;
    var rate = base <= threshold ? 0.15 : 0.12;
    var eligible = Math.min(paid, PENSION_LIMIT);
    return {
      paid: won(paid), eligible: won(eligible), rate: rate, credit: won(eligible * rate),
      limit: PENSION_LIMIT, savingLimit: PENSION_SAVING_LIMIT
    };
  }

  /* ---------- 월세 세액공제 (조특법 §95의2) ---------- */
  function rentCredit(annualRent, gross, eligible) {
    var rent = Math.max(0, num(annualRent));
    var g = Math.max(0, num(gross));
    var ok = !!eligible && g > 0 && g <= 80000000 && rent > 0;
    var base = Math.min(rent, RENT_LIMIT);
    var rate = g <= 55000000 ? 0.17 : 0.15;
    return {
      eligible: ok, base: ok ? won(base) : 0, rate: rate,
      credit: ok ? won(base * rate) : 0, limit: RENT_LIMIT
    };
  }

  /* ---------- 연말정산 전체 계산 ---------- */
  function yearend(input) {
    var i = input || {};
    var gross = Math.max(0, num(i.gross));
    var paidTax = Math.max(0, num(i.paidTax));
    var dependents = Math.floor(clamp(num(i.dependents), 0, 20));
    var children = Math.floor(clamp(num(i.children), 0, 10));
    var nationalPension = Math.max(0, num(i.nationalPension));

    var workDed = workDeduction(gross);
    var earnedIncome = gross - workDed;

    var card = cardDeduction({
      gross: gross, children: children,
      credit: i.credit, debit: i.debit, market: i.market, transit: i.transit, culture: i.culture
    });

    var personal = BASIC_DEDUCTION * (1 + dependents);
    var totalIncomeDeduction = personal + card.deduction + nationalPension;
    var taxBase = Math.max(0, earnedIncome - totalIncomeDeduction);
    var bracket = taxBracket(taxBase);
    var grossTax = bracket.tax;

    var empCredit = employmentCredit(grossTax, gross);
    var childCr = childCredit(children);
    var pension = pensionCredit(i.pension, gross, false);
    var rent = rentCredit(i.rent, gross, i.rentEligible);
    var standard = rent.credit > 0 ? 0 : STANDARD_CREDIT;

    var creditSum = empCredit.amount + childCr + pension.credit + rent.credit + standard;
    var totalCredit = Math.min(grossTax, creditSum);
    var finalTax = Math.max(0, grossTax - totalCredit);
    var localTax = won(finalTax * LOCAL_RATE);

    var incomeDiff = paidTax - finalTax;               // + 환급 / − 추가납부
    var localDiff = won(paidTax * LOCAL_RATE) - localTax;
    var totalDiff = incomeDiff + localDiff;

    return {
      gross: gross, workDeduction: workDed, earnedIncome: earnedIncome,
      deductions: {
        personal: won(personal), card: card.deduction, nationalPension: won(nationalPension),
        total: won(totalIncomeDeduction)
      },
      card: card,
      taxBase: won(taxBase), grossTax: grossTax, marginalRate: bracket.rate,
      credits: {
        employment: empCredit.amount, child: childCr, pension: pension.credit,
        rent: rent.credit, standard: standard, total: won(totalCredit)
      },
      pension: pension, rent: rent, employment: empCredit,
      finalTax: finalTax, localTax: localTax,
      paidTax: won(paidTax), paidLocalTax: won(paidTax * LOCAL_RATE),
      incomeDiff: won(incomeDiff), localDiff: won(localDiff), totalDiff: won(totalDiff),
      refund: totalDiff >= 0,
      effectiveRate: taxBase > 0 ? (grossTax / taxBase) : 0,
      burdenRate: gross > 0 ? (finalTax + localTax) / gross : 0
    };
  }

  /* ---------- 직장인 + 부업(3.3%) 종합소득세 ---------- */
  function comprehensive(input) {
    var i = input || {};
    var gross = Math.max(0, num(i.gross));
    var paidEmploymentTax = Math.max(0, num(i.paidTax));
    var sideRevenue = Math.max(0, num(i.sideRevenue));
    var sideExpense = Math.max(0, num(i.sideExpense));
    var dependents = Math.floor(clamp(num(i.dependents), 0, 20));
    var children = Math.floor(clamp(num(i.children), 0, 10));
    var nationalPension = Math.max(0, num(i.nationalPension));
    var otherDeductions = Math.max(0, num(i.otherDeductions));

    var workDed = workDeduction(gross);
    var earnedIncome = gross - workDed;
    var sideIncome = Math.max(0, sideRevenue - sideExpense);
    var totalIncome = earnedIncome + sideIncome;

    var personal = BASIC_DEDUCTION * (1 + dependents);
    var incomeDeduction = personal + nationalPension + otherDeductions;
    var taxBase = Math.max(0, totalIncome - incomeDeduction);
    var bracket = taxBracket(taxBase);
    var grossTax = bracket.tax;

    var share = totalIncome > 0 ? earnedIncome / totalIncome : 0;
    var earnedTax = grossTax * share;
    var empCredit = employmentCredit(earnedTax, gross);

    var pension = pensionCredit(i.pension, totalIncome, true);
    var childCr = childCredit(children);
    var creditSum = Math.min(grossTax, empCredit.amount + pension.credit + childCr + STANDARD_CREDIT);
    var finalTax = Math.max(0, grossTax - creditSum);
    var localTax = won(finalTax * LOCAL_RATE);

    var sideIncomeTax = won(sideRevenue * 0.03);
    var sideLocalTax = won(sideRevenue * 0.003);
    var paidTotal = paidEmploymentTax + won(paidEmploymentTax * LOCAL_RATE) + sideIncomeTax + sideLocalTax;
    var due = finalTax + localTax - paidTotal;   // + 추가납부 / − 환급

    var sideOnlyTax = 0;
    if (sideIncome > 0) {
      var without = taxBracket(Math.max(0, earnedIncome - incomeDeduction)).tax;
      sideOnlyTax = Math.max(0, grossTax - without);
    }

    return {
      gross: gross, workDeduction: workDed, earnedIncome: earnedIncome,
      sideRevenue: sideRevenue, sideExpense: sideExpense, sideIncome: sideIncome,
      totalIncome: totalIncome, personal: won(personal),
      incomeDeduction: won(incomeDeduction), taxBase: taxBase,
      grossTax: grossTax, marginalRate: bracket.rate,
      employmentShare: share, employmentTax: won(earnedTax),
      credits: { employment: empCredit.amount, pension: pension.credit, child: childCr, standard: STANDARD_CREDIT, total: won(creditSum) },
      pension: pension,
      finalTax: finalTax, localTax: localTax,
      paid: { employmentTax: paidEmploymentTax, employmentLocal: won(paidEmploymentTax * LOCAL_RATE), sideIncomeTax: sideIncomeTax, sideLocalTax: sideLocalTax, total: paidTotal },
      due: due, additional: due >= 0, feeRate: grossTax > 0 ? sideOnlyTax / Math.max(1, taxBase - Math.max(0, earnedIncome - incomeDeduction)) : 0
    };
  }

  /* ---------- 부가세: 간이 vs 일반 (부가가치세법 §61·§63·§69) ---------- */
  var VAT_INDUSTRIES = [
    { key: 'retail', label: '소매업 · 음식점업', rate: 0.15 },
    { key: 'manufacture', label: '제조업 · 농림어업 · 소화물 운송', rate: 0.20 },
    { key: 'lodging', label: '숙박업', rate: 0.25 },
    { key: 'service', label: '건설 · 정보통신 · 그 밖의 서비스업', rate: 0.30 },
    { key: 'professional', label: '전문 · 과학 · 기술 · 부동산 관련 서비스', rate: 0.40 }
  ];

  function vatCompare(input) {
    var i = input || {};
    var revenue = Math.max(0, num(i.revenue));      // 연 매출 (공급대가, 부가세 포함)
    var purchases = Math.max(0, num(i.purchases));  // 연 매입 (세금계산서·카드 매출전표 받은 금액, 공급대가)
    var industryRate = num(i.industryRate);
    if (!industryRate) industryRate = 0.30;

    var simpleGross = revenue * industryRate * 0.10;
    var simpleCredit = purchases * 0.005;
    var simpleBeforeExempt = Math.max(0, simpleGross - simpleCredit);
    var simpleExempt = revenue > 0 && revenue < 48000000;
    var simple = simpleExempt ? 0 : won(simpleBeforeExempt);

    var generalSalesTax = revenue / 1.1 * 0.10;
    var generalPurchaseTax = purchases / 1.1 * 0.10;
    var general = won(generalSalesTax - generalPurchaseTax);

    var threshold = 104000000;
    return {
      revenue: won(revenue), purchases: won(purchases), industryRate: industryRate,
      simple: {
        tax: simple, gross: won(simpleGross), credit: won(simpleCredit),
        exempt: simpleExempt, exemptionLine: 48000000,
        effectiveRate: revenue > 0 ? simple / revenue : 0
      },
      general: {
        tax: general, salesTax: won(generalSalesTax), purchaseTax: won(generalPurchaseTax),
        refund: general < 0, effectiveRate: revenue > 0 ? general / revenue : 0
      },
      simpleEligible: revenue > 0 && revenue < threshold,
      threshold: threshold,
      cheaper: simple < general ? 'simple' : (general < simple ? 'general' : 'same'),
      difference: Math.abs(simple - general)
    };
  }

  /* ---------- 플랫폼 셀러 마진 ---------- */
  var COUPANG_CATEGORIES = [
    { key: 'fashion', label: '패션 · 의류 · 잡화', rate: 0.105 },
    { key: 'beauty', label: '뷰티 · 화장품', rate: 0.096 },
    { key: 'food', label: '식품', rate: 0.106 },
    { key: 'living', label: '생활용품', rate: 0.078 },
    { key: 'digital', label: '가전 · 디지털 (기본)', rate: 0.078 },
    { key: 'pc', label: '컴퓨터 · 태블릿 PC', rate: 0.05 },
    { key: 'monitor', label: '모니터', rate: 0.045 },
    { key: 'book', label: '도서 · 문구 · 완구 · 주방', rate: 0.108 },
    { key: 'pet', label: '반려동물 · 스포츠 · 가구', rate: 0.108 }
  ];

  function kmongFee(price) {
    var p = Math.max(0, num(price));
    var service = Math.min(p, 700000) * 0.164
      + clamp(p - 700000, 0, 1300000) * 0.094
      + Math.max(0, p - 2000000) * 0.044;
    var payment = p * 0.033;
    var feeNet = service + payment;
    return feeNet * 1.1; // 수수료에 붙는 부가세 포함
  }

  function platformFee(platform, price, opt) {
    opt = opt || {};
    var p = Math.max(0, num(price));
    switch (platform) {
      case 'coupang': {
        var cat = num(opt.categoryRate) || 0.108;
        var base = p * cat + p * 0.029;          // 판매수수료 + 결제수수료 2.9%
        return { gross: base * 1.1, label: '판매수수료 ' + (cat * 100).toFixed(1) + '% + 결제 2.9% (VAT 별도)' };
      }
      case 'smartstore': {
        var sales = num(opt.salesFeeRate); if (!sales) sales = 0.03;
        var order = num(opt.orderFeeRate); if (!order) order = 0.01947;
        return { gross: p * (sales + order), label: '판매 ' + (sales * 100).toFixed(2) + '% + 주문관리 ' + (order * 100).toFixed(3) + '% (VAT 포함)' };
      }
      case 'kmong':
        return { gross: kmongFee(p), label: '이용료 16.4/9.4/4.4% + 결제망 3.3% + VAT' };
      case 'youtube':
        return { gross: p * 0.45, label: 'YouTube 광고 수익 배분 45%' };
      case 'affiliate': {
        var rate = num(opt.affiliateRate); if (!rate) rate = 0.03;
        return { gross: 0, label: '제휴 수수료 ' + (rate * 100).toFixed(1) + '% 수입' };
      }
      case 'custom': {
        var c = num(opt.customRate);
        return { gross: p * c, label: '직접 입력 ' + (c * 100).toFixed(2) + '%' };
      }
      default:
        return { gross: 0, label: '' };
    }
  }

  function margin(input) {
    var i = input || {};
    var platform = i.platform || 'coupang';
    var price = Math.max(0, num(i.price));       // 고객 결제액 (부가세 포함)
    var cogs = Math.max(0, num(i.cogs));         // 상품 원가 (부가세 포함)
    var shipping = Math.max(0, num(i.shipping)); // 내가 부담하는 배송비
    var packing = Math.max(0, num(i.packing));
    var ad = Math.max(0, num(i.ad));
    var rr = num(i.returnRate);
    if (rr > 1) rr = rr / 100;
    var returnRate = clamp(rr, 0, 1);
    var vatMode = i.vatMode || 'general';        // general | simple | exempt
    var industryRate = num(i.industryRate) || 0.15;

    var feeInfo = platformFee(platform, price, i);
    var income = platform === 'affiliate' ? price * (num(i.affiliateRate) || 0.03) : price;
    var feeGross = feeInfo.gross;

    var vatDiv = vatMode === 'exempt' ? 1 : 1.1;
    var revenueNet = income / vatDiv;
    var feeNet = vatMode === 'general' ? feeGross / 1.1 : feeGross;
    var cogsNet = cogs / vatDiv;
    var shippingCost = vatMode === 'general' ? shipping / 1.1 : shipping;
    var packingCost = vatMode === 'general' ? packing / 1.1 : packing;
    var adCost = vatMode === 'general' ? ad / 1.1 : ad;

    var returnLoss = returnRate * (shippingCost * 2 + packingCost);
    var vatCost = 0;
    if (vatMode === 'simple') {
      vatCost = Math.max(0, revenueNet * industryRate * 0.10 - cogsNet * 0.005);
    }

    var profit = revenueNet - feeNet - cogsNet - shippingCost - packingCost - adCost - returnLoss - vatCost;

    function profitAt(p) {
      var f = platformFee(platform, p, i).gross;
      var inc = platform === 'affiliate' ? p * (num(i.affiliateRate) || 0.03) : p;
      var rev = inc / vatDiv;
      var fee = vatMode === 'general' ? f / 1.1 : f;
      var vc = vatMode === 'simple' ? Math.max(0, rev * industryRate * 0.10 - cogsNet * 0.005) : 0;
      return rev - fee - cogsNet - shippingCost - packingCost - adCost - returnLoss - vc;
    }

    var lo = 0, hi = Math.max(price * 5, price + 10000);
    for (var k = 0; k < 64; k++) {
      var mid = (lo + hi) / 2;
      if (profitAt(mid) > 0) hi = mid; else lo = mid;
    }
    var breakeven = profitAt(hi) > 0 ? won(hi) : 0;

    return {
      platform: platform, price: won(price), feeGross: won(feeGross), feeNet: won(feeNet),
      feeLabel: feeInfo.label, revenueNet: won(revenueNet), cogsNet: won(cogsNet),
      shipping: won(shippingCost), packing: won(packingCost), ad: won(adCost),
      returnLoss: won(returnLoss), vatCost: won(vatCost),
      profit: won(profit), marginRate: revenueNet > 0 ? profit / revenueNet : 0,
      settlement: won(income - feeGross), breakeven: breakeven,
      vatMode: vatMode, income: won(income)
    };
  }

  var API = {
    BASIC_DEDUCTION: BASIC_DEDUCTION, PENSION_LIMIT: PENSION_LIMIT, RENT_LIMIT: RENT_LIMIT,
    STANDARD_CREDIT: STANDARD_CREDIT, BRACKETS: BRACKETS,
    VAT_INDUSTRIES: VAT_INDUSTRIES, COUPANG_CATEGORIES: COUPANG_CATEGORIES,
    num: num, won: won,
    workDeduction: workDeduction, taxBracket: taxBracket, incomeTax: taxBracket,
    employmentCreditLimit: employmentCreditLimit, employmentCredit: employmentCredit,
    childCredit: childCredit, cardDeduction: cardDeduction, pensionCredit: pensionCredit,
    rentCredit: rentCredit, yearend: yearend, comprehensive: comprehensive,
    vatCompare: vatCompare, margin: margin, platformFee: platformFee, kmongFee: kmongFee
  };

  root.TaxKR = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
})(typeof window !== 'undefined' ? window : globalThis);
