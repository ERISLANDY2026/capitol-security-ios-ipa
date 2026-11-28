/* Capitol Security — SOS DIAGNOSTIC probe (v1.4.1-diag).
   Injected by the native shell (SOSDiagnosticRunner) into the REAL SOS
   employment application page, once per pass:
     Pass A — the production HIDDEN WebView configuration.
     Pass B — a VISIBLE full-screen WebView.
   The probe works ONLY on step 1 of the form. It NEVER presses "Next
   Step" on step 1 and NEVER presses Save: nothing is submitted. Its
   single job is EVIDENCE: for each of the eleven required step-1
   fields it tries the known write techniques one by one and records,
   with data, what the page does with each — value read back instantly
   and after 2 s (does the framework revert it?), and whether SOS's
   own "… is Required" flag for the field disappears or stays.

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
    if (!el) return;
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

  /* ================= page structure helpers ================= */
  function currentStep() {
    var heads = vis('h1, h2, h3, h4').filter(function (e) { return e.textContent.trim().length < 90; });
    for (var i = 0; i < heads.length; i++) {
      var t = norm(heads[i].textContent);
      if (t.indexOf('acknowledgement') >= 0 || t.indexOf('acknowledgment') >= 0) return 9;
      if (t === 'others') return 8;
      if (t.indexOf('skills') >= 0) return 7;
      if (t.indexOf('education') >= 0) return 6;
      if (t.indexOf('personal reference') >= 0 || t.indexOf('employment history') >= 0) return 5;
      if (t.indexOf('credentials') >= 0) return 3;
      if (t.indexOf('emergency contact') >= 0) return 2;
      if (t.indexOf('applicant information') >= 0) return 1;
      if (t === 'information') return 4;
      if (t.indexOf('employment application') >= 0) return 0;
    }
    return -1;
  }
  function nextButton() {
    var btns = vis('button, a, input[type=button], input[type=submit]');
    for (var i = 0; i < btns.length; i++) {
      var t = norm(btns[i].textContent || btns[i].value);
      if (t === 'next step' || t === 'next' || t.indexOf('start application') === 0) return btns[i];
    }
    return null;
  }
  function btnEnabled(b) {
    return b && !b.disabled && b.getAttribute('aria-disabled') !== 'true' && !/disabled/.test(b.className || '');
  }

  /* ================= combos (mirrors of the engine's) ================= */
  function comboControl(words, root) {
    var sels = vis('select', root || document);
    for (var i = 0; i < sels.length; i++) if (matchesLabel(sels[i], words)) return { kind: 'select', el: sels[i] };
    var inputs = textInputs(root || document);
    for (var j = 0; j < inputs.length; j++) {
      var ph = norm(inputs[j].getAttribute('placeholder'));
      if (matchesLabel(inputs[j], words) && (ph.indexOf('select') === 0 || inputs[j].readOnly || inputs[j].getAttribute('role') === 'combobox')) {
        return { kind: 'input', el: inputs[j] };
      }
    }
    var labels = vis('label,span,div,p', root || document).filter(function (e) {
      return e.children.length <= 2 && norm(e.textContent).length < 60 &&
        words.some(function (w) { return norm(e.textContent) === norm(w) || norm(e.textContent).indexOf(norm(w)) === 0; });
    });
    for (var k = 0; k < labels.length; k++) {
      var block = labels[k].closest('div,section,li,td') || labels[k].parentElement;
      if (!block) continue;
      var clickables = vis('div,button,span,a', block).filter(function (e) {
        var t = norm(e.textContent);
        return t.indexOf('select') === 0 && t.length < 60;
      });
      if (clickables.length) {
        function depth(e) { var d = 0; while (e.parentElement) { d++; e = e.parentElement; } return d; }
        clickables.sort(function (a, b) {
          return (a.textContent.length - b.textContent.length) || (depth(b) - depth(a));
        });
        return { kind: 'div', el: clickables[0] };
      }
      var anyInput = textInputs(block)[0];
      if (anyInput) return { kind: 'input', el: anyInput };
    }
    return null;
  }
  function comboDisplayValue(ctrl) {
    if (!ctrl) return '';
    if (ctrl.kind === 'select') {
      var o = ctrl.el.options[ctrl.el.selectedIndex];
      return o ? norm(o.textContent) : '';
    }
    if (ctrl.kind === 'input') return norm(ctrl.el.value);
    return norm(ctrl.el.textContent);
  }
  function optionElements() {
    var seen = [];
    var cands = vis('li, [role=option], .ng-option, .dropdown-item, option');
    cands.forEach(function (e) {
      if (seen.indexOf(e) < 0 && (e.textContent || '').trim().length > 0 && (e.textContent || '').length < 120) seen.push(e);
    });
    return seen;
  }
  function findOptionElement(val) {
    var want = norm(val);
    var cands = optionElements();
    var best = null;
    for (var i = 0; i < cands.length; i++) {
      if (norm(cands[i].textContent) === want) {
        if (!best || cands[i].textContent.length < best.textContent.length) best = cands[i];
      }
    }
    if (best) return best;
    for (var j = 0; j < cands.length; j++) {
      if (norm(cands[j].textContent).indexOf(want) === 0 && cands[j].textContent.length < 80) return cands[j];
    }
    return null;
  }
  async function findComboFilter(ctrl) {
    return await waitFor(function () {
      var ins = textInputs(document).filter(function (e) { return e !== ctrl.el; });
      for (var i = 0; i < ins.length; i++) {
        var block = ins[i].closest('div');
        if (block && /select|search|filter/i.test((ins[i].getAttribute('placeholder') || '') + ' ' + (ins[i].className || ''))) return ins[i];
      }
      return null;
    }, 900);
  }
  function optionListContainer(opt) {
    var n = opt;
    for (var up = 0; up < 6 && n; up++) {
      n = n.parentElement;
      if (n && n.scrollHeight > n.clientHeight + 10) return n;
    }
    return null;
  }
  async function findOptionScrolling(val) {
    var opt = findOptionElement(val);
    if (opt) return { opt: opt, via: 'already rendered' };
    var anyOpt = optionElements()[0];
    var cont = anyOpt ? optionListContainer(anyOpt) : null;
    if (!cont) return { opt: null, via: 'no scrollable list found' };
    var lastCount = -1, stale = 0;
    for (var i = 0; i < 40 && !pastDeadline(); i++) {
      cont.scrollTop = cont.scrollTop + Math.max(120, cont.clientHeight);
      await sleep(160);
      opt = findOptionElement(val);
      if (opt) return { opt: opt, via: 'scrolling the list' };
      var count = optionElements().length;
      if (count === lastCount) {
        stale++;
        if (stale >= 3 && cont.scrollTop + cont.clientHeight >= cont.scrollHeight - 4) break;
      } else stale = 0;
      lastCount = count;
    }
    return { opt: null, via: 'scrolling the list (exhausted)' };
  }

  /* ================= radios ================= */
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

  /* ================= report builder ================= */
  var L = [];
  function line(s) { L.push(s === undefined ? '' : String(s)); }
  function flagState(words, el) {
    var f = sosFlagFor(words, el);
    return f ? ('STILL PRESENT (' + q(f) + ')') : 'GONE';
  }

  /* ---------- probe one text-like field with techniques (a)(b)(c) ---------- */
  async function probeTextField(name, words, val, opts) {
    opts = opts || {};
    line('');
    line('== FIELD: ' + name + ' (text, value attempted: ' + q(val) + ') ==');
    if (val === undefined || val === null || val === '') { line('SKIPPED: the saved application has no value for this field.'); return; }
    var el = findByLabel(words);
    if (!el) { line('found: NO — no input matched labels ' + JSON.stringify(words)); return; }
    line('found: YES — <' + el.tagName.toLowerCase() + ' type=' + q(el.getAttribute('type') || '') + '>' +
      ' label=' + q(labelText(el)) + ' placeholder=' + q(el.getAttribute('placeholder') || '') +
      ' disabled=' + !!el.disabled + ' readOnly=' + !!el.readOnly + ' aria-invalid=' + q(el.getAttribute('aria-invalid') || ''));
    line('value before: ' + q(el.value));
    line('flag before: ' + flagState(words, el));
    if (opts.countryNote) line(opts.countryNote(el));

    var cleared = false;
    /* (a) native setter + input/change */
    try { el.scrollIntoView({ block: 'center' }); } catch (e) {}
    nativeSet(el, opts.digitsOnly ? digits(val) : String(val));
    fire(el, 'input', { inputType: 'insertText', data: String(val) });
    fire(el, 'change');
    line('technique (a) native setter + input/change events:');
    line('  value immediately: ' + q(el.value));
    await sleep(2000);
    line('  value after 2s: ' + q(el.value) + '  (changed by the page: ' + (el.value !== String(opts.digitsOnly ? digits(val) : val) ? 'YES — reverted/rewritten' : 'no') + ')');
    line('  flag after: ' + flagState(words, el));
    cleared = !sosFlagFor(words, el);
    if (cleared) { line('  -> flag cleared by technique (a); (b) and (c) not attempted.'); return; }

    /* (b) focus + select + execCommand('insertText') */
    var insRet = 'n/a';
    try { el.focus(); } catch (e) {}
    var focusAfter = (document.activeElement === el);
    try { el.select(); } catch (e) {}
    try { insRet = String(!!(document.execCommand && document.execCommand('insertText', false, String(opts.digitsOnly ? digits(val) : val)))); }
    catch (e) { insRet = 'THREW: ' + (e && e.message); }
    fire(el, 'change');
    line('technique (b) focus + select + execCommand(insertText):');
    line('  focus landed on the field (document.activeElement === field): ' + focusAfter);
    line('  execCommand returned: ' + insRet);
    line('  value immediately: ' + q(el.value));
    await sleep(2000);
    line('  value after 2s: ' + q(el.value));
    line('  flag after: ' + flagState(words, el));
    cleared = !sosFlagFor(words, el);
    if (cleared) { line('  -> flag cleared by technique (b); (c) not attempted.'); return; }

    /* (c) char-by-char typing */
    await typeText(el, String(val), !!opts.digitsOnly);
    line('technique (c) char-by-char typing (keydown/keypress/insert/keyup per char' + (opts.digitsOnly ? ', digits only' : '') + '):');
    line('  value immediately: ' + q(el.value));
    await sleep(2000);
    line('  value after 2s: ' + q(el.value));
    line('  flag after: ' + flagState(words, el));
    if (name === 'D.O.B') { try { keyEvent(el, 'keydown', 'Escape'); } catch (e) {} }
  }

  /* ---------- probe one combo field ---------- */
  async function probeComboField(name, words, val) {
    line('');
    line('== FIELD: ' + name + ' (combo, value attempted: ' + q(val) + ') ==');
    if (val === undefined || val === null || val === '') { line('SKIPPED: the saved application has no value for this field.'); return; }
    var ctrl = comboControl(words);
    if (!ctrl) { line('found: NO — no combo control matched labels ' + JSON.stringify(words)); return; }
    var el = ctrl.el;
    line('found: YES — kind=' + ctrl.kind + ' <' + el.tagName.toLowerCase() + ' type=' + q(el.getAttribute('type') || '') +
      ' role=' + q(el.getAttribute('role') || '') + '> label=' + q(labelText(el)) +
      ' placeholder=' + q(el.getAttribute('placeholder') || '') + ' disabled=' + !!el.disabled);
    line('display before: ' + q(comboDisplayValue(ctrl)));
    line('flag before: ' + flagState(words, el));

    if (ctrl.kind === 'select') {
      var options = all('option', el);
      line('native <select>: ' + options.length + ' options in the DOM');
      var match = null;
      for (var i = 0; i < options.length; i++) if (norm(options[i].textContent) === norm(val)) match = options[i];
      if (!match) { line('option ' + q(val) + ': NOT among the <option> elements'); return; }
      try { el.focus(); } catch (e) {}
      nativeSet(el, match.value);
      fire(el, 'input'); fire(el, 'change');
      line('technique: native setter on <select> + input/change:');
      line('  display immediately: ' + q(comboDisplayValue(ctrl)));
      await sleep(2000);
      line('  display after 2s: ' + q(comboDisplayValue(ctrl)));
      line('  flag after: ' + flagState(words, el));
      return;
    }

    /* open the dropdown with a full pointer tap */
    try { el.scrollIntoView({ block: 'center' }); } catch (e) {}
    pointerTap(el);
    if (ctrl.kind === 'input') { try { el.focus(); } catch (e) {} }
    await sleep(600);
    var optsNow = optionElements();
    line('opened with pointer tap: ' + optsNow.length + ' option elements visible');
    var found = findOptionElement(val);
    var via = found ? 'rendered on open' : null;
    if (!found) {
      var filter = await findComboFilter(ctrl);
      if (filter) {
        await typeText(filter, val, false);
        await sleep(400);
        found = findOptionElement(val);
        via = found ? 'combo filter typing' : null;
        line('filter: typed ' + q(val) + ' into the combo filter; options now visible: ' + optionElements().length);
      }
    }
    if (!found) {
      var sc = await findOptionScrolling(val);
      found = sc.opt; via = sc.via;
      line('option search by scrolling: ' + sc.via + '; options visible now: ' + optionElements().length);
    }
    if (!found) {
      line('option ' + q(val) + ': NOT FOUND in the open list');
      try { keyEvent(el, 'keydown', 'Escape'); } catch (e) {}
      line('flag after: ' + flagState(words, el));
      return;
    }
    line('option ' + q(val) + ': found via ' + via + ' — tapping it with the full pointer sequence');
    try { found.scrollIntoView({ block: 'center' }); } catch (e) {}
    pointerTap(found);
    await sleep(500);
    var stillOpen = optionElements().length;
    line('  list after click: ' + (stillOpen ? stillOpen + ' option elements still visible (list still open?)' : 'closed (no option elements visible)'));
    line('  display after click: ' + q(comboDisplayValue(ctrl)));
    line('  flag after 0.5s: ' + flagState(words, el));
    await sleep(1500);
    line('  flag after 2s: ' + flagState(words, el));
    if (sosFlagFor(words, el)) {
      /* keyboard commit as an extra data point */
      var filter2 = await findComboFilter(ctrl);
      var target = filter2 || (ctrl.kind === 'input' && !el.readOnly ? el : null);
      if (target) {
        try { target.focus(); } catch (e) {}
        await typeText(target, val, false);
        await sleep(300);
        var opt2 = findOptionElement(val);
        if (opt2) {
          keyEvent(target, 'keydown', 'ArrowDown');
          keyEvent(target, 'keydown', 'Enter');
          keyEvent(target, 'keyup', 'Enter');
          await sleep(600);
          line('  keyboard commit (filter + ArrowDown + Enter): display=' + q(comboDisplayValue(ctrl)) + ' flag=' + flagState(words, el));
        } else {
          line('  keyboard commit: option not rendered after filter typing — not attempted');
        }
      } else {
        line('  keyboard commit: no filter/input target — not attempted');
      }
      try { keyEvent(el, 'keydown', 'Escape'); } catch (e) {}
    }
  }

  /* ---------- probe one radio question ---------- */
  async function probeRadioField(name, questionWords, val) {
    line('');
    line('== FIELD: ' + name + ' (radio, value attempted: ' + q(val) + ') ==');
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
    var clickTarget = label || target;
    try { clickTarget.scrollIntoView({ block: 'center' }); } catch (e) {}
    clickTarget.click();
    if (!target.checked) target.click();
    line('clicked option ' + q(val) + ' (via ' + (label ? 'its <label>' : 'the input itself') + '): checked=' + target.checked);
    await sleep(500);
    line('flag after 0.5s: ' + flagState(questionWords, target));
    await sleep(1500);
    line('flag after 2s: checked=' + target.checked + ' flag=' + flagState(questionWords, target));
  }

  /* ================= main ================= */
  async function run() {
    var startedAt = new Date();
    line('SOS DIAGNOSTIC REPORT — Capitol Security v1.4.1-diag');
    line('PASS ' + PASS + (PASS === 'A' ? ' — HIDDEN WebView (production configuration)' : ' — VISIBLE full-screen WebView'));
    line('Started: ' + startedAt.toISOString());
    line('Target: https://my.securityonlinesolutions.com#/employmentApplication/6ef6ec2d6b315206254897a74ab8374a77');
    line('The probe fills step 1 ONLY. It never presses Next on step 1 and never presses Save. Nothing is submitted.');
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

      /* ---- page load ---- */
      note('Pass ' + PASS + ': waiting for the SOS form…');
      var step = await waitFor(function () { var s = currentStep(); return s >= 0 ? s : null; }, 30000);
      line('');
      line('== PAGE LOAD ==');
      line('final URL: ' + location.href);
      line('document.title: ' + q(document.title));
      line('form elements: inputs=' + all('input').length + ' selects=' + all('select').length +
        ' textareas=' + all('textarea').length + ' radios=' + all('input[type=radio]').length +
        ' checkboxes=' + all('input[type=checkbox]').length + ' file inputs=' + all('input[type=file]').length +
        ' buttons=' + all('button, input[type=button], input[type=submit], a').length);
      line('currentStep detected on arrival: ' + (step === null ? 'NOT DETECTED (form did not load?)' : step));
      if (step === null) {
        line('BODY TEXT (first 600 chars): ' + (document.body ? document.body.textContent.replace(/\s+/g, ' ').slice(0, 600) : '(no body)'));
        finish(startedAt);
        return;
      }

      /* ---- step 0 passage (needed to reach step 1; NOT a submission) ---- */
      if (step === 0) {
        line('');
        line('== STEP 0 PASSAGE (names/email + Start, to reach step 1) ==');
        var fn = findByLabel(['first name']);
        var ln = findByLabel(['last name']);
        var em = findByLabel(['email']);
        async function s0(el, val, nm) {
          if (!el) { line(nm + ': element NOT found'); return; }
          if (el.disabled || el.readOnly) { line(nm + ': locked (disabled/readOnly), page value=' + q(el.value)); return; }
          var want = String(val || '');
          /* genuine cascade, same order as the fill engine's setText */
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
        var startBtn = nextButton();
        if (!startBtn) { line('Start/Next button on step 0: NOT found — cannot reach step 1'); finish(startedAt); return; }
        line('Start button: ' + q(startBtn.textContent || startBtn.value) + ' enabled=' + btnEnabled(startBtn));
        startBtn.click();
        var reached = await waitFor(function () { var s = currentStep(); return s === 1 ? s : null; }, 20000);
        line('reached step 1: ' + (reached === 1 ? 'YES' : 'NO (currentStep=' + currentStep() + ')'));
        if (reached !== 1) { finish(startedAt); return; }
        step = 1;
      }

      /* ---- step 1: initial flags ---- */
      await sleep(800);
      var initial = flagTexts();
      line('');
      line('== STEP 1 — FLAGS ON ARRIVAL (' + initial.length + ') ==');
      if (initial.length) initial.forEach(function (f) { line('  - ' + f); });
      else line('  (none visible)');

      /* ---- the eleven fields, in the page's visual order ---- */
      note('Pass ' + PASS + ': probing Mobile Number…');
      await probeTextField('Mobile Number', ['mobile number', 'mobile'], D.mobile, {
        digitsOnly: false,
        countryNote: function (el) {
          var block = el.closest('div,td,li,section,fieldset');
          if (!block) return 'country selector in the phone block: block not found';
          var sels = all('select', block);
          if (!sels.length) return 'country selector in the phone block: none (no <select>)';
          var cur = sels[0].options[sels[0].selectedIndex];
          return 'country selector in the phone block: <select> with ' + sels[0].options.length +
            ' options, current=' + q(cur ? cur.textContent : '');
        }
      });
      note('Pass ' + PASS + ': probing D.O.B…');
      await probeTextField('D.O.B', ['d.o.b', 'date of birth', 'dob'], D.dob, {});
      note('Pass ' + PASS + ': probing Gender…');
      await probeComboField('Gender', ['gender'], D.gender);
      note('Pass ' + PASS + ': probing Ethnicity…');
      await probeComboField('Ethnicity', ['ethnicity'], D.ethnicity);
      note('Pass ' + PASS + ': probing Address…');
      await probeTextField('Address', ['address'], D.address, {});
      note('Pass ' + PASS + ': probing State…');
      await probeComboField('State', ['state'], D.state);
      await sleep(1200); /* City/County lists populate after a real State pick */
      note('Pass ' + PASS + ': probing City…');
      await probeComboField('City', ['city'], D.city);
      note('Pass ' + PASS + ': probing County…');
      await probeComboField('County', ['county'], D.county);
      note('Pass ' + PASS + ': probing Zip Code…');
      await probeTextField('Zip Code', ['zip code', 'zip'], D.zip, {});
      note('Pass ' + PASS + ': probing U.S. Citizen…');
      await probeRadioField('U.S. Citizen', ['u.s. citizen', 'us citizen', 'citizen'], D.citizen);
      note('Pass ' + PASS + ': probing U.S. Veteran…');
      await probeRadioField('U.S. Veteran', ['veteran'], D.veteran);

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
      line('Next Step button: ' + (nb ? ('present, enabled=' + btnEnabled(nb)) : 'NOT found'));
      line('currentStep at end: ' + currentStep());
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
