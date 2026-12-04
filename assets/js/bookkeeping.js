/* ============================================================
   세금체크 KR · 프리랜서 경비율 vs 간편장부 비교 엔진
   2026년 귀속(2027년 5월 신고) · 100% 브라우저 로컬 계산
   - 소득세법 §50·§51의3·§55·§56의2·§59의4⑨·§81의5
   - 소득세법 시행령 §143③④·§208⑤, 시행규칙 §67
   - 국세청고시 제2026-14호(2025년 귀속 경비율, 2026년 귀속은 2027년 3월 고시 예정)
   ============================================================ */
(function (root) {
  'use strict';

  var BASIC = 1500000;
  var STANDARD_CREDIT = 70000;
  var PENSION_LIMIT = 9000000;
  var SIMPLE_SPLIT = 40000000;
  var LOCAL_RATE = 0.10;
  var BOOK_CREDIT_RATE = 0.20;
  var BOOK_CREDIT_CAP = 1000000;
  var UNBOOKED_RATE = 0.20;
  var UNREPORTED_RATE = 0.20;
  var REVENUE_PENALTY_RATE = 0.0007;
  var SMALL_LIMIT = 48000000;

  var BRACKETS = [
    { limit: 14000000, rate: 0.06, prog: 0 },
    { limit: 50000000, rate: 0.15, prog: 1260000 },
    { limit: 88000000, rate: 0.24, prog: 5760000 },
    { limit: 150000000, rate: 0.35, prog: 15440000 },
    { limit: 300000000, rate: 0.38, prog: 19940000 },
    { limit: 500000000, rate: 0.40, prog: 25940000 },
    { limit: 1000000000, rate: 0.42, prog: 35940000 },
    { limit: Infinity, rate: 0.45, prog: 65940000 }
  ];

  var GROUPS = {
    personal: { label: '인적용역(940)', simplePrior: 36000000, book: 75000000 },
    pro: { label: '다군 · 전문·과학·교육·서비스', simplePrior: 24000000, book: 75000000 },
    na: { label: '나군 · 제조·정보통신·운수', simplePrior: 36000000, book: 150000000 },
    ga: { label: '가군 · 도소매·부동산매매', simplePrior: 60000000, book: 300000000 }
  };

  /* 2025년 귀속 국세청고시 제2026-14호 값 */
  var PRESETS = [
    { key: 'dev', code: '940926', name: '소프트웨어 프리랜서', group: 'personal', simple: 0.644, excess: 0.502, standard: 0.209 },
    { key: 'programmer', code: '940909', name: '컴퓨터 프로그래머', group: 'personal', simple: 0.641, excess: 0.497, standard: 0.174 },
    { key: 'creator', code: '940306', name: '1인 미디어 콘텐츠 창작자', group: 'personal', simple: 0.641, excess: 0.497, standard: 0.121 },
    { key: 'design', code: '749910', name: '시각 디자인', group: 'pro', simple: 0.788, excess: 0, standard: 0.191 },
    { key: 'translator', code: '749902', name: '번역·통역', group: 'pro', simple: 0.775, excess: 0, standard: 0.263 },
    { key: 'instructor', code: '940903', name: '학원 강사·과외교습자', group: 'personal', simple: 0.617, excess: 0.464, standard: 0.154 },
    { key: 'afterschool', code: '940925', name: '방과후 강사', group: 'personal', simple: 0.693, excess: 0.570, standard: 0.193 },
    { key: 'rider', code: '940918', name: '퀵서비스 배달원', group: 'personal', simple: 0.794, excess: 0.712, standard: 0.198 },
    { key: 'writer', code: '940100', name: '작가', group: 'personal', simple: 0.587, excess: 0.422, standard: 0.072 },
    { key: 'advisor', code: '940600', name: '자문·감독·지도료', group: 'personal', simple: 0.584, excess: 0.418, standard: 0.076 }
  ];
  var PRESET_BY_KEY = {};
  PRESETS.forEach(function (p) { PRESET_BY_KEY[p.key] = p; });

  function num(v) {
    if (v === null || v === undefined || v === '') return 0;
    if (typeof v === 'number') return isFinite(v) ? v : 0;
    var n = Number(String(v).replace(/[^0-9.\-]/g, ''));
    return isFinite(n) ? n : 0;
  }
  function rnd(v) {
    var n = Number(v);
    if (!isFinite(n) || n <= 0) return 0;
    return Math.floor(n + 0.5);
  }
  function rateOf(v) {
    var n = num(v);
    if (!isFinite(n) || n < 0) return 0;
    return n > 1 ? n / 100 : n;
  }

  function bracket(base) {
    var b = Math.max(0, base);
    for (var i = 0; i < BRACKETS.length; i++) {
      if (b <= BRACKETS[i].limit) {
        return {
          gross: rnd(Math.max(0, b * BRACKETS[i].rate - BRACKETS[i].prog)),
          rate: BRACKETS[i].rate,
          prog: BRACKETS[i].prog
        };
      }
    }
    return { gross: 0, rate: 0.45, prog: 0 };
  }

  function yellowLimit(businessIncome) {
    var inc = Math.max(0, businessIncome);
    if (inc <= 40000000) return 6000000;
    if (inc <= 60000000) return 5000000;
    if (inc <= 100000000) return 4000000;
    return 2000000;
  }

  function simpleExpense(rev, rate, excess, personal) {
    if (personal) {
      var first = Math.min(rev, SIMPLE_SPLIT);
      var over = Math.max(0, rev - SIMPLE_SPLIT);
      return rnd(first * rate + over * (excess || rate));
    }
    return rnd(rev * rate);
  }

  function taxOf(income, dep, national, yellowPaid, pensionPaid, bookCredit) {
    var yl = yellowLimit(income);
    var yellow = Math.min(yellowPaid, yl);
    var personalDed = BASIC * (1 + dep);
    var ded = personalDed + national + yellow;
    var base = Math.max(0, income - ded);
    var br = bracket(base);
    var gross = br.gross;
    var pen = rnd(Math.min(pensionPaid, PENSION_LIMIT) * (income <= 45000000 ? 0.15 : 0.12));
    /* 근로소득 없는 종합소득자(성실사업자 제외)는 조특법 §122의3 의료비·교육비 세액공제를
       신청하지 않았으면 연금계좌 세액공제와 무관하게 7만원을 공제한다(소령 §59의4⑨). */
    var std = STANDARD_CREDIT;
    var bk = bookCredit ? Math.min(rnd(gross * BOOK_CREDIT_RATE), BOOK_CREDIT_CAP) : 0;
    var credit = Math.min(gross, pen + std + bk);
    var final = gross - credit;
    return {
      income: income,
      deductions: {
        personal: personalDed, nationalPension: national, yellow: yellow,
        yellowLimit: yl, yellowPaid: yellowPaid, total: ded
      },
      taxBase: rnd(base), gross: gross, marginal: br.rate,
      credits: { pension: pen, standard: std, bookkeeping: bk, total: credit },
      final: final, local: rnd(final * LOCAL_RATE)
    };
  }

  function calc(input) {
    var i = input || {};
    var rev = Math.max(0, num(i.revenue));
    var prior = Math.max(0, num(i.priorRevenue));
    var group = GROUPS[i.group] ? i.group : 'personal';
    var g = GROUPS[group];
    var personal = group === 'personal';
    var selfEmp = !!i.selfEmployed && !personal;
    var sRate = rateOf(i.simpleRate) + (selfEmp ? -0.003 : 0);
    var eRate = rateOf(i.excessRate);
    var stRate = rateOf(i.standardRate) + (selfEmp ? 0.004 : 0);
    var keyExp = Math.max(0, num(i.keyExpense));
    var bookExp = Math.max(0, num(i.bookExpense));
    var dep = Math.floor(Math.max(0, Math.min(20, num(i.dependents))));
    var national = Math.max(0, num(i.nationalPension));
    var yellow = Math.max(0, num(i.yellowUmbrella));
    var pension = Math.max(0, num(i.pensionSaving));

    if (sRate < 0) sRate = 0;
    if (sRate > 0.99) sRate = 0.99;
    if (stRate < 0) stRate = 0;
    if (stRate > 0.99) stRate = 0.99;

    var simpleEligible = prior < g.simplePrior && rev < g.book;
    var obligation = prior >= g.book;
    var smallExempt = prior < SMALL_LIMIT;
    var withheld = rnd(rev * 0.03) + rnd(rev * 0.003);

    var sExp = simpleExpense(rev, sRate, eRate, personal);
    var sIncome = Math.max(0, rev - sExp);

    var stdRaw = Math.max(0, rev - keyExp - rnd(rev * stRate * (obligation ? 0.5 : 1)));
    var cap = rnd(sIncome * (obligation ? 3.4 : 2.8));
    var stdIncome = Math.min(stdRaw, cap);
    var stdExp = Math.max(0, rev - stdIncome);

    var bkExpUsed = Math.min(bookExp, rev);
    var bkIncome = Math.max(0, rev - bkExpUsed);

    var simple = taxOf(sIncome, dep, national, yellow, pension, false);
    var standard = taxOf(stdIncome, dep, national, yellow, pension, false);
    var book = taxOf(bkIncome, dep, national, yellow, pension, !obligation);
    simple.expense = sExp;
    standard.expense = stdExp;
    book.expense = bkExpUsed;

    function penaltyFor(res, estimate) {
      if (!estimate) return { amount: 0, why: 'none' };
      if (obligation) {
        var cands = [
          { amount: rnd(res.gross * UNBOOKED_RATE), why: '무기장 20%' },
          { amount: rnd(res.final * UNREPORTED_RATE), why: '무신고 20%' },
          { amount: rnd(rev * REVENUE_PENALTY_RATE), why: '수입 0.07%' }
        ];
        var top = cands[0];
        cands.forEach(function (c) { if (c.amount > top.amount) top = c; });
        return { amount: top.amount, why: top.why };
      }
      if (!smallExempt) return { amount: rnd(res.gross * UNBOOKED_RATE), why: '무기장 20%' };
      return { amount: 0, why: '소규모 제외' };
    }

    var ps = penaltyFor(simple, true);
    var pt = penaltyFor(standard, true);
    simple.penalty = ps.amount; simple.penaltyWhy = ps.why;
    standard.penalty = pt.amount; standard.penaltyWhy = pt.why;
    book.penalty = 0; book.penaltyWhy = 'none';

    [simple, standard, book].forEach(function (res) {
      res.total = res.final + res.local + res.penalty;
      res.withheld = withheld;
      res.settlement = withheld - res.total;
    });
    simple.available = simpleEligible;
    standard.available = true;
    book.available = true;

    var best = simpleEligible ? simple : standard;
    return {
      revenue: rev, priorRevenue: prior, group: group,
      flags: {
        simpleEligible: simpleEligible, obligation: obligation, smallExempt: smallExempt,
        selfEmployedApplied: selfEmp, simplePriorLimit: g.simplePrior, bookLimit: g.book,
        personal: personal
      },
      rates: { simple: sRate, excess: eRate, standard: stRate },
      simple: simple, standard: standard, book: book,
      bestPath: simpleEligible ? 'simple' : 'standard',
      best: best,
      advantage: best.total - book.total,
      withheld: withheld
    };
  }

  function breakEven(input) {
    var base = calc(input);
    var bestTotal = base.best.total;
    var rev = base.revenue;
    function bookTotal(exp) {
      var i = {};
      for (var k in input) if (Object.prototype.hasOwnProperty.call(input, k)) i[k] = input[k];
      i.bookExpense = exp;
      return calc(i).book.total;
    }
    if (bookTotal(0) <= bestTotal) return { found: true, expense: 0, ratio: 0, zero: true };
    if (bookTotal(rev) > bestTotal) return { found: false };
    var lo = 0, hi = rev;
    while (lo < hi) {
      var mid = Math.floor((lo + hi) / 2);
      if (bookTotal(mid) <= bestTotal) hi = mid; else lo = mid + 1;
    }
    return { found: true, expense: lo, ratio: rev ? lo / rev : 0, zero: false };
  }

  root.BookkeepingKR = {
    BASIC: BASIC, STANDARD_CREDIT: STANDARD_CREDIT, PENSION_LIMIT: PENSION_LIMIT,
    SIMPLE_SPLIT: SIMPLE_SPLIT, SMALL_LIMIT: SMALL_LIMIT,
    GROUPS: GROUPS, PRESETS: PRESETS, PRESET_BY_KEY: PRESET_BY_KEY,
    num: num, rnd: rnd, bracket: bracket, yellowLimit: yellowLimit,
    simpleExpense: simpleExpense, calc: calc, breakEven: breakEven
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.BookkeepingKR;
})(typeof window !== 'undefined' ? window : globalThis);
