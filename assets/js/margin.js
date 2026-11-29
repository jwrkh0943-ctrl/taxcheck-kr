/* 세금체크 KR · 셀러 마진 화면 */
(function () {
  'use strict';
  var E = window.TaxKR;
  var $ = function (id) { return document.getElementById(id); };
  var platform = 'coupang';

  function initCategories() {
    var sel = $('mCategory');
    if (!sel) return;
    E.COUPANG_CATEGORIES.forEach(function (c, idx) {
      var o = document.createElement('option');
      o.value = String(c.rate);
      o.textContent = c.label + ' (' + (c.rate * 100).toFixed(1).replace('.0', '') + '%)';
      if (idx === 0) o.selected = true;
      sel.appendChild(o);
    });
  }

  function readForm() {
    return {
      platform: platform,
      price: UI.readMoney('mPrice'),
      cogs: UI.readMoney('mCogs'),
      shipping: UI.readMoney('mShipping'),
      packing: UI.readMoney('mPacking'),
      ad: UI.readMoney('mAd'),
      returnRate: Number($('mReturn').value) || 0,
      vatMode: $('mVat').value,
      industryRate: Number($('mIndustry').value) || 0.15,
      categoryRate: Number($('mCategory').value) || 0.105,
      salesFeeRate: Number($('mSalesFee').value) || 0.03,
      orderFeeRate: Number($('mOrderFee').value) || 0.01947,
      affiliateRate: (Number($('mAffRate').value) || 0) / 100,
      customRate: (Number($('mCustomRate').value) || 0) / 100,
      units: Number($('mUnits').value) || 0
    };
  }

  function render() {
    var i = readForm();
    var r = E.margin(i);
    var card = $('marginCard');
    card.classList.remove('is-plus', 'is-zero');
    if (r.profit < 0) card.classList.add('is-plus');
    else if (r.profit === 0) card.classList.add('is-zero');

    UI.setText('marginLabel', r.profit < 0 ? '건당 손실' : '건당 순이익');
    $('marginAmount').innerHTML = UI.fmt(Math.abs(r.profit)) + '<span class="won-sign">원</span>';
    UI.setText('marginSub', '마진율 ' + (r.marginRate * 100).toFixed(1) + '% · 공급가액 ' + UI.fmt(r.revenueNet) + '원 기준');
    UI.setText('marginNote', r.platform === 'affiliate'
      ? '제휴 수수료 수입 ' + UI.fmt(r.income) + '원에서 비용을 뺀 값입니다.'
      : '수수료 ' + UI.fmt(r.feeGross) + '원, 부가세 부담 ' + UI.fmt(r.vatCost) + '원을 반영했습니다.');

    UI.setText('mbPrice', UI.fmt(r.price) + '원');
    UI.setText('mbFee', '-' + UI.fmt(r.feeGross) + '원');
    UI.setText('mbFeeLabel', '');
    UI.setText('mbNet', UI.fmt(r.revenueNet) + '원');
    UI.setText('mbCogs', '-' + UI.fmt(r.cogsNet) + '원');
    UI.setText('mbShip', '-' + UI.fmt(r.shipping) + '원');
    UI.setText('mbPack', '-' + UI.fmt(r.packing) + '원');
    UI.setText('mbAd', '-' + UI.fmt(r.ad) + '원');
    UI.setText('mbReturn', '-' + UI.fmt(r.returnLoss) + '원');
    UI.setText('mbVat', '-' + UI.fmt(r.vatCost) + '원');
    UI.setText('mbProfit', UI.fmt(r.profit) + '원');
    UI.setText('mbSettle', UI.fmt(r.settlement) + '원');
    UI.setText('mbBreakeven', r.breakeven ? UI.fmt(r.breakeven) + '원' : '계산 불가');
    UI.setText('mbMonthly', UI.fmt(r.profit * i.units) + '원');
    UI.setText('mbUnitsLabel', i.units ? '(' + i.units + '건)' : '');

    var tips = [];
    if (r.profit < 0) {
      tips.push('이 조건에서는 <b>팔수록 손해</b>입니다. 손익분기 판매가는 ' + (r.breakeven ? '<b>' + UI.fmt(r.breakeven) + '원</b>' : '계산 범위를 넘습니다') + '.');
    } else if (r.marginRate < 0.15) {
      tips.push('마진율이 <b>' + (r.marginRate * 100).toFixed(1) + '%</b>로 낮습니다. 반품률·광고비를 1%p만 줄여도 순이익이 크게 달라집니다.');
    } else {
      tips.push('마진율 <b>' + (r.marginRate * 100).toFixed(1) + '%</b> · 월 ' + i.units + '건이면 약 <b>' + UI.manUnit(r.profit * i.units) + '</b>이 남습니다(고정비 제외).');
    }
    var feeDesc = r.feeLabel;
    if (feeDesc) tips.push('적용 수수료: ' + feeDesc);
    if (i.returnRate > 0) {
      tips.push('반품률 ' + i.returnRate + '%면 건당 평균 <b>' + UI.fmt(r.returnLoss) + '원</b>이 반품 비용으로 나갑니다.');
    }
    $('marginTip').innerHTML = tips.slice(0, 3).map(function (t) { return '• ' + t; }).join('<br>');

    UI.setMobileSummary(r.profit < 0 ? '건당 손실' : '건당 순이익', UI.fmt(Math.abs(r.profit)) + '원', r.profit < 0 ? 'minus' : 'plus');
    UI.announce((r.profit < 0 ? '건당 손실 ' : '건당 순이익 ') + UI.fmt(Math.abs(r.profit)) + '원');
  }

  function selectPlatform(p) {
    platform = p;
    document.querySelectorAll('#platformChips .chip').forEach(function (btn) {
      var on = btn.getAttribute('data-platform') === p;
      btn.setAttribute('aria-pressed', on ? 'true' : 'false');
      btn.style.background = on ? 'var(--brand-soft)' : '';
      btn.style.borderColor = on ? 'var(--brand)' : '';
      btn.style.color = on ? 'var(--brand)' : '';
      btn.style.fontWeight = on ? '750' : '';
    });
    document.querySelectorAll('.fee-settings').forEach(function (el) {
      el.style.display = el.getAttribute('data-for') === p ? '' : 'none';
    });
    $('industryField').style.display = $('mVat').value === 'simple' ? '' : 'none';
    render();
  }

  UI.onReady(function () {
    UI.initMoneyInputs(document);
    initCategories();

    document.querySelectorAll('#platformChips .chip').forEach(function (btn) {
      btn.addEventListener('click', function () { selectPlatform(btn.getAttribute('data-platform')); });
    });

    ['mPrice', 'mCogs', 'mShipping', 'mPacking', 'mAd', 'mReturn', 'mUnits', 'mAffRate', 'mCustomRate']
      .forEach(function (id) {
        var el = $(id);
        if (el) el.addEventListener('input', function () {
          clearTimeout(el._t);
          el._t = setTimeout(render, 120);
        });
      });
    ['mVat', 'mIndustry', 'mCategory', 'mSalesFee', 'mOrderFee'].forEach(function (id) {
      var el = $(id);
      if (el) el.addEventListener('change', function () {
        $('industryField').style.display = $('mVat').value === 'simple' ? '' : 'none';
        render();
      });
    });

    selectPlatform('coupang');
  });
})();
