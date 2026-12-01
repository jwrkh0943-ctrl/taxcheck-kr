/* 세금체크 KR · N잡·크리에이터 실수령 화면 */
(function () {
  'use strict';
  var E = window.TaxKR;
  var $ = function (id) { return document.getElementById(id); };
  var unit = 'annual';

  function neg(v) {
    var n = Math.round(Number(v) || 0);
    return n > 0 ? '-' + UI.fmt(n) + '원' : '0원';
  }
  function sum(a, b) { return (Number(a) || 0) + (Number(b) || 0); }

  function read() {
    var r = {
      domestic: UI.readMoney('cDomestic'),
      overseasUsd: UI.readMoney('cOverseas'),
      fxRate: UI.readMoney('cFx'),
      expense: UI.readMoney('cExpense'),
      employed: $('cEmployed').checked,
      gross: UI.readMoney('cGross'),
      dependents: Number($('cDependents').value) || 0,
      healthMode: $('cHealth').value,
      propertyTaxBase: UI.readMoney('cProperty')
    };
    if (unit === 'monthly') {
      r.domestic *= 12;
      r.overseasUsd *= 12;
      r.expense *= 12;
    }
    return r;
  }

  function displayRevenue() {
    var domestic = UI.readMoney('cDomestic');
    var usd = UI.readMoney('cOverseas');
    var fx = UI.readMoney('cFx') || 1380;
    return domestic + usd * fx;
  }

  function render() {
    var i = read();
    var r = E.creator(i);

    /* ---------- ① 실수령 ---------- */
    var card = $('creatorCard');
    card.classList.remove('is-plus', 'is-zero');
    if (r.revenue <= 0) card.classList.add('is-zero');

    UI.setText('crLabel', '월 실수령 (평균)');
    $('crAmount').innerHTML = UI.fmt(r.netMonthly) + '<span class="won-sign">원</span>';
    UI.setText('crSub', '연 ' + UI.fmt(r.netAnnual) + '원 · 총수입 ' + UI.manUnit(r.revenue));
    UI.setText('crNote', r.revenue > 0
      ? '수입에서 필요경비·소득세·지방소득세·건강보험료를 모두 뺀 금액입니다. 국내 제휴 3.3%는 이미 빠진 뒤 통장에 들어옵니다.'
      : '국내·해외 수익을 입력하면 실수령액이 바로 계산됩니다.');

    var incomeTaxPart = r.finalTax - r.base.finalTax;
    var localTaxPart = r.localTax - r.base.localTax;
    var overseasShown = unit === 'monthly' ? Math.round(r.overseas / 12) : r.overseas;
    var krwField = $('cOverseasKrw');
    if (krwField) krwField.value = UI.fmt(overseasShown) + '원';
    UI.setText('cbRevenue', UI.fmt(r.revenue) + '원');
    UI.setText('cbExpense', neg(r.expense));
    UI.setText('cbBusiness', UI.fmt(r.businessIncome) + '원');
    UI.setText('cbIncomeTax', neg(incomeTaxPart));
    UI.setText('cbLocalTax', neg(localTaxPart));
    UI.setText('cbHealth', neg(r.health.yearlyHealth));
    UI.setText('cbLtc', neg(r.health.yearlyLtc));
    UI.setText('cbNet', UI.fmt(r.netAnnual) + '원');
    UI.setText('cbMonthly', UI.fmt(r.netMonthly) + '원');

    var takeRate = Math.max(0, Math.min(1, r.takeHomeRate));
    var burden = Math.max(0, Math.min(1, r.burdenRate));
    $('barTakeFill').style.width = (takeRate * 100).toFixed(1) + '%';
    UI.setText('barTakeText', (takeRate * 100).toFixed(1) + '%');
    $('barBurdenFill').style.width = (burden * 100).toFixed(1) + '%';
    UI.setText('barBurdenText', (burden * 100).toFixed(1) + '%');

    var tips = [];
    if (r.revenue > 0) {
      var expenseShare = r.revenue > 0 ? r.expense / r.revenue : 0;
      tips.push('총수입의 <b>' + (takeRate * 100).toFixed(1) + '%</b>가 내 몫입니다. 세금·건보료로 <b>' + UI.fmt(r.businessBurden + r.health.yearlyTotal) + '원</b>(' + (burden * 100).toFixed(1) + '%), 필요경비로 <b>' + UI.fmt(r.expense) + '원</b>(' + (expenseShare * 100).toFixed(1) + '%)이 나갑니다.');
      if (r.health.mode === 'employee') {
        if (r.health.yearlyTotal > 0) {
          tips.push('건강보험료는 월급에서 떼는 것과 별도로, 보수 외 소득 초과분에 대해 <b>월 ' + UI.fmt(r.health.monthlyTotal) + '원</b>이 더 나갑니다(전액 본인 부담).');
        } else if (r.health.assess > 12000000) {
          tips.push('보수 외 소득 ' + UI.manUnit(r.health.assess) + '로 아직 2,000만원 기준 아래입니다. 넘으면 초과분의 7.19%가 건보료로 추가됩니다.');
        }
      } else if (r.health.mode === 'regional') {
        tips.push('지역가입자는 세대 소득·재산으로 부과됩니다. 재산 과세표준을 비워 두면 재산 몫 없이 소득 몫만 계산한 금액입니다.');
      }
    }
    $('crTip').innerHTML = tips.length ? tips.map(function (t) { return '• ' + t; }).join('<br>')
      : '• 수익을 입력하면 세금·건보료를 뺀 실수령액을 계산합니다.';

    /* ---------- ② 5월 정산 ---------- */
    var taxCard = $('taxCard');
    taxCard.classList.remove('is-plus', 'is-zero');
    var due = Math.abs(r.due);
    var label = r.additional ? '5월 예상 추가납부' : '5월 예상 환급';
    if (due === 0) { taxCard.classList.add('is-zero'); label = '5월 정산 없음'; }
    else if (r.additional) taxCard.classList.add('is-plus');

    UI.setText('taxLabel', label);
    $('taxAmount').innerHTML = UI.fmt(due) + '<span class="won-sign">원</span>';
    UI.setText('taxSub', '결정세액 ' + UI.fmt(r.totalTax) + '원 · 기납부 ' + UI.fmt(r.paid.total) + '원');
    UI.setText('taxNote', r.employed
      ? '본업 급여는 회사 원천징수로 정산된 것으로 보고, 크리에이터 수입 때문에 늘어난 세금과 이미 떼인 3.3%를 비교했습니다.'
      : '국내 제휴 3.3%만 기납부로 잡았습니다. 해외 수익은 원천징수가 없어 전액 5월에 정산됩니다.');

    UI.setText('tbIncome', UI.fmt(r.totalIncome) + '원');
    UI.setText('tbDeduction', neg(r.incomeDeduction));
    UI.setText('tbBase', UI.fmt(r.taxBase) + '원');
    UI.setText('tbGross', UI.fmt(r.grossTax) + '원');
    UI.setText('tbCredit', neg(r.credits.total));
    UI.setText('tbFinal', UI.fmt(r.finalTax) + '원');
    UI.setText('tbLocal', UI.fmt(r.localTax) + '원');
    UI.setText('tbPrepaid', UI.fmt(r.paid.total) + '원');

    var t = [];
    if (r.revenue > 0) {
      if (r.additional) {
        t.push('5월까지 <b>' + UI.fmt(due) + '원</b>을 따로 준비해 두세요. 국내 3.3%(' + UI.fmt(r.paid.domesticTax + r.paid.domesticLocal) + '원)를 냈어도 실제 세율은 <b>' + (r.effectiveTaxRate * 100).toFixed(1) + '%</b>입니다.');
      } else if (due > 0) {
        t.push('원천징수된 세금이 실제 세금보다 많아 <b>' + UI.fmt(due) + '원</b>을 돌려받는 계산입니다. 5월에 꼭 신고해야 환급됩니다.');
      }
      if (r.taxBase > 0) {
        t.push('적용 한계세율은 <b>' + (r.marginalRate * 100) + '%</b>(지방세 포함 ' + (r.marginalRate * 110).toFixed(1) + '%)입니다. 여기에 사업소득이 더해지면 다음 구간으로 넘어갑니다.');
      }
      if (!r.employed && r.businessIncome > 0) {
        t.push('해외 수익은 원천징수가 없으니, 수입의 <b>' + (r.effectiveTaxRate * 100).toFixed(1) + '%</b> 정도를 세금 통장에 모아 두면 5월이 편합니다.');
      }
    }
    $('taxTip').innerHTML = t.length ? t.slice(0, 3).map(function (x) { return '• ' + x; }).join('<br>')
      : '• 수익을 입력하면 5월 종합소득세 정산액을 계산합니다.';

    /* ---------- ③ 건강보험료 ---------- */
    var hCard = $('healthCard');
    hCard.classList.remove('is-plus', 'is-zero');
    var h = r.health;
    var modeLabel = h.mode === 'employee' ? '직장가입자 · 보수 외 소득' : h.mode === 'regional' ? '지역가입자 · 소득+재산' : '건강보험료 계산 안 함';
    UI.setText('hLabel', h.mode === 'employee' ? '보수 외 소득월액보험료' : h.mode === 'regional' ? '지역가입자 월 보험료' : '건강보험료');
    $('hAmount').innerHTML = UI.fmt(h.monthlyTotal) + '<span class="won-sign">원</span>';
    UI.setText('hSub', '연 ' + UI.fmt(h.yearlyTotal) + '원 · 장기요양 포함');
    UI.setText('hMode', modeLabel);
    UI.setText('hAssess', h.assess ? UI.fmt(h.assess) + '원' : '-');
    UI.setText('hExcess', h.mode === 'employee' ? UI.fmt(h.excess) + '원' : '-');
    UI.setText('hIncomePart', h.incomePart ? UI.fmt(h.incomePart) + '원' : '0원');
    UI.setText('hPropertyPart', h.mode === 'regional'
      ? (h.points ? h.points + '점 · ' + UI.fmt(h.propertyPart) + '원' : '0원 (1억원 이하)')
      : '-');
    UI.setText('hMonthlyHealth', UI.fmt(h.monthlyHealth) + '원');
    UI.setText('hMonthlyLtc', UI.fmt(h.monthlyLtc) + '원');
    UI.setText('hYearly', UI.fmt(h.yearlyTotal) + '원');

    var hNote = '';
    if (h.mode === 'employee') {
      hNote = h.yearlyTotal > 0
        ? '보수 외 소득(사업소득) ' + UI.manUnit(h.assess) + ' 중 2,000만원을 넘는 ' + UI.manUnit(h.excess) + '에 2026년 요율 7.19%를 적용했습니다. 회사 부담 없이 전액 본인이 냅니다.'
        : '보수 외 소득이 2,000만원 이하라 추가 보험료가 없습니다. 2,000만원을 넘으면 초과분의 7.19%가 매달 붙습니다.';
    } else if (h.mode === 'regional') {
      hNote = '지역가입자는 세대 단위로 (연 소득÷12×7.19%) + (재산점수×211.5원)을 냅니다. 실제 고지액은 세대원 소득·재산·경감에 따라 달라집니다.';
    } else {
      hNote = '건강보험료를 빼고 세금과 실수령만 보고 싶을 때 선택하세요.';
    }
    UI.setText('hNote', hNote);

    var ht = [];
    if (h.mode === 'employee' && h.yearlyTotal === 0) {
      ht.push('연 소득 2,000만원을 넘으면 보험료가 붙기 시작합니다. 지금 수입이면 기준까지 <b>' + UI.manUnit(Math.max(0, 20000000 - h.assess)) + '</b> 남았습니다.');
    }
    if (h.mode === 'regional') {
      ht.push('지역가입자는 소득이 발생한 다음 해 11월분부터 보험료에 반영됩니다. 당장 고지서가 그대로여도 다음 해에 오를 수 있습니다.');
      ht.push('연 소득 2,000만원(사업소득 기준)을 넘으면 가족 건강보험 <b>피부양자 자격</b>을 잃을 수 있습니다.');
    }
    if (h.mode === 'employee' && h.yearlyTotal > 0) {
      ht.push('보수 외 소득이 2,000만원을 넘어도 직장가입자 자격이 지역가입자로 바뀌지는 않습니다. 추가 보험료만 붙습니다.');
    }
    $('healthTip').innerHTML = ht.length ? ht.map(function (x) { return '• ' + x; }).join('<br>')
      : '• 2026년 건강보험료율 7.19%, 장기요양보험료율 0.9448%를 적용합니다.';

    UI.setMobileSummary('월 실수령', UI.fmt(r.netMonthly) + '원', r.netMonthly > 0 ? 'plus' : '');
    UI.announce('월 실수령 ' + UI.fmt(r.netMonthly) + '원, 5월 ' + label + ' ' + UI.fmt(due) + '원');
  }

  var timer = null;
  function schedule() { clearTimeout(timer); timer = setTimeout(render, 120); }

  function setUnit(next) {
    if (next === unit) return;
    var ids = ['cDomestic', 'cOverseas', 'cExpense'];
    ids.forEach(function (id) {
      var el = $(id);
      var v = UI.readMoney(id);
      if (v) UI.setMoney(id, next === 'monthly' ? Math.round(v / 12) : Math.round(v * 12));
    });
    unit = next;
    document.querySelectorAll('#unitSeg button').forEach(function (b) {
      b.setAttribute('aria-pressed', b.getAttribute('data-unit') === unit ? 'true' : 'false');
    });
    render();
  }

  function toggleEmployed() {
    var on = $('cEmployed').checked;
    $('employedBox').classList.toggle('hidden', !on);
    $('cHealth').value = on ? 'employee' : 'regional';
    updateHealthFields();
    render();
  }

  function updateHealthFields() {
    var mode = $('cHealth').value;
    $('propertyWrap').classList.toggle('hidden', mode !== 'regional');
  }

  UI.onReady(function () {
    UI.initMoneyInputs(document);

    document.querySelectorAll('#unitSeg button').forEach(function (b) {
      b.addEventListener('click', function () { setUnit(b.getAttribute('data-unit')); });
    });

    ['cDomestic', 'cOverseas', 'cFx', 'cExpense', 'cGross', 'cProperty'].forEach(function (id) {
      $(id).addEventListener('input', function () { schedule(); });
    });
    $('cDependents').addEventListener('change', render);
    $('cEmployed').addEventListener('change', toggleEmployed);
    $('cHealth').addEventListener('change', function () { updateHealthFields(); render(); });

    document.querySelectorAll('[data-expense-rate]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var rate = Number(btn.getAttribute('data-expense-rate'));
        UI.setMoney('cExpense', Math.round(displayRevenue() * rate));
        render();
      });
    });

    document.querySelectorAll('[data-example]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var kind = btn.getAttribute('data-example');
        var set = function (d, usd, exp, employed, gross, deps, health, prop) {
          if (unit === 'monthly') {
            UI.setMoney('cDomestic', Math.round(d / 12));
            UI.setMoney('cOverseas', Math.round(usd / 12));
            UI.setMoney('cExpense', Math.round(exp / 12));
          } else {
            UI.setMoney('cDomestic', d);
            UI.setMoney('cOverseas', usd);
            UI.setMoney('cExpense', exp);
          }
          UI.setMoney('cGross', gross);
          $('cEmployed').checked = employed;
          $('cDependents').value = String(deps);
          $('cHealth').value = health;
          UI.setMoney('cProperty', prop);
          $('employedBox').classList.toggle('hidden', !employed);
          updateHealthFields();
          render();
        };
        if (kind === 'office') set(24000000, 1500, 2607000, true, 48000000, 1, 'employee', 0);
        else if (kind === 'fulltime') set(36000000, 6000, 8400000, false, 0, 0, 'regional', 250000000);
        else if (kind === 'big') set(60000000, 20000, 24000000, true, 72000000, 2, 'employee', 0);
        else if (kind === 'small') set(6000000, 300, 0, true, 36000000, 0, 'employee', 0);
      });
    });

    toggleEmployed();
    render();
  });
})();
