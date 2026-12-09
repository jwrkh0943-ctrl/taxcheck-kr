/*! taxkr-share.js v1 — 세금체크 KR
 * 한 페이지에서 세 가지를 함께 처리합니다.
 *   1) 입력값을 주소(쿼리)에 반영하고, 쿼리가 있으면 그 값으로 자동 계산
 *   2) '내 결과 링크 복사' 버튼
 *   3) '내 블로그에 이 계산기 넣기' — 임베드 코드 원클릭 복사
 *
 * 사용: 페이지 맨 끝에서
 *   <script src="assets/js/taxkr-share.js" data-page="yearend" defer></script>
 *
 * 모든 값은 브라우저 안에서만 다뤄지고 어디에도 전송하지 않습니다.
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
    for (i = 0; i < FIELDS.length; i++) {
      el = $(FIELDS[i]);
      if (!el) { continue; }
      fire(el, 'input');
      fire(el, 'change');
      fire(el, 'moneychange');
    }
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
    version: '1',
    fields: FIELDS,
    shareUrl: shareUrl,
    embedCode: embedCode,
    sync: syncUrl
  };
})();
