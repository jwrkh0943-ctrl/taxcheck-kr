/* 세금체크 KR · N잡·사업자 화면 */
(function () {
  'use strict';
  var E = window.TaxKR;
  var $ = function (id) { return document.getElementById(id); };
  function neg(v) { var n = Math.round(Number(v) || 0); return n > 0 ? '-' + UI.fmt(n) + '원' : '0원'; }

  function readSide() {
    return {
      gross: UI.readMoney('sGross'),
      paidTax: UI.readMoney('sPaid'),
      sideRevenue: UI.readMoney('sRevenue'),
      sideExpense: UI.readMoney('sExpense'),
      dependents: Number($('sDependents').value) || 0,
      children: Number($('sChildren').value) || 0,
      pension: UI.readMoney('sPension'),
      nationalPension: UI.readMoney('sNational'),
      otherDeductions: UI.readMoney('sOther')
    };
  }

  function estimatedPaid(i) {    var base = E.yearend({
      gross: i.gross, paidTax: 0, dependents: i.dependents, children: 0,
      rent: 0, rentEligible: false, pension: 0, nationalPension: i.nationalPension
    });
    return base.finalTax;
  }

  function renderSide() {
    var i = readSide();
    var autoPaid = i.paidTax <= 0;
    if (autoPaid) i.paidTax = estimatedPaid(i);
    var r = E.comprehensive(i);

    var label = r.additional ? '5월 예상 추가납부' : '5월 예상 환급';
    var amount = Math.abs(r.due);
    var card = $('sideCard');
    card.classList.remove('is-plus', 'is-zero');
    if (amount === 0) card.classList.add('is-zero');
    else if (r.additional) card.classList.add('is-plus');

    UI.setText('sideLabel', label);
    $('sideAmount').innerHTML = UI.fmt(amount) + '<span class="won-sign">원</span>';
    UI.setText('sideSub', '결정세액 ' + UI.fmt(r.finalTax + r.localTax) + '원 · 기납부 ' + UI.fmt(r.paid.total) + '원');
    UI.setText('sideNote', autoPaid
      ? '기납부세액을 넣지 않아 회사 원천징수액을 자동 추정했습니다. 원천징수영수증의 기납부세액을 넣으면 더 정확합니다.'
      : '근로 원천징수 ' + UI.fmt(r.paid.employmentTax) + '원 + 부업 3.3% ' + UI.fmt(r.paid.sideIncomeTax + r.paid.sideLocalTax) + '원을 이미 낸 것으로 계산했습니다.');

    UI.setText('sbEarned', UI.fmt(r.earnedIncome) + '원');
    UI.setText('sbSide', UI.fmt(r.sideIncome) + '원');
    UI.setText('sbTotal', UI.fmt(r.totalIncome) + '원');
    UI.setText('sbDed', '-' + UI.fmt(r.incomeDeduction) + '원');    UI.setText('sbBase', UI.fmt(r.taxBase) + '원');
    UI.setText('sbTax', UI.fmt(r.grossTax) + '원');
    UI.setText('sbEmp', neg(r.credits.employment));
    UI.setText('sbChild', neg(r.credits.child));
    UI.setText('sbPension', neg(r.credits.pension));
    UI.setText('sbStandard', neg(r.credits.standard));
    UI.setText('sbFinal', UI.fmt(r.finalTax) + '원');
    UI.setText('sbLocal', UI.fmt(r.localTax) + '원');
    UI.setText('sbPaid', UI.fmt(r.paid.total) + '원');

    var tips = [];
    if (r.additional) {
      tips.push('부업 수입이 <b>' + UI.fmt(r.sideRevenue) + '원</b>일 때 5월에 약 <b>' + UI.fmt(amount) + '원</b>을 더 준비해야 합니다. 매달 3.3%만 떼이고 실제 세율은 그보다 높기 때문입니다.');
    } else {
      tips.push('원천징수된 3.3%가 실제 세금보다 많아 <b>' + UI.fmt(amount) + '원</b>을 돌려받는 계산입니다.');
    }
    if (r.taxBase > 0) {
      var next = r.taxBase < 50000000 ? '5,000만원' : r.taxBase < 88000000 ? '8,800만원' : '1억 5,000만원';
      tips.push('지금 적용 한계세율은 <b>' + (r.marginalRate * 100) + '%</b>(지방세 포함 ' + (r.marginalRate * 110).toFixed(1) + '%)입니다. 과세표준이 ' + next + '을 넘으면 다음 구간 세율이 적용됩니다.');
    }
    var room = E.PENSION_LIMIT - Math.min(i.pension, E.PENSION_LIMIT);
    if (room > 0 && r.finalTax > 0) {
      var rate = r.totalIncome <= 45000000 ? 0.15 : 0.12;
      tips.push('연금계좌 한도가 <b>' + UI.manUnit(room) + '</b> 남았습니다. 채우면 5월 세금이 약 <b>' + UI.fmt(Math.min(room * rate * 1.1, r.finalTax * 1.1)) + '원</b> 줄어듭니다.');
    }
    $('sideTip').innerHTML = tips.slice(0, 3).map(function (t) { return '• ' + t; }).join('<br>');

    if ($('sk1')) {
      UI.setText('sk1', '한계세율 ' + (r.marginalRate * 100) + '% · 지방세 포함 ' + (r.marginalRate * 110).toFixed(1) + '%');
    }
    UI.setMobileSummary(label, UI.fmt(amount) + '원', r.additional ? 'minus' : 'plus');
    UI.announce(label + ' ' + UI.fmt(amount) + '원');
  }

  function renderVat() {
    var revenue = UI.readMoney('vRevenue');
    var purchases = UI.readMoney('vPurchases');
    var industryRate = Number($('vIndustry').value) || 0.30;
    var r = E.vatCompare({ revenue: revenue, purchases: purchases, industryRate: industryRate });
    var card = $('vatCard');
    card.classList.remove('is-plus', 'is-zero');

    if (!revenue) {
      UI.setText('vatLabel', '유리한 과세유형');
      UI.setText('vatAmount', '-');
      UI.setText('vatSub', '연 부가세 부담 비교');
      UI.setText('vatNote', '매출과 매입을 넣으면 비교합니다.');
      return;
    }

    var simple = r.simple.tax;
    var general = r.general.tax;
    var cheaper = r.cheaper;
    UI.setText('vatLabel', cheaper === 'simple' ? '간이과세가 유리' : cheaper === 'general' ? '일반과세가 유리' : '차이 없음');
    $('vatAmount').innerHTML = (cheaper === 'same' ? '0' : UI.fmt(r.difference)) + '<span class="won-sign">원</span>';
    UI.setText('vatSub', '연 부가세 차이 · 매출 ' + UI.manUnit(r.revenue));

    var note = '';
    if (!r.simpleEligible) note = '연 매출이 1억 400만원을 넘어 간이과세 대상이 아닙니다(일반과세). ';
    else if (r.simple.exempt) note = '연 매출 4,800만원 미만이라 간이과세자는 납부의무가 면제됩니다(신고는 필요). ';
    note += '평가액은 카드 발행세액공제·의제매입세액공제를 반영하지 않은 단순 비교입니다.';
    UI.setText('vatNote', note);

    UI.setText('vbSimple', r.simple.exempt ? '0원 (면제)' : UI.fmt(simple) + '원');
    UI.setText('vbGeneral', general < 0 ? UI.fmt(-general) + '원 (환급)' : UI.fmt(general) + '원');
    UI.setText('vbDiff', UI.fmt(r.difference) + '원');
    UI.setText('vbSimpleNote', '연 1회 · 세금계산서 ' + (r.revenue >= 48000000 ? '발급' : '제한'));
    UI.setText('vbGeneralNote', '연 2회 (1·7월)');
    UI.setText('vbRate', '간이 ' + (r.simple.effectiveRate * 100).toFixed(2) + '% · 일반 ' + (r.general.effectiveRate * 100).toFixed(2) + '%');

    var tips = [];
    if (r.simpleEligible) {
      tips.push('간이과세는 매출의 ' + (r.industryRate * 100).toFixed(0) + '%(부가율) × 10% = <b>' + (r.industryRate * 10).toFixed(1) + '%</b>가 기본 세율이고, 매입액의 0.5%만 공제됩니다.');
    }
    if (r.general.refund) {
      tips.push('일반과세는 매입세액이 매출세액보다 커서 <b>' + UI.fmt(-general) + '원 환급</b>이 발생합니다. 간이과세는 환급이 없습니다.');
    }
    if (cheaper === 'general' && r.simpleEligible) {
      tips.push('매입이 큰 편이라 일반과세가 유리합니다. 다만 세금계산서 발급·장부 신고 의무가 늘어납니다.');
    }
    if (cheaper === 'simple' && r.simpleEligible) {
      tips.push('매입이 적어 간이과세가 유리합니다. 신고도 1월에 한 번이라 관리 부담이 적습니다.');
    }
    $('vatTip').innerHTML = tips.length ? tips.map(function (t) { return '• ' + t; }).join('<br>') : '• 매출·매입을 넣으면 어떤 유형이 유리한지 계산합니다.';
  }

  var timer = null;
  function schedule(fn) { clearTimeout(timer); timer = setTimeout(fn, 120); }

  UI.onReady(function () {
    UI.initMoneyInputs(document);
    ['sGross', 'sPaid', 'sRevenue', 'sExpense', 'sPension', 'sNational', 'sOther'].forEach(function (id) {
      $(id).addEventListener('input', function () { schedule(renderSide); });
    });
    $('sDependents').addEventListener('change', renderSide);
    $('sChildren').addEventListener('change', renderSide);

    ['vRevenue', 'vPurchases'].forEach(function (id) {
      $(id).addEventListener('input', function () { schedule(renderVat); });
    });
    $('vIndustry').addEventListener('change', renderVat);

    $('sEstimate').addEventListener('click', function () {
      var i = readSide();
      UI.setMoney('sPaid', estimatedPaid(i));
      renderSide();
    });

    document.querySelectorAll('[data-example]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var kind = btn.getAttribute('data-example');
        if (kind === 'side-mid') {
          UI.setMoney('sGross', 48000000);
          UI.setMoney('sRevenue', 20000000);
          UI.setMoney('sExpense', 4000000);
          UI.setMoney('sPension', 3000000);
          $('sDependents').value = '1';
          $('sChildren').value = '0';
        } else if (kind === 'side-high') {
          UI.setMoney('sGross', 70000000);
          UI.setMoney('sRevenue', 40000000);
          UI.setMoney('sExpense', 8000000);
          UI.setMoney('sPension', 6000000);
          $('sDependents').value = '2';
          $('sChildren').value = '1';
        }
        $('sPaid').value = '';
        renderSide();
      });
    });

    renderSide();
    renderVat();
  });
})();
