/* ============================================================
   세금체크 KR · 3.3% 프리랜서 종합소득세 엔진 (2026년 귀속)
   - 100% 브라우저 로컬 계산. 서버 전송 없음.
   - 근거: 소득세법 §50·§51·§51의3·§55·§59의4, 소득세법 시행령 §143④·§208⑤,
           국세청고시 제2026-14호(2025년 귀속 경비율), 지방세법 §103의13
   - 2026년 귀속 경비율은 2027년 3월 고시 예정 → 2025년 귀속 고시값을 기본값으로 쓴다.
   ============================================================ */
(function (root) {
  'use strict';

  var BASIC_DEDUCTION = 1500000;   // 기본공제 1인당
  var STANDARD_CREDIT = 70000;     // 표준세액공제 (사업소득자)
  var PENSION_LIMIT = 9000000;     // 연금계좌 세액공제 한도
  var LOCAL_RATE = 0.1;            // 개인지방소득세
  var SIMPLE_SPLIT = 40000000;     // 인적용역 단순경비율 기본율/초과율 구분 수입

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

  /* 업종 프리셋 — 2025년 귀속(2026년 5월 신고) 국세청 고시 단순·기준경비율 */
  var INDUSTRIES = [
    { code: '940926', name: '소프트웨어 프리랜서 (개발·유지보수)', simple: 0.644, excess: 0.502, standard: 0.209 },
    { code: '940909', name: '컴퓨터 프로그래머', simple: 0.641, excess: 0.497, standard: 0.174 },
    { code: '940306', name: '1인 미디어 콘텐츠 창작자 (유튜브·블로그)', simple: 0.641, excess: 0.497, standard: 0.121 },
    { code: '940100', name: '작가 (원고·집필)', simple: 0.587, excess: 0.422, standard: 0.072 },
    { code: '940600', name: '자문·감독·지도료·고문료', simple: 0.584, excess: 0.418, standard: 0.076 },
    { code: '940903', name: '재단사 및 학원 강사', simple: 0.617, excess: 0.464, standard: 0.154 },
    { code: '940925', name: '방과후 강사', simple: 0.693, excess: 0.570, standard: 0.193 },
    { code: '940918', name: '퀵서비스 배달원', simple: 0.794, excess: 0.712, standard: 0.198 }
  ];

  function num(v) {
    if (v === null || v === undefined || v === '') return 0;
    if (typeof v === 'number') return isFinite(v) ? v : 0;
    var n = Number(String(v).replace(/[^0-9.\-]/g, ''));
    return isFinite(n) ? n : 0;
  }
  function won(v) { return Math.round(isFinite(v) ? v : 0); }
  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
  function rate(v, dflt) {
    var n = num(v);
    if (!isFinite(n) || n <= 0) return dflt;
    return clamp(n > 1 ? n / 100 : n, 0, 0.99);
  }

  function taxBracket(base) {
    var b = Math.max(0, num(base));
    for (var i = 0; i < BRACKETS.length; i++) {
      if (b <= BRACKETS[i].limit) {
        return {
          tax: won(Math.max(0, b * BRACKETS[i].rate - BRACKETS[i].progressive)),
          rate: BRACKETS[i].rate,
          progressive: BRACKETS[i].progressive,
          limit: BRACKETS[i].limit
        };
      }
    }
    return { tax: 0, rate: 0.45, progressive: 0, limit: Infinity };
  }

  /* 인적용역 단순경비율: 4천만원까지 기본율, 초과분은 초과율 */
  function simpleExpense(revenue, baseRate, excessRate) {
    var first = Math.min(revenue, SIMPLE_SPLIT);
    var over = Math.max(0, revenue - SIMPLE_SPLIT);
    return won(first * baseRate + over * (excessRate || baseRate));
  }

  /* 노란우산공제 소득공제 한도 (사업소득금액 기준) */
  function yellowUmbrellaLimit(businessIncome) {
    var inc = Math.max(0, businessIncome);
    if (inc <= 40000000) return 6000000;
    if (inc <= 60000000) return 5000000;
    if (inc <= 100000000) return 4000000;
    return 2000000;
  }

  function calc(input) {
    var i = input || {};
    var revenue = Math.max(0, num(i.revenue));
    var dependents = Math.floor(clamp(num(i.dependents), 0, 20));
    var methods = ['simple', 'standard', 'book'];
    var method = methods.indexOf(i.method) >= 0 ? i.method : 'simple';

    var baseRate = rate(i.simpleRate, 0.644);
    var excessRate = rate(i.excessRate, 0.502);
    var standardRate = rate(i.standardRate, 0.209);
    var keyExpense = Math.max(0, num(i.keyExpense));
    var bookExpense = Math.max(0, num(i.bookExpense));

    var simpleIncome = Math.max(0, revenue - simpleExpense(revenue, baseRate, excessRate));
    var expense, income, expenseNote = '';

    if (method === 'simple') {
      expense = simpleExpense(revenue, baseRate, excessRate);
      income = Math.max(0, revenue - expense);
      expenseNote = '단순경비율 ' + (baseRate * 100).toFixed(1) + '% (4천만원 초과분 ' + (excessRate * 100).toFixed(1) + '%)';
    } else if (method === 'standard') {
      var raw = Math.max(0, revenue - keyExpense - won(revenue * standardRate));
      var cap = won(simpleIncome * 2.8);             // 간편장부대상자 배율 한도 (2027.12.31까지)
      income = Math.min(raw, cap);
      expense = Math.max(0, revenue - income);
      expenseNote = '기준경비율 ' + (standardRate * 100).toFixed(1) + '% + 주요경비, 단순경비율 소득의 2.8배 한도';
    } else {
      expense = Math.min(bookExpense, revenue);
      income = Math.max(0, revenue - expense);
      expenseNote = '장부 기장 — 실제 필요경비 입력값';
    }

    var nationalPension = Math.max(0, num(i.nationalPension));
    var yellowPaid = Math.max(0, num(i.yellowUmbrella));
    var yellowLimit = yellowUmbrellaLimit(income);
    var yellow = Math.min(yellowPaid, yellowLimit);
    var pensionPaid = Math.max(0, num(i.pensionSaving));
    var pensionBase = Math.min(pensionPaid, PENSION_LIMIT);
    var pensionRate = income <= 45000000 ? 0.15 : 0.12;
    var pensionCredit = won(pensionBase * pensionRate);

    var personal = BASIC_DEDUCTION * (1 + dependents);
    var incomeDeduction = personal + nationalPension + yellow;
    var taxBase = Math.max(0, income - incomeDeduction);
    var bracket = taxBracket(taxBase);
    var grossTax = bracket.tax;

    /* 표준세액공제 7만원(소득세법 §59의4)은 연금계좌 세액공제(§59의3)와 별개 항목이라 함께 적용된다.
       표준세액공제를 포기해야 하는 것은 특별세액공제(보험료·의료비·교육비·기부금·월세, §59의4②)를 받을 때뿐이다. */
    var credits = {
      pension: pensionCredit,
      standard: STANDARD_CREDIT
    };
    var creditTotal = Math.min(grossTax, credits.pension + credits.standard);
    var finalTax = Math.max(0, grossTax - creditTotal);
    var localTax = won(finalTax * LOCAL_RATE);
    var totalTax = finalTax + localTax;

    var withheldIncome = won(revenue * 0.03);
    var withheldLocal = won(revenue * 0.003);
    var withheld = withheldIncome + withheldLocal;

    var diff = withheld - totalTax;            // + 환급 / − 추가납부
    var refund = diff > 0;

    return {
      revenue: won(revenue), method: method, expense: won(expense), expenseNote: expenseNote,
      income: won(income), simpleIncome: won(simpleIncome),
      rates: { simple: baseRate, excess: excessRate, standard: standardRate },
      deductions: {
        personal: won(personal), nationalPension: won(nationalPension),
        yellowUmbrella: won(yellow), yellowLimit: won(yellowLimit), yellowPaid: won(yellowPaid),
        total: won(incomeDeduction)
      },
      taxBase: won(taxBase), grossTax: won(grossTax), marginalRate: bracket.rate,
      credits: credits, creditTotal: won(creditTotal),
      finalTax: won(finalTax), localTax: won(localTax), totalTax: won(totalTax),
      withheld: { income: withheldIncome, local: withheldLocal, total: withheld },
      diff: won(diff), refund: refund, refundAmount: won(Math.abs(diff)),
      effectiveRate: revenue > 0 ? totalTax / revenue : 0,
      withheldRate: revenue > 0 ? withheld / revenue : 0
    };
  }

  var API = {
    INDUSTRIES: INDUSTRIES, BASIC_DEDUCTION: BASIC_DEDUCTION, STANDARD_CREDIT: STANDARD_CREDIT,
    PENSION_LIMIT: PENSION_LIMIT, SIMPLE_SPLIT: SIMPLE_SPLIT,
    num: num, won: won, taxBracket: taxBracket,
    simpleExpense: simpleExpense, yellowUmbrellaLimit: yellowUmbrellaLimit, calc: calc
  };
  root.FreelancerKR = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
})(typeof window !== 'undefined' ? window : globalThis);
