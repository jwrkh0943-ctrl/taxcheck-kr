/* ============================================================
   세금체크 KR · 상속세·증여세 엔진 (2026년 상속개시·증여분)
   - 100% 브라우저 로컬 계산. 서버 전송 없음.
   - 근거: 상속세 및 증여세법 §18~§24, §26, §27, §28, §47, §53,
           §53의2, §55~§57, §69, 시행령 §46의3
   - 2026-12-02 국회 통과 상증세법 개정(주가누르기 2028 시행,
     가업상속공제 2027-07-01 시행)은 2026년 상속·증여분에 미적용.
   ============================================================ */
(function (root) {
  'use strict';

  var YEN = 1; // 문서화용

  /* 증여재산공제 10년 누계 한도 (상증법 §53) */
  var GIFT_BASE = {
    spouse: 600000000,        // 배우자 6억
    parent: 50000000,         // 직계존속 5천만 (미성년 수증자 2천만)
    parentMinor: 20000000,
    child: 50000000,          // 직계비속 5천만
    otherRelative: 10000000,  // 기타친족(6촌 이내 혈족, 4촌 이내 인척) 1천만
    other: 0
  };

  var MB_LIMIT = 100000000;   // 혼인·출산 증여재산공제 평생 합산 1억 (§53의2③)
  var MIN_TAXABLE = 500000;   // 과세표준 50만원 미만은 과세하지 않음 (§25②, §55②)
  var CREDIT_RATE = 0.03;     // 신고세액공제 3% (§69)
  var SPOUSE_DED_MIN = 500000000;   // 배우자공제 최소 5억 (§19④)
  var SPOUSE_DED_MAX = 3000000000;  // 배우자공제 최대 30억 (§19①2호)
  var INHERIT_BASIC = 200000000;    // 기초공제 2억 (§18)
  var INHERIT_LUMP = 500000000;     // 일괄공제 5억 (§21)
  var CHILD_DED = 50000000;         // 자녀 1인당 5천만 (§20①1호)
  var MINOR_YEAR = 10000000;        // 미성년자 1천만 × 19세까지 연수 (§20①2호)
  var ELDERLY_DED = 50000000;       // 65세 이상 1인당 5천만 (§20①3호)
  var FIN_DED_CAP = 200000000;      // 금융재산상속공제 최대 2억 (§22)
  var COHABIT_CAP = 600000000;      // 동거주택상속공제 최대 6억 (§23의2)
  var FUNERAL_CAP = 15000000;       // 장례비 공제 한도 1,500만 (§14)

  /* 상속세·증여세 공통 5단계 누진세율 (§26, §56) */
  var RATES = [
    { limit: 100000000, rate: 0.10, progressive: 0 },
    { limit: 500000000, rate: 0.20, progressive: 10000000 },
    { limit: 1000000000, rate: 0.30, progressive: 60000000 },
    { limit: 3000000000, rate: 0.40, progressive: 160000000 },
    { limit: Infinity, rate: 0.50, progressive: 460000000 }
  ];

  function num(v) {
    if (v === null || v === undefined || v === '') return 0;
    if (typeof v === 'number') return isFinite(v) ? v : 0;
    var n = Number(String(v).replace(/[^0-9.\-]/g, ''));
    return isFinite(n) ? n : 0;
  }
  function won(v) { return Math.floor(isFinite(v) ? v : 0); }
  function pos(v) { return Math.max(0, num(v)); }
  function int(v, lo, hi) {
    var n = Math.floor(num(v));
    return Math.max(lo, Math.min(hi, n));
  }
  function floor10(v) { return Math.floor(Math.max(0, v) / 10) * 10; }

  /* 과세표준 → 산출세액 (원 미만 절사) */
  function bracketTax(base) {
    var b = Math.max(0, num(base));
    for (var i = 0; i < RATES.length; i++) {
      if (b <= RATES[i].limit) {
        return {
          tax: won(Math.max(0, b * RATES[i].rate - RATES[i].progressive)),
          rate: RATES[i].rate,
          progressive: RATES[i].progressive,
          limit: RATES[i].limit
        };
      }
    }
    return { tax: 0, rate: 0.5, progressive: 460000000, limit: Infinity };
  }

  function giftBaseCap(giver, recipientMinor) {
    if (giver === 'spouse') return GIFT_BASE.spouse;
    if (giver === 'parent' || giver === 'grandparent') {
      return recipientMinor ? GIFT_BASE.parentMinor : GIFT_BASE.parent;
    }
    if (giver === 'child') return GIFT_BASE.child;
    if (giver === 'otherRelative') return GIFT_BASE.otherRelative;
    return GIFT_BASE.other;
  }

  /* ---------------- 증여세 ----------------
     재차증여 합산(§47②)은 10년 내 동일인 증여 과세가액 합계가
     1천만원 이상일 때 적용하고, 합산 과세표준으로 산출세액을 낸 뒤
     기납부 증여세액을 빼서 이번 증여분을 구한다.
     세대생략 할증(§57, 시행령 §46의3)은 이번 증여분 산출세액 × 30%
     (미성년 수증자 & 증여재산가액 20억 초과 40%)로 계산한다.
  ------------------------------------------- */
  function giftTax(input) {
    var i = input || {};
    var amount = pos(i.amount);
    var giver = ['spouse', 'parent', 'grandparent', 'child', 'otherRelative', 'other'].indexOf(i.giver) >= 0 ? i.giver : 'parent';
    var minor = !!i.recipientMinor;
    var baseCap = giftBaseCap(giver, minor);

    var prior = pos(i.priorAmount);
    if (prior < 10000000) prior = 0;             // 1천만원 미만은 합산 제외
    var priorTaxPaid = pos(i.priorTax);
    var aggregate = prior + amount;

    var baseDeduction = Math.min(baseCap, aggregate);
    var isAscendant = (giver === 'parent' || giver === 'grandparent');
    var mbUsed = Math.min(MB_LIMIT, pos(i.mbUsed));
    var mbAvailable = Math.max(0, MB_LIMIT - mbUsed);
    var mbDeduction = 0;
    if (i.mbApply && isAscendant) {
      mbDeduction = Math.min(mbAvailable, Math.max(0, aggregate - baseDeduction));
    }
    var taxable = Math.max(0, aggregate - baseDeduction - mbDeduction);
    var taxedBase = taxable < MIN_TAXABLE ? 0 : taxable;
    var taxOnAggregate = bracketTax(taxedBase).tax;
    var priorTaxCredit = Math.min(priorTaxPaid, taxOnAggregate);
    var taxThisGift = taxOnAggregate - priorTaxCredit;

    var skip = !!i.generationSkip && giver === 'grandparent';
    var skipRate = 0;
    if (skip) {
      skipRate = (minor && aggregate > 2000000000) ? 0.40 : 0.30;
    }
    var surcharge = Math.floor(taxThisGift * skipRate);

    var reportCredit = i.reportFiled === false ? 0 : Math.floor((taxThisGift + surcharge) * CREDIT_RATE);
    var finalTax = floor10(Math.max(0, taxThisGift + surcharge - reportCredit));

    return {
      amount: won(amount),
      giver: giver,
      baseCap: won(baseCap),
      prior: won(prior),
      aggregate: won(aggregate),
      deductions: {
        base: won(baseDeduction),
        marriageBirth: won(mbDeduction),
        marriageBirthAvailable: won(mbAvailable),
        total: won(baseDeduction + mbDeduction)
      },
      taxable: won(taxable),
      taxOnAggregate: won(taxOnAggregate),
      priorTaxCredit: won(priorTaxCredit),
      taxThisGift: won(taxThisGift),
      skip: skip,
      skipRate: skipRate,
      surcharge: won(surcharge),
      reportCredit: won(reportCredit),
      finalTax: won(finalTax),
      effectiveRate: amount > 0 ? finalTax / amount : 0,
      hasTax: taxedBase > 0
    };
  }

  /* ---------------- 상속세 ----------------
     과세가액 = 상속재산 + 사전증여(10년) − 채무 − 장례비(1,500만 한도)
     공제 = (기초+인적 vs 일괄 5억) + 배우자 + 금융재산 + 동거주택
     배우자공제 = min(30억, 법정상속분 한도, max(실제 상속액, 5억))
     공제 한도(§24) = 과세가액 − (과세가액 5억 초과 시 사전증여 가산액)
  ------------------------------------------- */
  function inheritanceTax(input) {
    var i = input || {};
    var estate = pos(i.estate);
    var financial = Math.min(pos(i.financial), estate);
    var financialDebt = Math.min(pos(i.financialDebt), financial);
    var otherDebt = pos(i.otherDebt);
    var funeral = Math.min(pos(i.funeral), FUNERAL_CAP);
    var prior = pos(i.priorGift);
    var priorTax = pos(i.priorGiftTax);

    var taxableEstate = Math.max(0, estate + prior - financialDebt - otherDebt - funeral);

    var spouse = !!i.spouse;
    var children = int(i.children, 0, 20);
    var minorChildren = int(i.minorChildren, 0, children);
    var minorAge = int(i.minorAge, 0, 18);
    var elderly = int(i.elderly, 0, 20);

    var childDeduction = children * CHILD_DED;
    var minorDeduction = minorChildren * MINOR_YEAR * Math.max(1, 19 - minorAge);
    var elderlyDeduction = elderly * ELDERLY_DED;
    var personalDeduction = INHERIT_BASIC + childDeduction + minorDeduction + elderlyDeduction;
    var spouseOnly = spouse && children === 0;
    var lumpDeduction = spouseOnly ? personalDeduction : Math.max(personalDeduction, INHERIT_LUMP);

    var spouseShare = children > 0 ? 1.5 / (1.5 + children) : 1;
    var legalLimit = Math.floor((estate + prior) * spouseShare);
    var spouseLimit = Math.min(legalLimit, SPOUSE_DED_MAX);
    var spouseActualInput = pos(i.spouseActual);
    var spouseActual = spouseActualInput > 0 ? spouseActualInput : spouseLimit;
    var spouseDeduction = 0;
    if (spouse) {
      /* 실제 상속액이 5억 미만이면 법정상속분 한도와 관계없이 5억 (§19④) */
      spouseDeduction = spouseActual < SPOUSE_DED_MIN
        ? SPOUSE_DED_MIN
        : Math.min(spouseActual, spouseLimit, SPOUSE_DED_MAX);
    }

    var netFinancial = Math.max(0, financial - financialDebt);
    var financialDeduction = 0;
    if (netFinancial > 0) {
      financialDeduction = netFinancial <= 20000000
        ? netFinancial
        : Math.min(FIN_DED_CAP, Math.max(20000000, Math.floor(netFinancial * 0.2)));
    }

    var cohabitDeduction = Math.min(pos(i.cohabitHouse), COHABIT_CAP);

    var deductionTotal = lumpDeduction + spouseDeduction + financialDeduction + cohabitDeduction;
    var deductionLimit = Math.max(0, taxableEstate - (taxableEstate > INHERIT_LUMP ? prior : 0));
    var deduction = Math.min(deductionTotal, deductionLimit, taxableEstate);
    var taxable = Math.max(0, taxableEstate - deduction);
    var taxedBase = taxable < MIN_TAXABLE ? 0 : taxable;
    var bracket = bracketTax(taxedBase);
    var grossTax = bracket.tax;

    var giftTaxCredit = 0;
    if (taxedBase > 0 && priorTax > 0 && taxableEstate > INHERIT_LUMP && prior > 0) {
      var share = Math.min(1, prior / taxedBase);
      giftTaxCredit = Math.min(grossTax, priorTax, Math.floor(grossTax * share));
    }
    var afterGiftCredit = grossTax - giftTaxCredit;
    var reportCredit = i.reportFiled === false ? 0 : Math.floor(afterGiftCredit * CREDIT_RATE);
    var finalTax = floor10(Math.max(0, afterGiftCredit - reportCredit));

    return {
      estate: won(estate),
      financial: won(financial),
      priorGift: won(prior),
      debts: won(financialDebt + otherDebt),
      funeral: won(funeral),
      taxableEstate: won(taxableEstate),
      deductions: {
        personal: won(personalDeduction),
        lump: won(lumpDeduction),
        lumpApplied: !spouseOnly && INHERIT_LUMP >= personalDeduction,
        spouse: won(spouseDeduction),
        spouseLimit: won(spouseLimit),
        spouseLegal: won(legalLimit),
        spouseActual: won(spouseActual),
        financial: won(financialDeduction),
        cohabit: won(cohabitDeduction),
        total: won(deduction)
      },
      minorDeduction: won(minorDeduction),
      childDeduction: won(childDeduction),
      elderlyDeduction: won(elderlyDeduction),
      taxable: won(taxable),
      grossTax: won(grossTax),
      giftTaxCredit: won(giftTaxCredit),
      reportCredit: won(reportCredit),
      finalTax: won(finalTax),
      marginalRate: bracket.rate,
      effectiveRate: estate > 0 ? finalTax / estate : 0,
      hasTax: taxedBase > 0
    };
  }

  var API = {
    RATES: RATES, GIFT_BASE: GIFT_BASE, MB_LIMIT: MB_LIMIT,
    num: num, bracketTax: bracketTax, giftBaseCap: giftBaseCap,
    giftTax: giftTax, inheritanceTax: inheritanceTax
  };
  root.InheritanceKR = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
})(typeof window !== 'undefined' ? window : globalThis);
