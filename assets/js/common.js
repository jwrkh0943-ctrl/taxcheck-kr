/* 세금체크 KR · 공용 UI 스크립트 */
(function () {
  'use strict';

  /* ----- 테마 ----- */
  var THEME_KEY = 'taxkr-theme';
  function applyTheme(theme) {
    document.documentElement.setAttribute('data-theme', theme);
    var btn = document.querySelector('.theme-toggle');
    if (btn) {
      btn.setAttribute('aria-label', theme === 'dark' ? '라이트 모드로 전환' : '다크 모드로 전환');
      btn.innerHTML = theme === 'dark'
        ? '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="4.2"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5 5l1.5 1.5M17.5 17.5L19 19M19 5l-1.5 1.5M6.5 17.5L5 19"/></svg>'
        : '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M20.5 14.3A8.6 8.6 0 1 1 9.7 3.5a7 7 0 0 0 10.8 10.8Z"/></svg>';
    }
  }
  function initTheme() {
    var saved = null;
    try { saved = localStorage.getItem(THEME_KEY); } catch (e) {}
    var prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
    applyTheme(saved || (prefersDark ? 'dark' : 'light'));
    var btn = document.querySelector('.theme-toggle');
    if (btn) {
      btn.addEventListener('click', function () {
        var next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
        applyTheme(next);
        try { localStorage.setItem(THEME_KEY, next); } catch (e) {}
      });
    }
  }

  /* ----- 숫자 입력(콤마) ----- */
  function digitsOf(s) { return String(s || '').replace(/[^0-9]/g, ''); }
  function comma(n) {
    var s = String(Math.round(Number(n) || 0));
    return s.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }
  function initMoneyInputs(scope) {
    var inputs = (scope || document).querySelectorAll('input[data-money]');
    Array.prototype.forEach.call(inputs, function (el) {
      if (el.dataset.moneyReady) return;
      el.dataset.moneyReady = '1';
      el.setAttribute('inputmode', 'numeric');
      el.addEventListener('input', function () {
        var caretDigits = digitsOf(el.value.slice(0, el.selectionStart || 0)).length;
        var digits = digitsOf(el.value);
        if (digits === '') { el.value = ''; return; }
        digits = digits.replace(/^0+(?=\d)/, '');
        var formatted = comma(Number(digits));
        el.value = formatted;
        if (document.activeElement === el) {
          var pos = 0, seen = 0;
          while (pos < formatted.length && seen < caretDigits) {
            if (/[0-9]/.test(formatted[pos])) seen++;
            pos++;
          }
          try { el.setSelectionRange(pos, pos); } catch (e) {}
        }
        el.dispatchEvent(new CustomEvent('moneychange', { bubbles: true }));
      });
      if (el.value) el.value = comma(digitsOf(el.value));
    });
  }
  function readMoney(id) {
    var el = typeof id === 'string' ? document.getElementById(id) : id;
    if (!el) return 0;
    return Number(digitsOf(el.value)) || 0;
  }
  function setMoney(id, value) {
    var el = typeof id === 'string' ? document.getElementById(id) : id;
    if (!el) return;
    el.value = value ? comma(value) : '';
  }

  /* ----- 출력 ----- */
  function fmt(n) { return comma(Math.round(Number(n) || 0)); }
  function setText(id, text) {
    var el = typeof id === 'string' ? document.getElementById(id) : id;
    if (el) el.textContent = text;
  }
  function manUnit(n) {
    var v = Number(n) || 0;
    var abs = Math.abs(v);
    if (abs >= 100000000) return (v / 100000000).toFixed(abs % 100000000 === 0 ? 0 : 1) + '억원';
    if (abs >= 10000) return Math.round(v / 10000).toLocaleString('ko-KR') + '만원';
    return comma(v) + '원';
  }

  /* ----- 모바일 하단 요약 ----- */
  function setMobileSummary(label, value, cls) {
    var l = document.getElementById('msLabel');
    var v = document.getElementById('msValue');
    if (l) l.textContent = label;
    if (v) {
      v.textContent = value;
      v.className = 'ms-value ' + (cls || '');
      v.style.color = cls === 'plus' ? 'var(--mint)' : cls === 'minus' ? 'var(--coral)' : '';
    }
  }

  function announce(text) {
    var live = document.getElementById('liveRegion');
    if (live) live.textContent = text;
  }

  function onReady(fn) {
    if (document.readyState !== 'loading') fn();
    else document.addEventListener('DOMContentLoaded', fn);
  }

  window.UI = {
    initTheme: initTheme, initMoneyInputs: initMoneyInputs,
    readMoney: readMoney, setMoney: setMoney, fmt: fmt, comma: comma, setText: setText,
    manUnit: manUnit, setMobileSummary: setMobileSummary, announce: announce, onReady: onReady,
    digitsOf: digitsOf
  };

  initTheme();
  onReady(function () {
    initMoneyInputs(document);
    // 해가 바뀌면 기준연도 문구 자동 갱신
    var yearEls = document.querySelectorAll('[data-year]');
    Array.prototype.forEach.call(yearEls, function (el) { el.textContent = el.getAttribute('data-year') || ''; });
  });
})();
