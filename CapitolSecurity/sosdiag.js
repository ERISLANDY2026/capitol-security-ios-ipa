/* Capitol Security — SOS DIAGNOSTIC probe v2 (v1.4.2-diag).
   Injected by the native shell (SOSDiagnosticRunner) into the REAL SOS
   employment application page, once per pass:
     Pass A — the production HIDDEN WebView configuration.
     Pass B — a VISIBLE full-screen WebView.
   The probe works ONLY on step 1 of the form. It NEVER presses "Next
   Step" on step 1 and NEVER presses Save: nothing is submitted.

   WHAT V2 LEARNS FROM V1 (evidence already established, not re-argued):
   - The form is Angular 9.1.13 reactive forms (proprietary dynamic
     form engine). NO Kendo, NO global jQuery.
   - Combos (Gender, Ethnicity, State, City, County, phone country)
     are @ng-select/ng-select: host <app-form-select>, the widget is
     <ng-select id="select<name>">, options render in
     .ng-dropdown-panel .ng-option, the filter is an inner <input>,
     and the value lives in the Angular FormControl.
   - D.O.B is @ng-bootstrap NgbDatepicker (input placeholder
     mm/dd/yyyy + calendar popup).
   - Mobile is a custom component with a mask directive (appPhoneMask,
     input type=tel, format 123-456-7890).
   - U.S. Citizen / U.S. Veteran are Angular radiobox components.
   - With REAL input (his iPhone browser) everything commits and each
     "is Required" vanishes instantly. Inside the app's WebView, step 0
     commits (execCommand returned true, values read back) but step 1
     did not; document.hasFocus() is false in both passes; synthetic
     events are isTrusted=false.
   - V1's failure: after pressing Start it trusted a step COUNTER,
     got -1 and stopped without ever probing step 1. The transition
     is in fact direct to step 1 ("Step 1 of 10", "Applicant
     Information", 11 "is Required" on arrival).

   V2 therefore (1) detects steps by CONTENT, never by counter — if
   step 1 does not appear within 20 s of Start, the report carries the
   visible text of whatever screen did appear; and (2) probes each
   component with the techniques that match its real architecture,
   recording per technique the visible value right after and 2 s
   later, and whether SOS's own "… is Required" flag disappeared.

   Input:  window.__CAP_DATA (the same payload the fill engine uses),
           window.__CAP_DIAG_PASS ('A' | 'B').
   Output: window.webkit.messageHandlers.sosdiag
             {type:'progress', pass, note}
             {type:'report',  pass, text}   (plain-text report)
           and, when present, window.__capOnDiagReport(obj) — the
           mirror hook the local test harness uses. */
