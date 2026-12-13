/* 세금체크 KR · 연말정산 화면 */
(function () {
  'use strict';
  var E = window.TaxKR;
  var $ = function (id) { return document.getElementById(id); };
  var money = ['gross', 'paidTax', 'credit', 'debit', 'market', 'transit', 'culture', 'rent', 'pension', 'nationalPension'];

  function readAll() {
    return {
      gross: UI.readMoney('gross'),
      paidTax: UI.readMoney('paidTax'),
      dependents: Number($('dependents').value) || 0,
      children: Number($('children').value) || 0,
      credit: UI.readMoney('credit'),
      debit: UI.readMoney('debit'),
      market: UI.readMoney('market'),
      transit: UI.readMoney('transit'),
      culture: UI.readMoney('culture'),
      rent: UI.readMoney('rent'),
      rentEligible: $('rentEligible').checked,
      pension: UI.readMoney('pension'),
      nationalPension: UI.readMoney('nationalPension')
    };
  }

  function estimatePaid() {
    var i = readAll();
    var est = E.yearend({
      gross: i.gross, paidTax: 0, dependents: i.dependents, children: i.children,
      credit: 0, debit: 0, market: 0, transit: 0, culture: 0,
      rent: 0, rentEligible: false, pension: 0, nationalPension: i.nationalPension
    });
    return est.finalTax;
  }

  function pct(n, digits) { return (Number(n) * 100).toFixed(digits === undefined ? 0 : digits) + '%'; }
  function neg(v) { var n = Math.round(Number(v) || 0); return n > 0 ? '-' + UI.fmt(n) + '원' : '0원'; }

  function render() {
    var input = readAll();
    var r = E.yearend(input);
    var card = r.card;

    /* ---- 문턱 미달 이유 ---- */
    var reasonEl = $('resultReason');
    if (reasonEl) {
      if (card.reason === 'threshold') {
        var short50 = Math.max(0, card.threshold - card.used);
        reasonEl.textContent = '총급여 25% 기준 미달로 카드 소득공제가 적용되지 않았어요'
          + (short50 > 0 ? ' · ' + UI.fmt(short50) + '원 더 쓰면 시작됩니다' : '');
        reasonEl.hidden = false;
      } else {
        reasonEl.hidden = true;
        reasonEl.textContent = '';
      }
    }

    /* ---- 결과 카드 ---- */
    var cardEl = $('resultCard');
    var showDecisionOnly = input.paidTax <= 0;
    cardEl.classList.remove('is-plus', 'is-zero');

    if (showDecisionOnly) {
      cardEl.classList.add('is-zero');
      UI.setText('resultLabel', '예상 결정세액 (소득세 + 지방세)');
      $('resultAmount').innerHTML = UI.fmt(r.finalTax + r.localTax) + '<span class="won-sign">원</span>';
      UI.setText('resultSub', '1년 동안 낼 소득세 합계 · 총급여의 ' + pct(r.burdenRate, 1));
      UI.setText('resultNote', '기납부세액(원천징수영수증)을 넣으면 환급액 또는 추가납부액으로 바뀝니다.' + autoNote());
      UI.setMobileSummary('예상 결정세액', UI.fmt(r.finalTax + r.localTax) + '원', '');
    } else {
      if (r.totalDiff === 0) {
        cardEl.classList.add('is-zero');
        UI.setText('resultLabel', '환급·추가납부 없음');
        $('resultAmount').innerHTML = '0<span class="won-sign">원</span>';
        UI.setText('resultSub', '기납부세액과 결정세액이 같습니다');
        UI.setText('resultNote', '기납부 ' + UI.fmt(r.paidTax) + '원과 결정세액(' + UI.fmt(r.finalTax) + '원)이 같아 추가로 낼 세금도 돌려받을 세금도 없습니다(0원).' + autoNote());
        UI.setMobileSummary('환급·추가납부 없음', '0원', '');
      } else if (r.totalDiff > 0) {
        UI.setText('resultLabel', '예상 환급액');
        $('resultAmount').innerHTML = UI.fmt(r.totalDiff) + '<span class="won-sign">원</span>';
        UI.setText('resultSub', '소득세 ' + UI.fmt(r.incomeDiff) + '원 + 지방소득세 ' + UI.fmt(r.localDiff) + '원');
        UI.setText('resultNote', '기납부 ' + UI.fmt(r.paidTax) + '원보다 결정세액(' + UI.fmt(r.finalTax) + '원)이 적어 돌려받는 금액입니다.' + autoNote());
        UI.setMobileSummary('예상 환급액', UI.fmt(r.totalDiff) + '원', 'plus');
      } else {
        cardEl.classList.add('is-plus');
        UI.setText('resultLabel', '예상 추가납부액');
        $('resultAmount').innerHTML = UI.fmt(-r.totalDiff) + '<span class="won-sign">원</span>';
        UI.setText('resultSub', '소득세 ' + UI.fmt(-r.incomeDiff) + '원 + 지방소득세 ' + UI.fmt(-r.localDiff) + '원');
        UI.setText('resultNote', '기납부 ' + UI.fmt(r.paidTax) + '원보다 결정세액(' + UI.fmt(r.finalTax) + '원)이 많아 더 내는 금액입니다. 회사에 공제 신고서를 늦게 낸 경우 등에 생깁니다.' + autoNote());
        UI.setMobileSummary('예상 추가납부', UI.fmt(-r.totalDiff) + '원', 'minus');
      }
    }

    /* ---- 내역 ---- */
    UI.setText('bGross', UI.fmt(r.gross) + '원');
    UI.setText('bWorkDed', neg(r.workDeduction));
    UI.setText('bEarned', UI.fmt(r.earnedIncome) + '원');
    UI.setText('bPersonal', neg(r.deductions.personal));
    UI.setText('bCard', neg(r.deductions.card));
    UI.setText('bNational', neg(r.deductions.nationalPension));
    UI.setText('bTaxBase', UI.fmt(r.taxBase) + '원');
    UI.setText('bGrossTax', UI.fmt(r.grossTax) + '원');
    UI.setText('bEmpCredit', neg(r.credits.employment));
    UI.setText('bChildCredit', neg(r.credits.child));
    UI.setText('bPensionCredit', neg(r.credits.pension));
    UI.setText('bRentCredit', neg(r.credits.rent));
    UI.setText('bStandardCredit', neg(r.credits.standard));
    UI.setText('bCreditTotal', neg(r.credits.total));
    UI.setText('bFinalTax', UI.fmt(r.finalTax) + '원');
    UI.setText('bLocalTax', UI.fmt(r.localTax) + '원');
    UI.setText('bPaid', input.paidTax ? UI.fmt(input.paidTax) + '원' : '미입력');

    /* ---- 바 ---- */
    var cardUse = card.limit ? Math.min(card.beforeLimit / card.limit, 1.5) : 0;
    $('barCardFill').style.width = Math.min(100, (cardUse / 1.5) * 100) + '%';
    $('barCardFill').style.background = card.capped
      ? 'linear-gradient(90deg,#f0a13a,#ffc76b)'
      : 'linear-gradient(90deg,var(--brand),#6f92ff)';
    UI.setText('barCardText', card.beforeLimit ? pct(card.beforeLimit / Math.max(1, card.limit), 0) + (card.capped ? ' · 한도 초과' : '') : '0%');

    $('barPensionFill').style.width = Math.min(100, (r.pension.paid / E.PENSION_LIMIT) * 100) + '%';
    UI.setText('barPensionText', pct(r.pension.paid / E.PENSION_LIMIT, 0) + ' (' + UI.manUnit(r.pension.paid) + ' / 900만원)');

    var burden = r.burdenRate;
    $('barEffFill').style.width = Math.min(100, (burden / 0.2) * 100) + '%';
    UI.setText('barEffText', pct(burden, 1));

    /* ---- 팁 ---- */
    var tips = [];
    if (r.finalTax <= 0) {
      tips.push('결정세액이 0원이라 세액공제를 더 받아도 돌려받을 세금이 없습니다. 카드·국민연금 같은 <b>소득공제</b>로 과세표준을 낮추는 쪽이 효과적입니다.');
    } else {
      var room = E.PENSION_LIMIT - r.pension.paid;
      if (room > 0) {
        var save = Math.min(room * r.pension.rate * 1.1, r.finalTax * 1.1);
        tips.push('연금계좌 한도가 <b>' + UI.manUnit(room) + '</b> 남았습니다. 12월 말까지 채우면 세금이 약 <b>' + UI.fmt(save) + '원</b> 줄어요.');
      }
      if (r.credits.rent === 0 && r.gross <= 80000000) {
        tips.push('월세를 내고 있다면 연 1,000만원까지 <b>' + (r.gross <= 55000000 ? '17%' : '15%') + '</b> 세액공제 대상입니다. 무주택 세대주 요건만 확인하세요.');
      }
    }
    if (card.reason === 'threshold') {
      var need = Math.max(0, card.threshold - card.used);
      tips.push('카드 사용액이 총급여 25%(<b>' + UI.fmt(card.threshold) + '원</b>)에 <b>' + UI.fmt(need) + '원</b> 부족해 소득공제가 0원입니다. 남은 기간 체크카드·현금영수증으로 채우면 그때부터 30%가 쌓입니다.');
    } else if (card.capped) {
      tips.push('카드 공제가 한도에 걸렸습니다. 전통시장·대중교통·문화체육 사용분은 기본한도와 별도 추가한도로 더 인정됩니다(이번 계산의 추가한도 ' + UI.manUnit(card.extraLimit) + ' 중 ' + UI.manUnit(card.extra) + ' 사용).');
    }
    if (r.pension.paid > 0 && r.pension.paid > E.PENSION_LIMIT) {
      tips.push('연금계좌 납입액 중 <b>' + UI.fmt(r.pension.paid - E.PENSION_LIMIT) + '원</b>은 세액공제 한도를 넘어 공제되지 않습니다.');
    }
    if (input.culture > 0 && !card.cultureEligible) {
      tips.push('총급여 7,000만원을 넘으면 문화체육 사용분은 30% 공제 대상에서 빠지고 결제수단별 공제율이 적용됩니다.');
    }
    $('tipBox').innerHTML = tips.slice(0, 3).map(function (t) { return '• ' + t; }).join('<br>');

    /* ---- 체크리스트 동적 문구 ---- */
    if (card.reason === 'threshold') {
      UI.setText('ck1', '지금 ' + UI.fmt(Math.max(0, card.threshold - card.used)) + '원 부족 · 공제 0원');
    } else if (card.capped) {
      var extraLeft = Math.max(0, card.extraLimit - card.extra);
      UI.setText('ck1', card.extra > 0
        ? '한도 초과 · 추가한도 ' + UI.manUnit(card.extra) + ' 반영 (여유 ' + UI.manUnit(extraLeft) + ')'
        : '한도 초과 · 추가한도 0원 (전통시장·대중교통을 쓰면 최대 ' + UI.manUnit(card.extraLimit) + ')');
    } else if (card.beforeLimit > 0) {
      UI.setText('ck1', '카드 공제 ' + UI.fmt(card.deduction) + '원 인정 · 한도 여유 ' + UI.manUnit(Math.max(0, card.limit - card.beforeLimit)));
    } else {
      UI.setText('ck1', '');
    }

    var pRoom = Math.max(0, E.PENSION_LIMIT - r.pension.paid);
    if (pRoom > 0) {
      UI.setText('ck2', '한도 ' + UI.manUnit(pRoom) + ' 남음 · 채우면 최대 ' + UI.fmt(Math.min(pRoom * r.pension.rate * 1.1, Math.max(0, r.finalTax - r.credits.pension) * 1.1)) + '원 절세');
    } else {
      UI.setText('ck2', '한도 900만원 모두 채움 · 공제 ' + UI.fmt(r.credits.pension) + '원');
    }

    if (r.credits.rent > 0) UI.setText('ck3', '이번 계산에 ' + UI.fmt(r.credits.rent) + '원 반영됨');
    else if (r.gross > 80000000) UI.setText('ck3', '총급여 8,000만원 초과 · 대상 아님');
    else if (input.rent > 0) UI.setText('ck3', '무주택 요건을 체크하면 ' + UI.fmt(Math.min(input.rent, 10000000) * (r.gross <= 55000000 ? 0.17 : 0.15)) + '원 공제');
    else UI.setText('ck3', '월세를 넣으면 최대 ' + (r.gross <= 55000000 ? '170만원(17%)' : '150만원(15%)') + ' 공제');

    UI.announce(showDecisionOnly ? '예상 결정세액 ' + UI.fmt(r.finalTax + r.localTax) + '원'
      : (r.totalDiff === 0 ? '추가 납부·환급 없음 0원'
        : (r.totalDiff > 0 ? '예상 환급액 ' : '예상 추가납부액 ') + UI.fmt(Math.abs(r.totalDiff)) + '원'));
  }

  var timer = null;
  var paidAuto = false;
  function scheduleRender() {
    clearTimeout(timer);
    timer = setTimeout(render, 120);
  }
  function autoNote() {
    return paidAuto ? ' 기납부세액은 자동 추정값이에요. 원천징수영수증의 금액을 넣으면 더 정확합니다.' : '';
  }
  function fillPaidFromEstimate() {
    var est = estimatePaid();
    if (est > 0) {
      UI.setMoney('paidTax', est);
      paidAuto = true;
    }
    return est;
  }

  /* 예시 값 채우기 — 첫 화면부터 유효한 환급액이 보이도록 */
  function applyPreset(kind) {
    if (kind === 'reset') {
      money.forEach(function (id) { UI.setMoney(id, 0); });
      $('dependents').value = '0';
      $('children').value = '0';
      $('rentEligible').checked = true;
      paidAuto = false;
      UI.setMoney('gross', 48000000);
      render();
      return;
    }
    if (kind === 'high') {
      UI.setMoney('gross', 72000000);
      UI.setMoney('credit', 18000000);
      UI.setMoney('debit', 8000000);
      UI.setMoney('market', 1200000);
      UI.setMoney('transit', 900000);
      UI.setMoney('culture', 400000);
      UI.setMoney('rent', 9600000);
      UI.setMoney('pension', 6000000);
      UI.setMoney('nationalPension', 0);
      $('dependents').value = '2';
      $('children').value = '1';
    } else {
      UI.setMoney('gross', 48000000);
      UI.setMoney('credit', 12000000);
      UI.setMoney('debit', 6000000);
      UI.setMoney('market', 0);
      UI.setMoney('transit', 600000);
      UI.setMoney('culture', 300000);
      UI.setMoney('rent', 6000000);
      UI.setMoney('pension', 3000000);
      UI.setMoney('nationalPension', 0);
      $('dependents').value = '1';
      $('children').value = '0';
    }
    $('rentEligible').checked = true;
    $('paidTax').value = '';
    paidAuto = false;
    fillPaidFromEstimate();
    render();
  }

  UI.onReady(function () {
    UI.initMoneyInputs(document);
    ['gross', 'paidTax', 'credit', 'debit', 'market', 'transit', 'culture', 'rent', 'pension', 'nationalPension']
      .forEach(function (id) {
        var el = $(id);
        if (el) el.addEventListener('input', scheduleRender);
      });
    ['dependents', 'children'].forEach(function (id) {
      $(id).addEventListener('change', render);
    });
    $('rentEligible').addEventListener('change', render);
    $('paidTax').addEventListener('input', function () {
      if (UI.readMoney('paidTax') > 0) paidAuto = false;
    });

    $('btnEstimate').addEventListener('click', function () {
      fillPaidFromEstimate();
      render();
    });

    document.querySelectorAll('[data-example]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        applyPreset(btn.getAttribute('data-example'));
      });
    });

    applyPreset('mid');
  });
})();
