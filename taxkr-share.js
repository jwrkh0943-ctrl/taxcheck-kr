/*! taxkr-share.js v2 — 세금체크 KR
 * 한 페이지에서 네 가지를 함께 처리합니다.
 *   1) 입력값을 주소(쿼리)에 반영하고, 쿼리가 있으면 그 값으로 자동 계산
 *   2) '내 결과 링크 복사' 버튼
 *   3) '내 블로그에 이 계산기 넣기' — 임베드 코드 원클릭 복사
 *   4) GA4 커스텀 이벤트 — share_result_link / copy_embed_code /
 *      next_tool_click / calc_used (window.gtag 는 rulecalc.io/ga4.js 가 정의)
 *
 * 사용: 페이지 맨 끝에서
 *   <script src="taxkr-share.js" data-page="yearend" defer></script>
 *
 * 입력값 자체는 브라우저 안에서만 다뤄지고 어디에도 전송하지 않습니다.
 * GA4 로는 어떤 계산기에서 어떤 버튼을 눌렀는지(이벤트 이름·도구 이름·페이지 경로)만 보냅니다.
 */
(function () {
  'use strict';

  var script = document.currentScript;
  var PAGE = script ? (script.getAttribute('data-page') || '') : '';

  var FIELDS = {
    /* 연말정산 (index.html) */
    yearend: ['gross', 'paidTax', 'dependents', 'children', 'credit', 'debit', 'market',
      'transit', 'culture', 'rent', 'rentEligible', 'pension', 'nationalPension'],
    /* 연봉 실수령액 */
    salary: ['fYear', 'fSalary', 'fNonTax', 'fFamily', 'fChild'],
    /* 퇴직금·실업급여·연차수당 */
    severance: ['svStart', 'svEnd', 'svWage3', 'svDays3', 'svUsual',
      'ubYear', 'ubAge', 'ubInsured', 'ubWage3', 'ubDays3', 'ubHours', 'ubReason',
      'ub180', 'ubDisabled', 'lvStart', 'lvEnd', 'lvMonthly', 'lvHours', 'lvEnt', 'lvUsed']
  }[PAGE] || [];

  /* ---------- GA4 이벤트 ----------
     ga4.js(https://rulecalc.io/ga4.js)가 window.dataLayer 를 만들고
     window.gtag = function(){ dataLayer.push(arguments); } 를 정의합니다.
     ga4.js 가 아직 실행되지 않은 순간에도 이벤트를 잃지 않도록,
     gtag 가 없으면 gtag.js 가 읽는 dataLayer 에 같은 이벤트를 쌓아 둡니다. */
  var TOOL = {
    yearend: 'yearend',
    salary: 'salary-net-pay',
    severance: 'severance'
  }[PAGE] || PAGE || 'taxcheck-kr';

  /* 링크 대상 파일 → 도구 이름. 새 계산기가 생기면 여기에 한 줄만 더하면 됩니다. */
  var TOOL_BY_FILE = {
    'index': 'yearend',
    'annual-salary-net-pay-calculator': 'salary-net-pay',
    'severance-unemployment-calculator': 'severance',
    'yearend-refund-calculator': 'yearend-refund',
    'salary-5000-yearend': 'salary-5000',
    'yearend-card-golden-ratio': 'card-ratio',
    'yearend-tax-credit-guide': 'yearend-credit',
    'card-deduction-calculator': 'card-deduction',
    'medical-expense-deduction': 'medical-deduction',
    'midyear-joiner-yearend': 'midyear-joiner',
    'freelancer-bookkeeping-vs-expense-rate': 'bookkeeping-vs-rate',
    '33-percent-refund-calculator': 'freelance-33',
    'side-job': 'side-job',
    'creator': 'creator-income',
    'margin': 'margin',
    'real-estate-tax-calculator': 'real-estate-tax',
    'inheritance-gift-tax-calculator': 'inheritance-gift'
  };

  function track(name, params) {
    var data = {}, k;
    for (k in (params || {})) {
      if (Object.prototype.hasOwnProperty.call(params, k)) { data[k] = params[k]; }
    }
    data.page_path = location.pathname;
    try {
      if (typeof window.gtag === 'function') {
        window.gtag('event', name, data);
        return true;
      }
      window.dataLayer = window.dataLayer || [];
      var queued = { event: name };
      for (k in data) {
        if (Object.prototype.hasOwnProperty.call(data, k)) { queued[k] = data[k]; }
      }
      window.dataLayer.push(queued);
      return true;
    } catch (e) {
      return false;   /* 추적 실패가 계산·복사 동작을 막지 않게 합니다 */
    }
  }

  function toolNameFromLink(a) {
    var href = a.getAttribute('href') || '';
    if (!href || href.charAt(0) === '#') { return ''; }
    var u;
    try { u = new URL(href, location.href); } catch (e) { return ''; }
    var host = u.hostname.replace(/^www\./, '');
    if (host !== location.hostname.replace(/^www\./, '')) { return host; }
    var file = (u.pathname.split('/').pop() || 'index').replace(/\.html?$/i, '');
    return TOOL_BY_FILE[file] || file || 'index';
  }

  function placementOf(a) {
    if (a.closest('.chain-list')) { return 'next_chain'; }
    if (a.closest('#nextActions') || a.closest('.next-list')) { return 'action_list'; }
    if (a.closest('.promo-grid')) { return 'promo_grid'; }
    return '';
  }

  /* 결과 아래 '이어서 볼 계산기'·'이 결과일 때 할 수 있는 것'·'함께 쓰면 좋은 계산기' 링크 */
  document.addEventListener('click', function (e) {
    var a = e.target && e.target.closest ? e.target.closest('a[href]') : null;
    if (!a || !a.closest) { return; }
    var place = placementOf(a);
    if (!place) { return; }
    var to = toolNameFromLink(a);
    if (!to || to === TOOL) { return; }
    /* 링크를 누르면 곧바로 다음 페이지로 넘어가므로, 전송이 끊기지 않도록 beacon 으로 보냅니다. */
    track('next_tool_click', { from_tool: TOOL, to_tool: to, placement: place, transport_type: 'beacon' });
  }, true);

  /* 계산기 사용(calc_used) — 입력이 멎고 1.5초 뒤 한 번,
     같은 도구는 브라우저 세션당 한 번만 보냅니다. */
  var CALC_WAIT = 1500;
  var calcTimer = null;
  var calcSent = false;
  var suppressCalc = 0;

  function calcSessionKey() { return 'taxkr_calc_used:' + TOOL; }
  function calcAlreadySent() {
    try { return sessionStorage.getItem(calcSessionKey()) === '1'; } catch (e) { return false; }
  }
  function markCalcSent() {
    try { sessionStorage.setItem(calcSessionKey(), '1'); } catch (e) {}
  }
  function scheduleCalcUsed() {
    if (calcSent || calcAlreadySent()) { return; }
    clearTimeout(calcTimer);
    calcTimer = setTimeout(function () {
      if (calcSent) { return; }
      calcSent = true;
      markCalcSent();
      track('calc_used', { tool_name: TOOL });
    }, CALC_WAIT);
  }
  function onCalcInput(e) {
    if (suppressCalc) { return; }
    var el = e.target;
    if (!el || !el.tagName) { return; }
    var tag = el.tagName.toLowerCase();
    if (tag !== 'input' && tag !== 'select' && tag !== 'textarea') { return; }
    var host = document.getElementById('calc') || document.querySelector('main');
    if (host && !host.contains(el)) { return; }
    scheduleCalcUsed();
  }
  document.addEventListener('input', onCalcInput, true);
  document.addEventListener('change', onCalcInput, true);

  if (!FIELDS.length) { return; }

  var applying = false;
  var timer = null;

  /* ---------- helpers ---------- */
  function $(id) { return document.getElementById(id); }
  function digits(s) { return String(s == null ? '' : s).replace(/[^0-9]/g, ''); }
  function fmtMoney(d) {
    d = String(d).replace(/^0+(?=\d)/, '');
    return d.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }
  function fire(el, type) {
    var ev;
    try {
      ev = new Event(type, { bubbles: true });
    } catch (e) {
      ev = document.createEvent('Event');
      ev.initEvent(type, true, false);
    }
    try { el.dispatchEvent(ev); } catch (e2) {}
  }
  function isMoney(el) { return el.hasAttribute && el.hasAttribute('data-money'); }
  function typeOf(el) { return (el.type || '').toLowerCase(); }

  function valueOf(el) {
    var t = typeOf(el);
    if (t === 'checkbox') { return el.checked ? '1' : '0'; }
    if (isMoney(el)) { return digits(el.value); }
    return String(el.value || '');
  }

  function setValue(el, v) {
    var t = typeOf(el);
    if (t === 'checkbox' || t === 'radio') {
      var on = /^(1|true|yes|on|y)$/i.test(v);
      if (el.checked === on) { return true; }
      el.checked = on;
    } else if (t === 'select-one') {
      var ok = false;
      for (var i = 0; i < el.options.length; i++) {
        if (el.options[i].value === v) { ok = true; break; }
      }
      if (!ok) { return false; }
      el.value = v;
    } else if (t === 'date') {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) { return false; }
      el.value = v;
    } else if (isMoney(el)) {
      el.value = v === '' ? '' : fmtMoney(v);
    } else {
      el.value = v;
    }
    return true;
  }

  /* ---------- 1) URL <-> 입력값 ---------- */
  function currentQuery() {
    var rows = [], i, el, v, k;
    for (i = 0; i < FIELDS.length; i++) {
      k = FIELDS[i];
      el = $(k);
      if (!el) { continue; }
      v = valueOf(el);
      if (v === '' && typeOf(el) !== 'checkbox') { continue; }
      rows.push(encodeURIComponent(k) + '=' + encodeURIComponent(v));
    }
    if (/(^|[?&])embed=1(&|$)/.test(location.search)) { rows.push('embed=1'); }
    return rows.length ? '?' + rows.join('&') : '';
  }

  function shareUrl() {
    var q = currentQuery();
    return location.origin + location.pathname + q;
  }

  function syncUrl() {
    if (applying || window.self !== window.top) { return; }
    var q = currentQuery();
    try {
      history.replaceState(history.state, '', location.pathname + q + location.hash);
    } catch (e) {}
  }

  function scheduleSync() {
    if (applying) { return; }
    clearTimeout(timer);
    timer = setTimeout(syncUrl, 250);
  }

  /* 과거 링크(짧은 키)도 받아 줍니다: start=, end=, wage3= … */
  var LEGACY = {
    severance: {
      start: 'svStart', end: 'svEnd', wage3: 'svWage3', usual: 'svUsual', days3: 'svDays3',
      ustart: 'ubStart', uend: 'ubEnd', uwage3: 'ubWage3', age: 'ubAge', insured: 'ubInsured',
      hours: 'ubHours', reason: 'ubReason', lstart: 'lvStart', lend: 'lvEnd',
      lmonthly: 'lvMonthly', used: 'lvUsed'
    }
  }[PAGE] || {};

  function applyFromUrl() {
    var q;
    try { q = new URLSearchParams(location.search); } catch (e) { return; }
    var changed = false, i, el, k, v, old;
    applying = true;
    for (i = 0; i < FIELDS.length; i++) {
      k = FIELDS[i];
      el = $(k);
      if (!el) { continue; }
      v = q.has(k) ? q.get(k) : null;
      if (v === null) {
        for (old in LEGACY) {
          if (LEGACY[old] === k && q.has(old)) { v = q.get(old); break; }
        }
      }
      if (v === null) { continue; }
      if (setValue(el, v)) { changed = true; }
    }
    applying = false;
    if (!changed) { return; }
    suppressCalc++;   /* 주소에서 채운 값은 사용자가 만진 것이 아니므로 calc_used 에서 뺍니다 */
    for (i = 0; i < FIELDS.length; i++) {
      el = $(FIELDS[i]);
      if (!el) { continue; }
      fire(el, 'input');
      fire(el, 'change');
      fire(el, 'moneychange');
    }
    suppressCalc--;
  }

  /* ---------- 2·3) 복사 ---------- */
  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text).catch(function () { return legacyCopy(text); });
    }
    return legacyCopy(text);
  }
  function legacyCopy(text) {
    return new Promise(function (resolve, reject) {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.top = '-1000px';
      ta.style.left = '0';
      document.body.appendChild(ta);
      ta.select();
      ta.setSelectionRange(0, ta.value.length);
      var ok = false;
      try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
      document.body.removeChild(ta);
      ok ? resolve() : reject(new Error('copy failed'));
    });
  }

  function canonicalUrl() {
    var l = document.querySelector('link[rel="canonical"]');
    var href = l && l.getAttribute('href');
    if (href) {
      try {
        var u = new URL(href, location.href);
        u.hash = '';
        u.search = '';
        return u.href;
      } catch (e) {}
    }
    return location.origin + location.pathname;
  }

  function escHtml(s) {
    return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  }

  function embedCode() {
    var url = canonicalUrl();
    var src = url + (url.indexOf('?') > -1 ? '&' : '?') + 'embed=1';
    var t = '';
    var h1 = document.querySelector('h1');
    if (h1) { t = h1.innerText || h1.textContent || ''; }
    if (!t) { t = document.title || ''; }
    t = t.replace(/\s+/g, ' ').trim();
    if (t.length > 70) { t = t.slice(0, 68) + '…'; }
    return '<iframe src="' + src + '" title="' + escHtml(t) + '" width="100%" height="760"'
      + ' style="border:0;max-width:100%;width:100%" loading="lazy"></iframe>\n'
      + '<p>출처: <a href="' + url + '" target="_blank" rel="noopener">' + escHtml(location.host) + '</a></p>';
  }

  function feedbackFor(btn) {
    var box = btn.closest('.shareblock') || document;
    return box.querySelector('.share-feedback');
  }
  function say(btn, msg, tone) {
    var el = feedbackFor(btn);
    if (!el) { return; }
    el.textContent = msg;
    if (tone) { el.setAttribute('data-tone', tone); } else { el.removeAttribute('data-tone'); }
    clearTimeout(el._t);
    el._t = setTimeout(function () {
      if (el.textContent === msg) { el.textContent = ''; }
    }, 4000);
  }

  function initButtons() {
    var links = document.querySelectorAll('[data-rc-copy-link]');
    Array.prototype.forEach.call(links, function (btn) {
      if (btn.dataset.rcReady) { return; }
      btn.dataset.rcReady = '1';
      btn.addEventListener('click', function () {
        track('share_result_link', { tool_name: TOOL });
        syncUrl();
        copyText(shareUrl()).then(function () {
          say(btn, '복사되었습니다');
        }).catch(function () {
          say(btn, '복사가 막혔습니다. 주소창의 링크를 복사해 주세요.', 'warn');
        });
      });
    });

    var embeds = document.querySelectorAll('[data-rc-copy-embed]');
    Array.prototype.forEach.call(embeds, function (btn) {
      if (btn.dataset.rcReady) { return; }
      btn.dataset.rcReady = '1';
      btn.addEventListener('click', function () {
        track('copy_embed_code', { tool_name: TOOL });
        copyText(embedCode()).then(function () {
          say(btn, '임베드 코드가 복사되었습니다');
        }).catch(function () {
          say(btn, '복사가 막혔습니다. 잠시 후 다시 눌러 주세요.', 'warn');
        });
      });
    });
  }

  /* ---------- boot ---------- */
  function boot() {
    applyFromUrl();
    initButtons();
  }

  document.addEventListener('input', scheduleSync, true);
  document.addEventListener('change', scheduleSync, true);
  document.addEventListener('click', function () { setTimeout(scheduleSync, 0); }, true);

  if (document.readyState === 'complete') { boot(); }
  else { document.addEventListener('DOMContentLoaded', boot); }

  window.RCTaxKrShare = {
    version: '2',
    tool: TOOL,
    fields: FIELDS,
    track: track,
    shareUrl: shareUrl,
    embedCode: embedCode,
    sync: syncUrl
  };
})();