(function () {
  if (window.__capDiagRunning) return;
  window.__capDiagRunning = true;
  var D = window.__CAP_DATA || {};
  var PASS = (window.__CAP_DIAG_PASS === 'B') ? 'B' : 'A';
  var DEADLINE = Date.now() + 300000; /* 5 min hard cap per pass */
  var consoleErrors = [];

  /* Capture page errors from probe start (earlier ones are lost —
     the report says so honestly). */
  try {
    window.addEventListener('error', function (e) {
      if (consoleErrors.length < 10) consoleErrors.push('window.onerror: ' + (e.message || String(e.error || 'unknown')));
    });
    window.addEventListener('unhandledrejection', function (e) {
      if (consoleErrors.length < 10) consoleErrors.push('unhandledrejection: ' + String(e.reason && e.reason.message || e.reason || 'unknown'));
    });
    var origErr = console.error;
    console.error = function () {
      try {
        if (consoleErrors.length < 10) {
          consoleErrors.push('console.error: ' + Array.prototype.slice.call(arguments).map(function (a) {
            return (a && a.message) ? a.message : String(a);
          }).join(' ').slice(0, 300));
        }
      } catch (e) {}
      return origErr.apply(console, arguments);
    };
  } catch (e) {}

  function post(obj) {
    obj.pass = PASS;
    try {
      if (window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.sosdiag) {
        window.webkit.messageHandlers.sosdiag.postMessage(obj);
      }
    } catch (e) {}
    try { if (window.__capOnDiagReport) window.__capOnDiagReport(obj); } catch (e) {}
  }
  function note(msg) { post({ type: 'progress', note: msg }); }

  /* ================= utils (mirrors of the engine's) ================= */
  function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  function pastDeadline() { return Date.now() > DEADLINE; }
  async function waitFor(fn, timeout, interval) {
    var start = Date.now();
    interval = interval || 200;
    while (true) {
      var v = null;
      try { v = fn(); } catch (e) {}
      if (v !== null && v !== undefined && v !== false) return v;
      if (Date.now() - start > timeout || pastDeadline()) return null;
      await sleep(interval);
    }
  }
  function visible(el) {
    if (!el) return false;
    var r = el.getBoundingClientRect();
    var cs = getComputedStyle(el);
    return r.width > 0 && r.height > 0 && cs.display !== 'none' && cs.visibility !== 'hidden';
  }
  function norm(s) { return (s || '').replace(/\s+/g, ' ').trim().toLowerCase().replace(/:$/, ''); }
  function digits(s) { return (s || '').replace(/\D/g, ''); }
  function all(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
  function vis(sel, root) { return all(sel, root).filter(visible); }
  function q(s) { return '"' + String(s === undefined || s === null ? '' : s).replace(/\s+/g, ' ').slice(0, 120) + '"'; }
  function trunc(s, n) { s = String(s === undefined || s === null ? '' : s); return s.length > n ? s.slice(0, n) + ' …[truncated, ' + s.length + ' chars total]' : s; }

  function labelText(el) {
    var t = '';
    if (el.id) {
      var lb = document.querySelector('label[for="' + CSS.escape(el.id) + '"]');
      if (lb) t = lb.textContent;
    }
    if (!t) { var p = el.closest('label'); if (p) t = p.textContent; }
    if (!t && el.getAttribute('aria-label')) t = el.getAttribute('aria-label');
    if (!t) {
      var block = el.closest('div,td,li,section,fieldset');
      if (block) {
        var prev = el.previousElementSibling;
        var hops = 0;
        while (prev && hops < 3) {
          if (/^(LABEL|SPAN|P|DIV)$/.test(prev.tagName) && prev.textContent.trim().length < 200 && prev.querySelectorAll('input,textarea,select').length === 0) { t = prev.textContent; break; }
          prev = prev.previousElementSibling; hops++;
        }
        if (!t) {
          var cand = block.querySelector('label, .label, span');
          if (cand && cand.textContent.length < 200) t = cand.textContent;
        }
      }
    }
    return norm(t);
  }
  function matchesLabel(el, words) {
    var lt = labelText(el);
    var ph = norm(el.getAttribute && el.getAttribute('placeholder'));
    for (var i = 0; i < words.length; i++) {
      var w = norm(words[i]);
      if (lt === w || lt.indexOf(w) === 0 || ph === w) return true;
    }
    return false;
  }
  function textInputs(root) {
    return vis('input, textarea', root).filter(function (e) {
      return ['checkbox', 'radio', 'file', 'hidden', 'submit', 'button'].indexOf(e.type) < 0;
    });
  }
  function findByLabel(words, root) {
    var list = textInputs(root || document);
    for (var i = 0; i < list.length; i++) if (matchesLabel(list[i], words)) return list[i];
    var longWords = words.filter(function (w) { return norm(w).length >= 6; });
    if (longWords.length) {
      for (var j = 0; j < list.length; j++) {
        var lt = labelText(list[j]);
        for (var k = 0; k < longWords.length; k++) {
          if (lt.indexOf(norm(longWords[k])) >= 0) return list[j];
        }
      }
    }
    return null;
  }
  /* A label-ish element whose own text matches one of the words. */
  function findLabelEl(words) {
    var cands = vis('label, span, div, p, legend').filter(function (e) {
      if (e.children.length > 2) return false;
      var t = norm(e.textContent);
      if (!t || t.length > 60) return false;
      return words.some(function (w) { return t === norm(w) || t.indexOf(norm(w)) === 0; });
    });
    cands.sort(function (a, b) { return a.textContent.length - b.textContent.length; });
    return cands[0] || null;
  }
  /* Walk up from an element until an ancestor contains a match for sel. */
  function blockContaining(el, sel, maxUp) {
    var n = el, up = 0;
    while (n && up <= (maxUp || 6)) {
      if (n.querySelector && n.querySelector(sel)) return n;
      n = n.parentElement; up++;
    }
    return null;
  }

  /* ================= writers (same techniques as the engine) ================= */
  function nativeSet(el, val) {
    var proto = el.tagName === 'TEXTAREA' ? window.HTMLTextAreaElement.prototype
      : el.tagName === 'SELECT' ? window.HTMLSelectElement.prototype
      : window.HTMLInputElement.prototype;
    var desc = Object.getOwnPropertyDescriptor(proto, 'value');
    if (desc && desc.set) desc.set.call(el, String(val)); else el.value = String(val);
  }
  function fire(el, type, opts) {
    var ev;
    try { ev = new Event(type, Object.assign({ bubbles: true, cancelable: true }, opts || {})); }
    catch (e) { ev = document.createEvent('Event'); ev.initEvent(type, true, true); }
    el.dispatchEvent(ev);
  }
  function keyEvent(el, type, key) {
    var code = 0;
    if (key && key.length === 1) code = key.charCodeAt(0);
    if (key === 'Backspace') code = 8; if (key === 'Enter') code = 13; if (key === 'Tab') code = 9;
    if (key === 'Escape') code = 27; if (key === 'ArrowDown') code = 40;
    var ev;
    try {
      ev = new KeyboardEvent(type, { key: key, bubbles: true, cancelable: true, code: key === ' ' ? 'Space' : ('Key' + (key || '').toUpperCase()) });
    } catch (e) { ev = document.createEvent('Event'); ev.initEvent(type, true, true); }
    try { Object.defineProperty(ev, 'keyCode', { value: code }); } catch (e) {}
    try { Object.defineProperty(ev, 'which', { value: code }); } catch (e) {}
    try { Object.defineProperty(ev, 'charCode', { value: type === 'keypress' ? code : 0 }); } catch (e) {}
    el.dispatchEvent(ev);
    return ev;
  }
  function pointerTap(el) {
    if (!el) return null;
    var rect = null;
    try { rect = el.getBoundingClientRect(); } catch (e) {}
    var cx = rect ? rect.left + rect.width / 2 : 0;
    var cy = rect ? rect.top + rect.height / 2 : 0;
    function pev(type) {
      var ev;
      try { ev = new PointerEvent(type, { bubbles: true, cancelable: true, clientX: cx, clientY: cy, pointerId: 1, pointerType: 'mouse', isPrimary: true, button: 0, buttons: type === 'pointerup' ? 0 : 1 }); }
      catch (e) { ev = document.createEvent('Event'); ev.initEvent(type, true, true); }
      el.dispatchEvent(ev);
    }
    function mev(type) {
      var ev;
      try { ev = new MouseEvent(type, { bubbles: true, cancelable: true, clientX: cx, clientY: cy, button: 0, buttons: type === 'mouseup' ? 0 : 1 }); }
      catch (e) { ev = document.createEvent('Event'); ev.initEvent(type, true, true); }
      el.dispatchEvent(ev);
    }
    pev('pointerdown'); mev('mousedown');
    pev('pointerup'); mev('mouseup');
    el.click();
    return { x: cx, y: cy };
  }
  async function typeChar(el, ch) {
    var before = el.value;
    var kd = keyEvent(el, 'keydown', ch);
    keyEvent(el, 'keypress', ch);
    if (!kd.defaultPrevented && el.value === before) {
      var ok = false;
      try { ok = document.execCommand && document.execCommand('insertText', false, ch); } catch (e) {}
      if (!ok && el.value === before) {
        nativeSet(el, before + ch);
        fire(el, 'input', { inputType: 'insertText', data: ch });
      }
    }
    keyEvent(el, 'keyup', ch);
  }
  async function clearField(el) {
    try { el.focus(); } catch (e) {}
    try { el.select(); } catch (e) {}
    for (var i = 0; i < 14; i++) {
      keyEvent(el, 'keydown', 'Backspace');
      keyEvent(el, 'keyup', 'Backspace');
      if (el.value === '' || digits(el.value).length === 0) break;
      await sleep(12);
    }
    if (el.value !== '') { nativeSet(el, ''); fire(el, 'input'); fire(el, 'change'); }
  }
  async function typeText(el, str, digitsOnly) {
    try { el.focus(); el.scrollIntoView({ block: 'center' }); } catch (e) {}
    await clearField(el);
    var s = digitsOnly ? digits(str) : String(str);
    for (var i = 0; i < s.length; i++) { await typeChar(el, s[i]); await sleep(28); }
    fire(el, 'change');
    try { el.blur(); } catch (e) {}
    fire(el, 'blur');
  }

  /* ================= SOS's own flags (ground truth) ================= */
  function flagTexts() {
    var out = [];
    var errs = vis('div,span,p,label,small,li').filter(function (e) {
      var t = (e.textContent || '').trim();
      return t.length > 3 && t.length < 120 && e.children.length === 0 &&
        /is required|invalid|must be|please (select|enter|provide|choose)/i.test(t);
    });
    errs.forEach(function (e) {
      var t = e.textContent.trim().replace(/\s+/g, ' ');
      if (out.indexOf(t) < 0) out.push(t);
    });
    return out;
  }
  function sosFlagFor(words, el) {
    if (el && el.getAttribute && el.getAttribute('aria-invalid') === 'true') return 'aria-invalid=true';
    if (!words || !words.length) return null;
    var flags = flagTexts();
    for (var i = 0; i < flags.length; i++) {
      var name = norm(flags[i]).replace(/\s*is required.*$/, '').replace(/\(marked invalid.*$/, '').trim();
      for (var j = 0; j < words.length; j++) {
        var w = norm(words[j]);
        if (!w) continue;
        if (name === w || name.indexOf(w) === 0 || (w.length >= 5 && name.indexOf(w) >= 0)) return flags[i];
      }
    }
    return null;
  }

  /* ================= step detection BY CONTENT (v2) =================
     V1 trusted a heading counter and died at -1. V2 looks for what
     step 1 IS: its field labels and its "is Required" flags. */
  function bodyText() { return document.body ? (document.body.innerText || document.body.textContent || '') : ''; }
  function step1Markers() {
    var t = bodyText();
    var heads = vis('h1, h2, h3, h4').map(function (e) { return norm(e.textContent); });
    return {
      applicantInfoHeading: heads.some(function (h) { return h.indexOf('applicant information') >= 0; }),
      stepText: /step 1 of 10/i.test(t),
      mobileLabel: t.indexOf('Mobile Number') >= 0,
      dobLabel: t.indexOf('D.O.B') >= 0,
      flagCount: flagTexts().length
    };
  }
  function isStep1(m) {
    m = m || step1Markers();
    return (m.mobileLabel && m.dobLabel) || m.applicantInfoHeading || m.stepText || m.flagCount >= 5;
  }
  function startButton() {
    var btns = vis('button, a, input[type=button], input[type=submit]');
    for (var i = 0; i < btns.length; i++) {
      var t = norm(btns[i].textContent || btns[i].value);
      if (t.indexOf('start application') === 0) return btns[i];
    }
    return null;
  }
  function nextButton() {
    var btns = vis('button, a, input[type=button], input[type=submit]');
    for (var i = 0; i < btns.length; i++) {
      var t = norm(btns[i].textContent || btns[i].value);
      if (t === 'next step' || t === 'next') return btns[i];
    }
    return null;
  }
  function btnEnabled(b) {
    return b && !b.disabled && b.getAttribute('aria-disabled') !== 'true' && !/disabled/.test(b.className || '');
  }
  function markersLine(m) {
    return 'applicantInfoHeading=' + m.applicantInfoHeading + ' stepText("Step 1 of 10")=' + m.stepText +
      ' mobileLabel=' + m.mobileLabel + ' dobLabel=' + m.dobLabel + ' requiredFlags=' + m.flagCount;
  }

  /* ================= ng-select finder & helpers ================= */
  function ngSelectDisplay(sel) {
    if (!sel) return '(no element)';
    var val = sel.querySelector('.ng-value');
    if (val && norm(val.textContent)) return norm(val.textContent);
    var ph = sel.querySelector('.ng-placeholder');
    if (ph) return '(empty — placeholder ' + q(ph.textContent) + ')';
    return '(empty)';
  }
  function ngSelectHasValue(sel) {
    if (!sel) return false;
    var val = sel.querySelector('.ng-value');
    return !!(val && norm(val.textContent)) || /\bng-has-value\b/.test(sel.className || '');
  }
  function findNgSelect(words, idCandidates) {
    var i, el, sel;
    for (i = 0; i < (idCandidates || []).length; i++) {
      el = document.getElementById(idCandidates[i]);
      if (el) {
        sel = el.tagName === 'NG-SELECT' ? el : el.querySelector('ng-select');
        if (sel) return wrapNgSelect(sel);
      }
    }
    var lab = findLabelEl(words);
    if (lab) {
      var block = blockContaining(lab, 'ng-select', 6);
      if (block) { sel = block.querySelector('ng-select'); if (sel) return wrapNgSelect(sel); }
    }
    var hosts = all('app-form-select, ng-select');
    for (i = 0; i < hosts.length; i++) {
      sel = hosts[i].tagName === 'NG-SELECT' ? hosts[i] : hosts[i].querySelector('ng-select');
      if (!sel) continue;
      var blk = blockContaining(sel, 'label', 6);
      if (blk && matchesLabel(sel, words)) return wrapNgSelect(sel);
      if (blk) {
        var lt = labelText(sel);
        for (var j = 0; j < words.length; j++) if (lt === norm(words[j])) return wrapNgSelect(sel);
      }
    }
    return null;
  }
  function wrapNgSelect(sel) {
    return {
      sel: sel,
      host: sel.closest('app-form-select') || sel,
      container: sel.querySelector('.ng-select-container') || sel,
      input: sel.querySelector('input'),
      disabled: /\bng-select-disabled\b/.test(sel.className || '') || sel.getAttribute('aria-disabled') === 'true'
    };
  }
  function openPanel() {
    var panels = vis('.ng-dropdown-panel');
    return panels.length ? panels[0] : null;
  }
  function panelOptions() {
    var p = openPanel();
    if (!p) return [];
    return all('.ng-option', p).filter(function (e) { return (e.textContent || '').trim().length > 0; });
  }
  function findPanelOption(val) {
    var want = norm(val);
    var opts = panelOptions();
    for (var i = 0; i < opts.length; i++) if (norm(opts[i].textContent) === want) return opts[i];
    for (var j = 0; j < opts.length; j++) if (norm(opts[j].textContent).indexOf(want) === 0) return opts[j];
    return null;
  }
  async function openNgSelect(ns, how) {
    how.push('click on .ng-select-container');
    try { ns.container.scrollIntoView({ block: 'center' }); } catch (e) {}
    ns.container.click();
    await sleep(450);
    if (openPanel()) return true;
    how.push('click on the <ng-select> element itself');
    ns.sel.click();
    await sleep(450);
    if (openPanel()) return true;
    how.push('full pointer sequence on the container');
    pointerTap(ns.container);
    await sleep(450);
    return !!openPanel();
  }
  async function closePanels() {
    keyEvent(document.body, 'keydown', 'Escape');
    keyEvent(document.body, 'keyup', 'Escape');
    await sleep(250);
  }

  /* ================= report builder ================= */
  var L = [];
  function line(s) { L.push(s === undefined ? '' : String(s)); }
  function flagState(words, el) {
    var f = sosFlagFor(words, el);
    return f ? ('STILL PRESENT (' + q(f) + ')') : 'GONE';
  }
  function flagPresent(words, el) { return !!sosFlagFor(words, el); }

  /* ---------- ng-select probe: techniques (a)(b)(c) + optional (d) ng API ---------- */
  async function probeNgSelect(name, words, idCandidates, val, opts) {
    opts = opts || {};
    line('');
    line('== COMPONENT: ' + name + ' (ng-select, value attempted: ' + q(val) + ') ==');
    if (val === undefined || val === null || val === '') { line('SKIPPED: the saved application has no value for this field.'); return; }
    var ns = findNgSelect(words, idCandidates);
    if (!ns) { line('found: NO — no <ng-select> matched labels ' + JSON.stringify(words) + ' or ids ' + JSON.stringify(idCandidates)); return; }
    line('found: YES — <ng-select id=' + q(ns.sel.id || '') + ' class=' + q(ns.sel.className || '') + '>');
    line('  host: <' + ns.host.tagName.toLowerCase() + '>  filter input inside: ' + (ns.input ? ('YES (type=' + q(ns.input.getAttribute('type') || '') + ' role=' + q(ns.input.getAttribute('role') || '') + ')') : 'NO'));
    line('  disabled: ' + ns.disabled);
    line('display before: ' + q(ngSelectDisplay(ns.sel)));
    line('flag before: ' + flagState(words, ns.sel));
    if (ns.disabled) { line('widget is disabled (a dependency is unmet) — techniques not attempted.'); return; }

    /* (a) JS click to open + JS click on the .ng-option */
    var how = [];
    var opened = await openNgSelect(ns, how);
    line('technique (a) JS click to open (' + how.join(' -> ') + '): panel open=' + opened +
      (opened ? ', options rendered=' + panelOptions().length : ''));
    if (opened) {
      var opt = findPanelOption(val);
      if (!opt) {
        line('  option ' + q(val) + ': NOT among the rendered options');
      } else {
        opt.click();
        await sleep(500);
        line('  JS click on .ng-option ' + q(val) + ': display=' + q(ngSelectDisplay(ns.sel)) + ' panel still open=' + !!openPanel());
        line('  flag after 0.5s: ' + flagState(words, ns.sel));
        await sleep(1500);
        line('  display after 2s: ' + q(ngSelectDisplay(ns.sel)) + '  flag after 2s: ' + flagState(words, ns.sel));
      }
    }
    var clearedBy = null;
    if (!flagPresent(words, ns.sel)) { clearedBy = '(a)'; line('  -> flag cleared by technique (a); (b)/(c) not attempted.'); }
    await closePanels();

    /* (b) open + type into the internal filter input + Enter */
    if (clearedBy) { /* skipped — already committed by (a) */ }
    else if (!ns.input) {
      line('technique (b): NOT attempted — the widget has no internal filter <input>.');
    } else {
      how = [];
      opened = await openNgSelect(ns, how);
      line('technique (b) open + type ' + q(val) + ' into the internal filter input + Enter: panel open=' + opened);
      if (opened) {
        await typeText(ns.input, String(val), false);
        await sleep(400);
        var remaining = panelOptions();
        line('  options remaining after the filter: ' + remaining.length +
          (remaining.length && remaining.length <= 6 ? ' (' + remaining.map(function (o) { return q(o.textContent); }).join(', ') + ')' : ''));
        keyEvent(ns.input, 'keydown', 'Enter');
        keyEvent(ns.input, 'keypress', 'Enter');
        keyEvent(ns.input, 'keyup', 'Enter');
        await sleep(500);
        line('  after Enter: display=' + q(ngSelectDisplay(ns.sel)) + ' panel still open=' + !!openPanel());
        line('  flag after 0.5s: ' + flagState(words, ns.sel));
        await sleep(1500);
        line('  display after 2s: ' + q(ngSelectDisplay(ns.sel)) + '  flag after 2s: ' + flagState(words, ns.sel));
      }
    }
    if (!clearedBy && !flagPresent(words, ns.sel)) { clearedBy = '(b)'; line('  -> flag cleared by technique (b); (c) not attempted.'); }
    await closePanels();

    /* (c) full pointer sequence on the option, at real coordinates */
    if (!clearedBy) {
    how = [];
    opened = await openNgSelect(ns, how);
    line('technique (c) full pointer sequence (pointerdown/mousedown/pointerup/mouseup/click) on the option: panel open=' + opened);
    if (opened) {
      var opt2 = findPanelOption(val);
      if (!opt2 && ns.input) {
        await typeText(ns.input, String(val), false);
        await sleep(400);
        opt2 = findPanelOption(val);
        line('  option not rendered unfiltered; typed the filter first — options now: ' + panelOptions().length);
      }
      if (!opt2) {
        line('  option ' + q(val) + ': NOT FOUND for the pointer sequence');
      } else {
        try { opt2.scrollIntoView({ block: 'center' }); } catch (e) {}
        await sleep(150);
        var r = opt2.getBoundingClientRect();
        var atPoint = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
        line('  elementFromPoint at the option center: ' + (atPoint ? ('<' + atPoint.tagName.toLowerCase() + ' class=' + q(atPoint.className || '') + '>') : 'null') +
          ' — is the option or inside it: ' + !!(atPoint && (atPoint === opt2 || opt2.contains(atPoint) || atPoint.contains(opt2))));
        pointerTap(opt2);
        await sleep(500);
        line('  after the pointer sequence: display=' + q(ngSelectDisplay(ns.sel)) + ' panel still open=' + !!openPanel());
        line('  flag after 0.5s: ' + flagState(words, ns.sel));
        await sleep(1500);
        line('  display after 2s: ' + q(ngSelectDisplay(ns.sel)) + '  flag after 2s: ' + flagState(words, ns.sel));
      }
    }
    if (!flagPresent(words, ns.sel)) { clearedBy = '(c)'; line('  -> flag cleared by technique (c).'); }
    await closePanels();
    }

    /* (d) Angular dev-mode API — observation only; runs even when a
       previous technique already committed, because the task asks what
       window.ng exposes, independent of the commit outcome. */
    if (!opts.ngApi) return;
    line('technique (d) Angular window.ng API:');
    line('  typeof window.ng: ' + (typeof window.ng));
    if (typeof window.ng === 'undefined' || !window.ng || typeof window.ng.getComponent !== 'function') {
      line('  window.ng.getComponent: NOT available (production build or dev hooks stripped) — technique not attempted.');
      return;
    }
    var targets = [['the <ng-select>', ns.sel], ['its <app-form-select> host', ns.host]];
    for (var ti = 0; ti < targets.length; ti++) {
      try {
        var comp = window.ng.getComponent(targets[ti][1]);
        if (!comp) { line('  ng.getComponent(' + targets[ti][0] + '): returned ' + comp); continue; }
        var keys = [];
        try { keys = Object.getOwnPropertyNames(comp).slice(0, 50); } catch (e) {}
        var protoKeys = [];
        try { var pr = Object.getPrototypeOf(comp); if (pr) protoKeys = Object.getOwnPropertyNames(pr).slice(0, 50); } catch (e) {}
        line('  ng.getComponent(' + targets[ti][0] + '): OK — constructor=' +
          q(comp.constructor && comp.constructor.name || '') + ' own keys: ' + keys.join(', '));
        line('    prototype keys: ' + protoKeys.join(', '));
        var interesting = ['formControl', 'control', 'ngControl', 'formControlName', 'value', 'selectedItems', 'itemsList', 'onChange', 'writeValue', 'registerOnChange']
          .filter(function (k) { try { return k in comp; } catch (e) { return false; } });
        line('    form/value-related members present: ' + (interesting.length ? interesting.join(', ') : '(none of the probed names)'));
      } catch (e) {
        line('  ng.getComponent(' + targets[ti][0] + '): THREW: ' + (e && e.message ? e.message : String(e)));
      }
    }
    line('  (observation only — the probe does not write through the API in this pass)');
  }

  /* ---------- State: long-list ng-select, filter-first probe ---------- */
  async function probeNgSelectState(val) {
    var name = 'State', words = ['state'], idCandidates = ['selectstate', 'selectState', 'state'];
    line('');
    line('== COMPONENT: State (ng-select, LONG list, value attempted: ' + q(val) + ') ==');
    if (val === undefined || val === null || val === '') { line('SKIPPED: the saved application has no value for this field.'); return; }
    var ns = findNgSelect(words, idCandidates);
    if (!ns) { line('found: NO — no <ng-select> matched State'); return; }
    line('found: YES — <ng-select id=' + q(ns.sel.id || '') + ' class=' + q(ns.sel.className || '') + '> disabled=' + ns.disabled);
    line('display before: ' + q(ngSelectDisplay(ns.sel)));
    line('flag before: ' + flagState(words, ns.sel));
    var how = [];
    var opened = await openNgSelect(ns, how);
    line('open (' + how.join(' -> ') + '): panel open=' + opened + ', options rendered before filtering=' + panelOptions().length);
    if (!opened) { line('the panel never opened — filter/click not attempted.'); return; }
    if (ns.input) {
      await typeText(ns.input, String(val), false);
      await sleep(400);
      var rem = panelOptions();
      line('typed ' + q(val) + ' into the filter: options remaining=' + rem.length +
        (rem.length && rem.length <= 6 ? ' (' + rem.map(function (o) { return q(o.textContent); }).join(', ') + ')' : ''));
    } else {
      line('no internal filter input — cannot filter the long list.');
    }
    var opt = findPanelOption(val);
    if (!opt) { line('option ' + q(val) + ': NOT FOUND after filtering'); await closePanels(); return; }
    opt.click();
    await sleep(500);
    line('JS click on the option: display=' + q(ngSelectDisplay(ns.sel)) + ' panel still open=' + !!openPanel());
    line('flag after 0.5s: ' + flagState(words, ns.sel));
    if (flagPresent(words, ns.sel)) {
      how = [];
      var reopened = await openNgSelect(ns, how);
      var opt2 = reopened ? findPanelOption(val) : null;
      if (!opt2 && reopened && ns.input) {
        await typeText(ns.input, String(val), false);
        await sleep(400);
        opt2 = findPanelOption(val);
      }
      if (opt2) {
        pointerTap(opt2);
        await sleep(500);
        line('full pointer sequence on the option (re-opened): display=' + q(ngSelectDisplay(ns.sel)));
        line('flag after 0.5s: ' + flagState(words, ns.sel));
      } else {
        line('pointer-sequence retry: the option could not be rendered again (panel open=' + reopened + ')');
      }
    }
    await sleep(1500);
    line('display after 2s: ' + q(ngSelectDisplay(ns.sel)) + '  flag after 2s: ' + flagState(words, ns.sel));
    await closePanels();
  }

  /* ---------- D.O.B: NgbDatepicker probe ---------- */
  function findDob() {
    var inputs = all('input').filter(function (e) {
      return ['checkbox', 'radio', 'file', 'hidden', 'submit', 'button'].indexOf(e.type) < 0;
    });
    var byPh = inputs.filter(function (e) { return norm(e.getAttribute('placeholder')).indexOf('mm/dd/yyyy') >= 0; });
    var words = ['d.o.b', 'date of birth', 'dob'];
    var pick = null;
    for (var i = 0; i < byPh.length && !pick; i++) if (matchesLabel(byPh[i], words)) pick = byPh[i];
    if (!pick && byPh.length === 1) pick = byPh[0];
    if (!pick) pick = findByLabel(words);
    if (!pick) return null;
    var block = blockContaining(pick, 'button', 5) || pick.parentElement;
    var btns = block ? all('button', block).filter(function (b) { return b !== pick; }) : [];
    return { input: pick, toggle: btns[0] || null, block: block };
  }
  function dobPopup() {
    var pops = vis('ngb-datepicker, .ngb-dp, [ngbdatepicker], .ngb-dp-body, .dropdown-menu').filter(function (e) {
      return (e.className && String(e.className).indexOf('ngb-dp') >= 0) || e.tagName === 'NGB-DATEPICKER' ||
        !!e.querySelector('[ngbdatepickerdayview], .ngb-dp-day, .ngb-dp-month');
    });
    return pops.length ? pops[0] : null;
  }
  async function probeDob(val) {
    var name = 'D.O.B', words = ['d.o.b', 'date of birth', 'dob'];
    line('');
    line('== COMPONENT: D.O.B (NgbDatepicker, value attempted: ' + q(val) + ') ==');
    if (val === undefined || val === null || val === '') { line('SKIPPED: the saved application has no value for this field.'); return; }
    var f = findDob();
    if (!f) { line('found: NO — no date input matched (placeholder mm/dd/yyyy or D.O.B label)'); return; }
    var el = f.input;
    line('found: YES — <input type=' + q(el.getAttribute('type') || '') + ' placeholder=' + q(el.getAttribute('placeholder') || '') +
      '> label=' + q(labelText(el)) + ' ngbDatepicker attr=' + (el.hasAttribute('ngbdatepicker') ? 'present' : 'absent') +
      ' calendar toggle button in the block: ' + (f.toggle ? ('YES (class=' + q(f.toggle.className || '') + ' text=' + q(f.toggle.textContent) + ')') : 'NO'));
    line('value before: ' + q(el.value));
    line('flag before: ' + flagState(words, el));

    /* (a) full-event typing + blur */
    await typeText(el, String(val), false);
    line('technique (a) typing with the full event sequence + blur:');
    line('  value immediately: ' + q(el.value));
    await sleep(2000);
    line('  value after 2s: ' + q(el.value) + '  flag after 2s: ' + flagState(words, el));
    if (!flagPresent(words, el)) { line('  -> flag cleared by technique (a); later techniques not attempted.'); return; }

    /* (b) native setter + input/change/blur */
    try { el.focus(); } catch (e) {}
    nativeSet(el, String(val));
    fire(el, 'input', { inputType: 'insertText', data: String(val) });
    fire(el, 'change');
    try { el.blur(); } catch (e) {}
    fire(el, 'blur');
    line('technique (b) native setter + input/change/blur:');
    line('  value immediately: ' + q(el.value));
    await sleep(2000);
    line('  value after 2s: ' + q(el.value) + '  flag after 2s: ' + flagState(words, el));
    if (!flagPresent(words, el)) { line('  -> flag cleared by technique (b); later techniques not attempted.'); return; }

    /* (c) open the popup and click the day cell: March 14, 1988 */
    line('technique (c) calendar popup — navigate to March 1988 and click day 14:');
    if (!f.toggle) { line('  no toggle button found in the block — not attempted.'); return; }
    f.toggle.click();
    await sleep(600);
    var pop = dobPopup();
    if (!pop) { pointerTap(f.toggle); await sleep(600); pop = dobPopup(); }
    if (!pop) { line('  the popup did NOT open (no ngb-datepicker element became visible).'); return; }
    line('  popup open: <' + pop.tagName.toLowerCase() + ' class=' + q(pop.className || '') + '>');
    var sels = all('select', pop);
    line('  selects inside the popup: ' + sels.length +
      sels.map(function (s) { return ' [class=' + q(s.className || '') + ' options=' + s.options.length + ' current=' + q(s.options[s.selectedIndex] ? s.options[s.selectedIndex].textContent : '') + ']'; }).join(''));
    var monthSel = null, yearSel = null;
    sels.forEach(function (s) {
      var texts = Array.prototype.map.call(s.options, function (o) { return o.textContent.trim(); });
      if (!yearSel && texts.some(function (t) { return t === '1988'; })) yearSel = s;
      else if (!monthSel && (texts.some(function (t) { return /^jan/i.test(t); }) || (s.options.length >= 12 && s.options.length <= 13))) monthSel = s;
    });
    async function setNav(sel, value, what) {
      if (!sel) { line('  ' + what + ' selector: NOT present in the popup'); return; }
      var has = Array.prototype.some.call(sel.options, function (o) { return o.value === value || o.textContent.trim() === value; });
      if (!has) { line('  ' + what + ' selector: value ' + q(value) + ' is NOT among its ' + sel.options.length + ' options'); return; }
      nativeSet(sel, value);
      fire(sel, 'change');
      await sleep(500);
      var cur = sel.options[sel.selectedIndex];
      line('  ' + what + ' selector set to ' + q(value) + ' -> now shows ' + q(cur ? cur.textContent : ''));
    }
    await setNav(yearSel, '1988', 'year');
    await setNav(monthSel, '3', 'month');
    pop = dobPopup() || pop;
    var cells = all('[ngbdatepickerdayview], .ngb-dp-day > div, .ngb-dp-day', pop).filter(function (e) {
      if (norm(e.textContent) !== '14') return false;
      var day = e.closest('.ngb-dp-day') || e;
      var cls = String(day.className || '') + ' ' + String(e.className || '');
      return !/disabled|text-muted|outside|ngb-dp-outside/i.test(cls) && e.getAttribute('aria-disabled') !== 'true';
    });
    line('  day-14 cells found (in-month, enabled): ' + cells.length);
    if (!cells.length) { line('  cannot click day 14 — navigation state not reached.'); return; }
    var cell = cells[0];
    cell.click();
    await sleep(500);
    line('  JS click on the day cell: input value=' + q(el.value) + ' popup still open=' + !!dobPopup());
    line('  flag after 0.5s: ' + flagState(words, el));
    if (String(el.value) === '' || flagPresent(words, el)) {
      pointerTap(cell);
      await sleep(500);
      line('  (c-suppl) full pointer sequence on the same cell: input value=' + q(el.value) + ' flag=' + flagState(words, el));
    }
    await sleep(1500);
    line('  value after 2s: ' + q(el.value) + '  flag after 2s: ' + flagState(words, el));
    keyEvent(el, 'keydown', 'Escape');
  }

  /* ---------- Address: plain input, execCommand vs setter ---------- */
  async function probeAddress(val) {
    var words = ['address'];
    line('');
    line('== COMPONENT: Address (plain input, value attempted: ' + q(val) + ') ==');
    line('reference point: on step 0 of this same form, execCommand(insertText) returned true AND the values committed.');
    if (val === undefined || val === null || val === '') { line('SKIPPED: the saved application has no value for this field.'); return; }
    var el = findByLabel(words);
    if (!el) { line('found: NO — no input matched the Address label'); return; }
    line('found: YES — <' + el.tagName.toLowerCase() + ' type=' + q(el.getAttribute('type') || '') + '> label=' + q(labelText(el)));
    line('value before: ' + q(el.value) + '  flag before: ' + flagState(words, el));
    /* (a) execCommand insertText */
    var insRet = 'n/a', focusLanded = false;
    try { el.scrollIntoView({ block: 'center' }); el.focus(); } catch (e) {}
    focusLanded = (document.activeElement === el);
    try { el.select(); } catch (e) {}
    try { insRet = String(!!(document.execCommand && document.execCommand('insertText', false, String(val)))); }
    catch (e) { insRet = 'THREW: ' + (e && e.message); }
    fire(el, 'change');
    line('technique (a) focus + select + execCommand(insertText): focus landed=' + focusLanded + ' execCommand returned=' + insRet);
    line('  value immediately: ' + q(el.value));
    await sleep(2000);
    line('  value after 2s: ' + q(el.value) + '  flag after 2s: ' + flagState(words, el));
    if (!flagPresent(words, el)) { line('  -> flag cleared by technique (a); (b) not attempted.'); return; }
    /* (b) native setter + input/change */
    nativeSet(el, String(val));
    fire(el, 'input', { inputType: 'insertText', data: String(val) });
    fire(el, 'change');
    line('technique (b) native setter + input/change:');
    line('  value immediately: ' + q(el.value));
    await sleep(2000);
    line('  value after 2s: ' + q(el.value) + '  flag after 2s: ' + flagState(words, el));
  }

  /* ---------- Mobile: masked tel input, digit-by-digit typing ---------- */
  async function probeMobile(val) {
    var words = ['mobile number', 'mobile'];
    line('');
    line('== COMPONENT: Mobile Number (masked tel input, value attempted: ' + q(val) + ') ==');
    if (val === undefined || val === null || val === '') { line('SKIPPED: the saved application has no value for this field.'); return; }
    var el = findByLabel(words);
    if (!el) {
      var tels = vis('input[type=tel]');
      if (tels.length) el = tels[0];
    }
    if (!el) { line('found: NO — no input matched Mobile Number and no visible input[type=tel]'); return; }
    line('found: YES — <input type=' + q(el.getAttribute('type') || '') + '> label=' + q(labelText(el)) +
      ' placeholder=' + q(el.getAttribute('placeholder') || '') + ' inputmode=' + q(el.getAttribute('inputmode') || ''));
    var block = el.closest('div,td,li,section,fieldset');
    var countryNs = block ? findNgSelectInBlock(block) : null;
    if (countryNs) line('country selector in the phone block: <ng-select id=' + q(countryNs.sel.id || '') + '> display=' + q(ngSelectDisplay(countryNs.sel)));
    else if (block) {
      var sels = all('select', block);
      line('country selector in the phone block: ' + (sels.length ? ('<select> with ' + sels[0].options.length + ' options') : 'none found'));
    }
    line('value before: ' + q(el.value) + '  flag before: ' + flagState(words, el));
    try { el.scrollIntoView({ block: 'center' }); el.focus(); } catch (e) {}
    await clearField(el);
    var ds = digits(val);
    line('typing ' + ds.length + ' digits one by one (keydown/keypress/insert/keyup per digit):');
    for (var i = 0; i < ds.length; i++) { await typeChar(el, ds[i]); await sleep(30); }
    fire(el, 'change');
    try { el.blur(); } catch (e) {}
    fire(el, 'blur');
    line('  resulting value (with the mask applied): ' + q(el.value));
    line('  flag after 0.5s: ' + flagState(words, el));
    await sleep(1500);
    line('  value after 2s: ' + q(el.value) + '  flag after 2s: ' + flagState(words, el));
  }
  function findNgSelectInBlock(block) {
    var sel = block.querySelector('ng-select');
    return sel ? wrapNgSelect(sel) : null;
  }

  /* ---------- radios: (a) input click (b) label click (c) pointer sequence ---------- */
  function optionLabelText(input) {
    var t = '';
    if (input.id) { var lb = document.querySelector('label[for="' + CSS.escape(input.id) + '"]'); if (lb) t = lb.textContent; }
    if (!t) { var p = input.closest('label'); if (p) t = p.textContent; }
    if (!t) { var n = input.parentElement; if (n) t = n.textContent; }
    return norm(t);
  }
  function findRadioGroup(questionWords) {
    var heads = vis('label,span,p,div,legend,h4,h5').filter(function (e) {
      var t = norm(e.textContent);
      if (t.length > 700) return false;
      return questionWords.some(function (w) { return t.indexOf(norm(w)) >= 0; });
    });
    heads.sort(function (a, b) { return a.textContent.length - b.textContent.length; });
    for (var h = 0; h < heads.length; h++) {
      var scope = heads[h];
      for (var up = 0; up < 6 && scope; up++) {
        var inputs = all('input[type=radio]', scope);
        var visInputs = inputs.filter(visible);
        var use = visInputs.length ? visInputs : inputs;
        if (use.length) return { scope: scope, options: use };
        scope = scope.parentElement;
      }
    }
    return null;
  }
  async function probeRadio(name, questionWords, val) {
    line('');
    line('== COMPONENT: ' + name + ' (radio group, value attempted: ' + q(val) + ') ==');
    if (val === undefined || val === null || val === '') { line('SKIPPED: the saved application has no value for this field.'); return; }
    var grp = findRadioGroup(questionWords);
    if (!grp) { line('found: NO — no radio group matched question ' + JSON.stringify(questionWords)); return; }
    var labels = grp.options.map(function (i) { return optionLabelText(i); });
    line('found: YES — ' + grp.options.length + ' radio options: ' + labels.map(q).join(', '));
    line('flag before: ' + flagState(questionWords, grp.options[0]));
    var target = null;
    for (var i = 0; i < grp.options.length; i++) if (optionLabelText(grp.options[i]) === norm(val)) target = grp.options[i];
    if (!target) { line('option ' + q(val) + ': NOT among the radio options'); return; }
    var label = null;
    if (target.id) label = document.querySelector('label[for="' + CSS.escape(target.id) + '"]');
    if (!label) label = target.closest('label');
    try { target.scrollIntoView({ block: 'center' }); } catch (e) {}

    /* (a) JS click on the input itself */
    target.click();
    await sleep(500);
    line('technique (a) JS click on the <input type=radio>: checked=' + target.checked + ' flag after 0.5s: ' + flagState(questionWords, target));
    if (target.checked && !flagPresent(questionWords, target)) {
      await sleep(1500);
      line('  checked after 2s: ' + target.checked + '  flag after 2s: ' + flagState(questionWords, target));
      line('  -> committed by technique (a); later techniques not attempted.');
      return;
    }
    /* (b) JS click on its label */
    if (label) {
      label.click();
      await sleep(500);
      line('technique (b) JS click on the <label>: checked=' + target.checked + ' flag after 0.5s: ' + flagState(questionWords, target));
    } else {
      line('technique (b): no <label> is associated with this input — not attempted.');
    }
    if (target.checked && !flagPresent(questionWords, target)) {
      await sleep(1500);
      line('  checked after 2s: ' + target.checked + '  flag after 2s: ' + flagState(questionWords, target));
      line('  -> committed by technique (b); (c) not attempted.');
      return;
    }
    /* (c) full pointer sequence on the label (or the input) */
    pointerTap(label || target);
    await sleep(500);
    line('technique (c) full pointer sequence on the ' + (label ? '<label>' : '<input>') + ': checked=' + target.checked + ' flag after 0.5s: ' + flagState(questionWords, target));
    await sleep(1500);
    line('  checked after 2s: ' + target.checked + '  flag after 2s: ' + flagState(questionWords, target));
  }

  /* ---------- Zip: compact plain-text probe ---------- */
  async function probeZip(val) {
    var words = ['zip code', 'zip'];
    line('');
    line('== COMPONENT: Zip Code (plain input, value attempted: ' + q(val) + ') ==');
    if (val === undefined || val === null || val === '') { line('SKIPPED: the saved application has no value for this field.'); return; }
    var el = findByLabel(words);
    if (!el) { line('found: NO — no input matched the Zip Code label'); return; }
    line('found: YES — <input type=' + q(el.getAttribute('type') || '') + '> label=' + q(labelText(el)));
    line('value before: ' + q(el.value) + '  flag before: ' + flagState(words, el));
    var insRet = 'n/a';
    try { el.focus(); el.select(); } catch (e) {}
    try { insRet = String(!!(document.execCommand && document.execCommand('insertText', false, String(val)))); } catch (e) { insRet = 'THREW'; }
    fire(el, 'change');
    line('technique (a) execCommand(insertText) returned=' + insRet + ': value=' + q(el.value));
    await sleep(2000);
    line('  value after 2s: ' + q(el.value) + '  flag after 2s: ' + flagState(words, el));
    if (flagPresent(words, el)) {
      nativeSet(el, String(val));
      fire(el, 'input', { inputType: 'insertText', data: String(val) });
      fire(el, 'change');
      line('technique (b) native setter + input/change: value=' + q(el.value));
      await sleep(2000);
      line('  value after 2s: ' + q(el.value) + '  flag after 2s: ' + flagState(words, el));
    }
  }

  /* ================= main ================= */
  async function run() {
    var startedAt = new Date();
    line('SOS DIAGNOSTIC REPORT — Capitol Security v1.4.2-diag');
    line('PASS ' + PASS + (PASS === 'A' ? ' — HIDDEN WebView (production configuration)' : ' — VISIBLE full-screen WebView'));
    line('Started: ' + startedAt.toISOString());
    line('Target: https://my.securityonlinesolutions.com#/employmentApplication/6ef6ec2d6b315206254897a74ab8374a77');
    line('The probe fills step 1 ONLY. It never presses Next on step 1 and never presses Save. Nothing is submitted.');
    line('Step detection is BY CONTENT (field labels / "is Required" flags), never by a step counter.');
    try {
      /* ---- environment ---- */
      line('');
      line('== ENVIRONMENT ==');
      line('userAgent: ' + navigator.userAgent);
      line('window.innerWidth x innerHeight: ' + window.innerWidth + ' x ' + window.innerHeight);
      line('screen.width x screen.height: ' + (window.screen ? window.screen.width + ' x ' + window.screen.height : 'n/a'));
      line('document.hasFocus(): ' + document.hasFocus());
      line('document.visibilityState: ' + document.visibilityState);
      var probeEv = new Event('capdiag-probe');
      line('synthetic event isTrusted: ' + probeEv.isTrusted);
      line('document.execCommand available: ' + (typeof document.execCommand === 'function'));
      line('typeof window.ng: ' + (typeof window.ng));
      if (typeof window.ng !== 'undefined' && window.ng) {
        var ngKeys = [];
        try { ngKeys = Object.getOwnPropertyNames(window.ng).slice(0, 30); } catch (e) {}
        line('window.ng keys: ' + ngKeys.join(', '));
        line('typeof window.ng.getComponent: ' + (typeof window.ng.getComponent));
      }

      /* ---- page load / arrival screen, by content ---- */
      note('Pass ' + PASS + ': waiting for the SOS form…');
      var arrival = await waitFor(function () {
        if (isStep1()) return 'step1';
        if (startButton() && findByLabel(['first name'])) return 'step0';
        return null;
      }, 30000, 300);
      line('');
      line('== PAGE LOAD ==');
      line('final URL: ' + location.href);
      line('document.title: ' + q(document.title));
      line('form elements: inputs=' + all('input').length + ' selects=' + all('select').length +
        ' textareas=' + all('textarea').length + ' radios=' + all('input[type=radio]').length +
        ' checkboxes=' + all('input[type=checkbox]').length + ' file inputs=' + all('input[type=file]').length +
        ' ng-selects=' + all('ng-select').length + ' app-form-selects=' + all('app-form-select').length);
      line('arrival screen detected BY CONTENT: ' + (arrival === null ? 'UNKNOWN (neither step 0 nor step 1 markers within 30s)' : arrival));
      line('markers on arrival: ' + markersLine(step1Markers()));
      if (arrival === null) {
        line('SCREEN TEXT (first 1500 chars of innerText):');
        line(trunc(bodyText().replace(/\s+\n/g, '\n'), 1500));
        finish(startedAt);
        return;
      }

      /* ---- step 0 passage (needed to reach step 1; NOT a submission) ---- */
      if (arrival === 'step0') {
        line('');
        line('== STEP 0 PASSAGE (names/email + Start, to reach step 1) ==');
        var fn = findByLabel(['first name']);
        var ln = findByLabel(['last name']);
        var em = findByLabel(['email']);
        async function s0(el, val, nm) {
          if (!el) { line(nm + ': element NOT found'); return; }
          if (el.disabled || el.readOnly) { line(nm + ': locked (disabled/readOnly), page value=' + q(el.value)); return; }
          var want = String(val || '');
          try { el.scrollIntoView({ block: 'center' }); el.focus(); } catch (e) {}
          try { el.select(); } catch (e) {}
          var ins = false;
          try { ins = !!(document.execCommand && document.execCommand('insertText', false, want)); } catch (e) {}
          await sleep(300);
          line(nm + ': execCommand(insertText) returned ' + ins + ' -> value read back ' + q(el.value));
          if (el.value !== want) {
            await typeText(el, want, false);
            await sleep(200);
            line(nm + ': after char-by-char typing -> value read back ' + q(el.value));
          }
          if (el.value !== want) {
            nativeSet(el, want);
            fire(el, 'input', { inputType: 'insertText', data: want });
            fire(el, 'change');
            await sleep(200);
            line(nm + ': after native setter (last resort) -> value read back ' + q(el.value));
          }
        }
        await s0(fn, D.firstName, 'First Name');
        await s0(ln, D.lastName, 'Last Name');
        await s0(em, D.primaryEmail || D.email, 'Email');
        var boxes = vis('input[type=checkbox]');
        var checkedCount = 0;
        for (var b = 0; b < boxes.length; b++) {
          if (!boxes[b].checked) {
            var bl = boxes[b].closest('label');
            (bl || boxes[b]).click();
            if (!boxes[b].checked) boxes[b].click();
          }
          if (boxes[b].checked) checkedCount++;
        }
        line('terms checkboxes: ' + boxes.length + ' found, ' + checkedCount + ' checked');
        var startBtn = startButton();
        if (!startBtn) { line('Start button on step 0: NOT found — cannot reach step 1'); finish(startedAt); return; }
        line('Start button: ' + q(startBtn.textContent || startBtn.value) + ' enabled=' + btnEnabled(startBtn));
        startBtn.click();
        /* v2: poll CONTENT for up to 20 s — the v1 counter died here. */
        var reached = await waitFor(function () { return isStep1() ? true : null; }, 20000, 250);
        line('');
        line('== STEP 0 -> STEP 1 TRANSITION (content detection, 20s poll) ==');
        line('markers after Start: ' + markersLine(step1Markers()));
        line('reached step 1: ' + (reached ? 'YES' : 'NO'));
        if (!reached) {
          line('STEP 1 DID NOT APPEAR. The screen that IS showing, as visible text (first 1500 chars of innerText):');
          line(trunc(bodyText().replace(/\s+\n/g, '\n'), 1500));
          finish(startedAt);
          return;
        }
      }

      /* ---- component dump (architecture evidence) ---- */
      await sleep(800);
      line('');
      line('== COMPONENT DUMP ==');
      var gNs = findNgSelect(['gender'], ['selectgender', 'selectGender', 'gender']);
      if (gNs) {
        line('Gender combo: <ng-select> class list: ' + q(gNs.sel.className || ''));
        line('Gender combo: container class list: ' + q(gNs.container.className || ''));
        line('Gender <ng-select> outerHTML (trimmed):');
        line(trunc(gNs.sel.outerHTML || '', 800));
      } else {
        line('Gender combo: no <ng-select> found for the dump.');
      }
      var dobF = findDob();
      if (dobF) {
        line('D.O.B <input> outerHTML (trimmed):');
        line(trunc(dobF.input.outerHTML || '', 500));
      } else {
        line('D.O.B: no date input found for the dump.');
      }
      line('typeof window.ng (repeated for the dump): ' + (typeof window.ng));

      /* ---- step 1: flags on arrival ---- */
      var initial = flagTexts();
      line('');
      line('== STEP 1 — FLAGS ON ARRIVAL (' + initial.length + ') ==');
      if (initial.length) initial.forEach(function (f) { line('  - ' + f); });
      else line('  (none visible)');

      /* ---- the components, in the page's visual order ---- */
      note('Pass ' + PASS + ': probing Mobile Number…');
      await probeMobile(D.mobile);
      note('Pass ' + PASS + ': probing D.O.B…');
      await probeDob(D.dob);
      note('Pass ' + PASS + ': probing Gender…');
      await probeNgSelect('Gender', ['gender'], ['selectgender', 'selectGender', 'gender'], D.gender, { ngApi: true });
      note('Pass ' + PASS + ': probing Ethnicity…');
      await probeNgSelect('Ethnicity', ['ethnicity'], ['selectethnicity', 'selectEthnicity', 'ethnicity'], D.ethnicity, {});
      note('Pass ' + PASS + ': probing Address…');
      await probeAddress(D.address);
      note('Pass ' + PASS + ': probing State…');
      await probeNgSelectState(D.state);
      await sleep(1200); /* City/County lists populate after a real State pick */
      note('Pass ' + PASS + ': probing City…');
      await probeNgSelect('City', ['city'], ['selectcity', 'selectCity', 'city'], D.city, {});
      note('Pass ' + PASS + ': probing County…');
      await probeNgSelect('County', ['county'], ['selectcounty', 'selectCounty', 'county'], D.county, {});
      note('Pass ' + PASS + ': probing Zip Code…');
      await probeZip(D.zip);
      note('Pass ' + PASS + ': probing U.S. Citizen…');
      await probeRadio('U.S. Citizen', ['u.s. citizen', 'us citizen', 'citizen'], D.citizen);
      note('Pass ' + PASS + ': probing U.S. Veteran…');
      await probeRadio('U.S. Veteran', ['veteran'], D.veteran);

      /* ---- final state ---- */
      await sleep(600);
      var finalFlags = flagTexts();
      line('');
      line('== FINAL STATE OF PASS ' + PASS + ' ==');
      line('"is Required" flags still visible (' + finalFlags.length + '):');
      if (finalFlags.length) finalFlags.forEach(function (f) { line('  - ' + f); });
      else line('  (none — SOS flags nothing on step 1 after the probe)');
      var invalids = all('[aria-invalid="true"]').filter(visible);
      line('aria-invalid="true" fields (' + invalids.length + '):');
      invalids.forEach(function (el) { line('  - <' + el.tagName.toLowerCase() + '> label=' + q(labelText(el))); });
      var nb = nextButton();
      line('Next Step button: ' + (nb ? ('present, enabled=' + btnEnabled(nb) + ' (the probe does NOT press it)') : 'NOT found'));
      line('still on step 1 by content at end: ' + isStep1() + ' (' + markersLine(step1Markers()) + ')');
      line('document.hasFocus() at end: ' + document.hasFocus());
      finish(startedAt);
    } catch (e) {
      line('');
      line('PROBE CRASHED: ' + (e && e.message ? e.message : String(e)));
      finish(startedAt);
    }
  }
  function finish(startedAt) {
    line('');
    line('== PAGE ERRORS CAPTURED AFTER PROBE START (' + consoleErrors.length + ') ==');
    if (consoleErrors.length) consoleErrors.forEach(function (e) { line('  - ' + e); });
    else line('  (none captured — errors before the probe was injected are not visible to it)');
    line('');
    line('Pass ' + PASS + ' finished: ' + new Date().toISOString() +
      ' (elapsed ' + Math.round((Date.now() - startedAt.getTime()) / 1000) + 's)');
    line('Reminder: this probe never pressed Next on step 1 and never pressed Save. Nothing was submitted to SOS.');
    post({ type: 'report', text: L.join('\n') });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', run);
  else run();
})();
