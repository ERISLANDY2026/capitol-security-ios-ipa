/* Capitol Security — SOS BACKGROUND fill engine (v1.11).
   Injected by the native shell into a HIDDEN WKWebView that loads the REAL
   SOS employment application (my.securityonlinesolutions.com). The applicant
   never sees this page: they filled the app's clone form and tapped "Send".
   This engine fills every step with the clone data (window.__CAP_DATA),
   injects the applicant photo and credential-card photos (DataTransfer),
   replays the signature strokes into the SOS signature pad, presses the
   final "Save" itself, captures SOS's confirmation, and reports progress
   and the final result to the native shell through
   window.webkit.messageHandlers.sosbg (types: "progress" and "result").

   Design rules (learned from the v1.0 failure on a real iPhone):
   - NO infinite waits. Every field has its own attempt + time limit; a
     failed field is recorded and the engine CONTINUES with the rest.
   - Masked fields (phones ___-___-____) are TYPED digit by digit with
     real keyboard events; plain "value =" writes are known to be
     reverted by the SOS framework.
   - Searchable combos are solved by opening the real dropdown, typing in
     its filter and clicking the real option element, then verifying.
   - Every write is verified by reading the field back.

   v1.3 hardening (learned from the v1.2 failure on a real iPhone: every
   step-1 field READ BACK as filled, yet real SOS would not advance):
   - Combo selections are committed with a REAL tap (the full
     pointerdown/mousedown/pointerup/mouseup/click sequence).
   - Phone fields: an unset country selector next to the phone is set
     to United States/+1 before typing.
   - After step 1, a sweep reads SOS's OWN visible validation; any
     field SOS itself flags is re-attempted once with the alternative
     interactions before the step is reported.
   - If SOS still refuses to advance, the result names the fields SOS
     itself flags (its visible "… is Required" errors and aria-invalid
     fields) — never a generic "would not advance" again.

   v1.4 — THE STEP-1 FIX (the v1.3 build STILL failed step 1 against the
   real SOS on the user's iPhone; a live diagnostic session against the
   real form then established the ground truth this engine now follows):
   - On arrival, real SOS step 1 shows ELEVEN "… is Required" flags.
     The v1.3 error named only eight (D.O.B, Gender, Ethnicity,
     Address, State, City, County, Zip) — Mobile/citizen/veteran HAD
     registered; the whole contiguous block from D.O.B down had not,
     even though every field READ BACK as filled in the DOM.
   - DIAGNOSIS: the v1.3 engine verified by reading the DOM back
     (input .value, combo display text, aria-selected/.sel paint on
     reopen). Every one of those signals can lie: a framework page can
     DISPLAY a value it never committed to its model, and SOS's custom
     combos PAINT their first option [selected] when the list opens
     although nothing was chosen (confirmed live: the placeholder
     still shows and the field's "is Required" remains).
   - THE RULE OF v1.4: the ONLY trustworthy per-field signal is SOS's
     own validation — a field counts as filled when its own
     "… is Required" flag is GONE from the page (or the field is
     aria-valid), never from DOM paint. Every step-1 field is verified
     that way, and a field whose flag persists gets a second pass with
     the alternative interaction BEFORE the step is declared failed.
     The final error, if any, names what SOS itself still flags.
   - Text boxes commit only on GENUINE insertion: focus + select +
     document.execCommand('insertText') (the trusted-input path a real
     keyboard/paste takes), with char-by-char typing as the second
     path and the native setter only as a last resort. Verification
     waits out a settle window (>= 350 ms) so a value the framework
     is about to revert does not pass.
   - D.O.B is a genuine TEXT box on the real page (with a calendar
     button the engine never opens): the full "MM/DD/YYYY" string is
     typed in directly — typing bare digits produces "03141988",
     which is not a date and keeps the flag. After the date, Escape
     closes any popup before the next field is touched.
   - Step 1 is filled in the REAL VISUAL ORDER (names/email arrive
     DISABLED, prefilled from step 0 — verified, not rewritten;
     Mobile before D.O.B; State strictly before City and County,
     whose lists only populate after a real State selection).
   - Combos: the option is found by its text — via the combo's own
     filter (genuinely typed) or by scrolling the virtualized listbox
     in steps — and tapped with the full pointer sequence. The
     painted [selected] marking is never accepted as proof.
   - If the engine's own tally doubts a field but SOS shows NO flag
     for the step, SOS arbitrates: the engine tries to advance and
     only reports failure if SOS itself refuses.

   v1.5 — THE DEFINITIVE ENGINE, built ONLY from techniques the
   v1.4.2-diag probe PROVED on the REAL SOS page in the user's own
   iPhone (full report, 2026-11-29T00:17Z; both passes, hidden and
   visible, identical — 10 of 11 step-1 fields committed):
   - Mobile: digit-by-digit typing (keydown/keypress/insert/keyup per
     digit) on the masked tel input.
   - D.O.B (NgbDatepicker): full "MM/DD/YYYY" typing with the full
     event sequence + blur. The calendar popup is NEVER opened.
   - ng-select combos: probe technique (a) — JS click on
     .ng-select-container, JS click on the <ng-select> host, full
     pointer sequence on the container, then JS click on the exact
     .ng-option. Reserves, in order: filter typed + Enter (probe
     technique (b) / the probe's State flow), then the full pointer
     sequence on the option (probe technique (c)).
   - Plain text (Address, Zip): focus + select +
     execCommand('insertText'); reserve: native setter +
     input/change/blur.
   - Radios (Citizen, Veteran): JS click on the <input type=radio>;
     reserves: label click, then the pointer sequence.
   - window.ng does NOT exist on the production build — never used.
   - Option matching in EVERY ng-select is NORMALIZED (lowercase,
     all non-alphanumerics stripped): the clone's "Miami Dade" matches
     SOS's "Miami-Dade". If no rendered option matches, the filter is
     typed with only the FIRST word and matching is retried among the
     filtered options (preferring one that contains the second word).
     If a combo still finds no match, the fill report dumps the REAL
     rendered option labels and the pass aborts naming the field —
     a painted-but-uncommitted value is never left behind as "done".
   - Step detection is BY CONTENT (field labels / "is Required"
     flags / headings), never by a step counter — the probe v1
     lesson. Per-field verification is the disappearance of the
     field's own "is Required" flag, checked at 0.5 s and confirmed
     at 2 s, exactly as the probe verified.
   - The engine leaves a FILL REPORT (posted with every progress and
     result message as `report`): per field, the technique used and
     whether its flag disappeared; when the pass stops, the report
     says exactly at which field and why.

   v1.5.1 — THE LOCATOR FIX (the v1.5 REAL pass on the user's iPhone
   committed 15 of 17 step-1 fields — County INCLUDED, "Miami Dade" →
   "Miami-Dade" in production — and stopped ONLY on Mobile Number and
   D.O.B, and NOT on technique: the LOCATOR failed. "no phone/date
   input matched the field label": the v1.5 engine found phones and
   dates BY THEIR VISIBLE LABEL, and on the real page those two inputs
   expose no usable label — the probe had already reported the Mobile
   input with label "×" and the D.O.B input with label "". The probe
   finds them WITHOUT labels, and so does this engine now:
   - Field location runs strategies MOST SPECIFIC FIRST and the
     visible label is only the LAST resort, never the only path:
     [formcontrolname] → name/id tokens → structural signals
     (input[type=tel], mask placeholder ___-___-____, inputmode for
     phones; [ngbdatepicker] / [appdategen] attributes, placeholder
     "mm/dd/yyyy", name="dp", date-shaped placeholders for dates;
     placeholder / aria-label for plain text) → visible label.
   - The same locator order applies on EVERY step (2–10 included):
     any tel/date field anywhere carries the same risk.
   - If a field still cannot be located, the fill report now dumps
     the inputs actually present on the step (type, placeholder,
     name, formcontrolname, ngb/app attributes) — never again a
     bare "no matched" without the evidence in hand.
   v1.7 — FILL AND SEND, FINAL (the user's firm product requirement:
   the applicant fills the app's own form, taps Send, and receives
   the confirmation — they NEVER see SOS, never assist a step, never
   tap Next. The v1.6 visible assisted pass was built and then
   DISCARDED by the user for exactly that reason; this engine runs
   in the HIDDEN WebView again, exactly like v1.5.1). The v1.5.1 REAL
   pass committed ALL 17 step-1 fields (every "is Required" flag
   gone) and then stopped at the ADVANCE with no error shown
   anywhere. v1.7 = v1.5.1 + three additions, nothing else:
   - The phone block's country ng-select is filled EXPLICITLY when
     Mobile is filled (the clone's country; otherwise the option
     whose normalized text contains "unitedstates", else one
     containing "+1", else one starting with "us") and the chosen
     option is recorded in the fill report. (This piece was built
     for v1.6 and is kept — in the hidden pass, where it belongs.)
   - PER-CONTROL VALIDITY AUDIT after every step is filled and
     BEFORE Next is pressed: Angular marks every invalid control in
     its own classes (ng-invalid / is-invalid / aria-invalid="true")
     EVEN WHEN SOS shows no error text — the likely reason a pass
     with zero visible flags could not advance. The audit scans
     every control of the step; each control still marked invalid
     gets ONE remedy round by type (ng-select: reopen and re-pick
     its shown value with the reserve filter + Enter technique;
     text/date/tel input: native setter + full event sequence +
     blur; radio/checkbox: click the label of the already-chosen
     option — a remedy NEVER picks a different answer) and is then
     re-audited. A control still invalid after its remedy stops the
     pass and the report NAMES it (formcontrolname/name/placeholder,
     classes, shown value) — complete evidence on the first attempt.
   - VERIFIED ADVANCE WITH BUILT-IN DIAGNOSTICS: Next is pressed
     (JS click + full pointer sequence) and the content is watched
     for ~6 s. If the step does not change, the report dumps the
     button's state (disabled, classes), the still-invalid controls,
     every visible validation text on the page, and every ng-select
     display value of the step, and the pass stops naming the step.
   The FILLING techniques are untouched: they are probe-proved.

   v1.8 — THE DRIVER LICENSE BLOCK + THE REVEAL LOOP (the v1.7 REAL
   pass named the true blocker, in SOS's own diagnostics): every
   known field of the step committed and the pre-Next audit read 0
   invalid — yet Next stayed disabled=true, because that step of SOS
   ALSO carries a DRIVER LICENSE block (photo with a "Take Photo"
   action, an appAlphanum license-number input, and two
   app-new-date-picker components, "issue" and "expire") whose
   Required validation does NOT exist on arrival: it is only REVEALED
   when the advance is attempted. Three additions on the v1.7 base:
   - The clone already collects the license number, issued date,
     expiration date AND the card photo (its Credentials step), and
     the payload already carries them (dl.number / dl.issued /
     dl.expiration / dl.photoData) — the engine now FILLS the block
     wherever SOS presents it: the number with the proven text path,
     the pickers by inspecting the component's real inner structure
     at runtime (single input typed in full; segment inputs; native
     selects), and the photo injected from the clone through
     DataTransfer, verified against the block afterwards. If a
     picker accepts no path, the report dumps its outerHTML — the
     component's real structure, in hand, on the first attempt.
   - REVEAL → FILL → ADVANCE loop, now the permanent pattern for
     EVERY step (max 3 rounds): if Next does not move the step, the
     engine does NOT stop — it re-audits (the revealed controls now
     carry ng-invalid), fills EVERY revealed-invalid control that
     has a matching clone datum (by component type, formcontrolname,
     label and block heading), and presses Next again. Only what
     survives the rounds — no datum, or no technique commits it —
     stops the pass, named as before.
   - The pre-Next audit stays, but its "0 controls invalid" is no
     longer read as "step ready": hidden blocks can exist unmarked.
     The ADVANCE is the verdict now. */
(function () {
  if (window.__capFillRunning) return;
  window.__capFillRunning = true;
  var D = window.__CAP_DATA || {};
  var ENGINE_DEADLINE = Date.now() + 420000; /* 7 min hard cap */

  /* ================= fill report (v1.5) =================
     One line per field: technique used + whether SOS's own flag
     disappeared. Posted with every progress/result message so the
     app can show it (and the user can copy it) like the diagnostic
     report. LAST carries the technique/note of the most recent
     solver call; the fill helpers copy it into the report line. */
  var FILL_REPORT = [];
  var LAST = { technique: '', note: '' };
  function setLast(technique, note) { LAST = { technique: technique || '', note: note || '' }; }
  function reportText(finalError) {
    var t = 'CAPITOL SECURITY — SOS FILL REPORT (engine v1.14)\n' +
      'Techniques: exactly those the v1.4.2-diag probe proved on the real SOS page.\n' +
      FILL_REPORT.join('\n');
    if (finalError) t += '\nSTOPPED: ' + finalError;
    return t;
  }

  /* ================= reporting ================= */
  function post(obj) {
    if (obj.type === 'progress' || obj.type === 'result') {
      obj.report = reportText(obj.type === 'result' && !obj.ok ? (obj.error || '') : null);
    }
    try {
      if (window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.sosbg) {
        window.webkit.messageHandlers.sosbg.postMessage(obj);
      }
    } catch (e) {}
    try { if (window.__capOnReport) window.__capOnReport(obj); } catch (e) {}
  }
  var banner = document.createElement('div');
  banner.id = 'cap-banner';
  banner.style.cssText = 'position:fixed;top:0;left:0;right:0;z-index:99999;background:#28176F;color:#fff;' +
    'font:600 13px/1.35 -apple-system,Helvetica,Arial,sans-serif;padding:10px 14px;border-bottom:3px solid #C9A227;' +
    'text-align:center;box-shadow:0 2px 10px rgba(0,0,0,.35);';
  function say(msg) { banner.textContent = msg; }
  function attach() { if (!document.getElementById('cap-banner') && document.body) document.body.appendChild(banner); }

  /* ================= small utils ================= */
  function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  function pastDeadline() { return Date.now() > ENGINE_DEADLINE; }
  async function waitFor(fn, timeout, interval) {
    var start = Date.now();
    interval = interval || 200;
    while (true) {
      var v = null;
      try { v = fn(); } catch (e) {}
      /* NOTE: only null/undefined/false mean "not yet" — 0 is a VALID value
         (currentStep() returns 0 for the first step; a truthiness check here
         made the engine wait forever on step 0 and report "did not load"). */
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
  /* v1.5 normalized option matching: lowercase + strip EVERYTHING
     non-alphanumeric, so "Miami Dade" ≡ "Miami-Dade" ≡ "miamidade"
     (the County lesson from the real-page probe). */
  function normKey(s) { return (s || '').toLowerCase().replace(/[^a-z0-9]/g, ''); }
  function digits(s) { return (s || '').replace(/\D/g, ''); }
  function all(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
  function vis(sel, root) { return all(sel, root).filter(visible); }

  function labelText(el) {
    var t = '';
    if (el.id) {
      var lb = document.querySelector('label[for="' + CSS.escape(el.id) + '"]');
      if (lb) t = lb.textContent;
    }
    if (!t) { var p = el.closest('label'); if (p) t = p.textContent; }
    if (!t && el.getAttribute('aria-label')) t = el.getAttribute('aria-label');
    if (!t) {
      /* nearest preceding label-ish element inside the field's block */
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

  /* ================= field result tracking ================= */
  function StepReport(step) { this.step = step; this.fields = []; this.sosFlags = null; }
  StepReport.prototype.add = function (name, ok, required, detail) {
    detail = detail || {};
    this.fields.push({ name: name, ok: !!ok, required: !!required, technique: detail.technique || '', note: detail.note || '' });
    FILL_REPORT.push('Step ' + (this.step + 1) + ' · ' + name + ': ' + (ok ? 'FILLED' : 'FAILED') +
      ' — technique: ' + (detail.technique || 'n/a') +
      (detail.flagState ? ' — SOS "is Required" flag: ' + detail.flagState : '') +
      (detail.note ? ' — ' + detail.note : ''));
  };
  StepReport.prototype.tally = function () {
    var t = { filled: 0, total: 0, needs: [], failedOptional: [] };
    this.fields.forEach(function (f) {
      /* total counts EVERY attempted field (required and optional) so the
         per-step report is honest ("7 of 9 fields"); needs stays reserved
         for required failures, optional failures go to warnings. */
      t.total++;
      if (f.ok) t.filled++;
      else if (f.required) t.needs.push(f.name);
      else t.failedOptional.push(f.name);
    });
    return t;
  };

  /* ================= low-level writers ================= */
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
  /* A REAL tap: the full pointer/mouse gesture sequence, in order.
     Some frameworks only commit a selection to their internal model
     when the target receives the whole sequence — a bare .click() can
     paint the value on screen while the model stays empty, so the
     page "looks filled" yet its own validation keeps Next disabled
     (the v1.2 step-1 failure class). */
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
  /* Type one character the way a keyboard would; fall back to insertText. */
  async function typeChar(el, ch) {
    var before = el.value;
    var kd = keyEvent(el, 'keydown', ch);
    keyEvent(el, 'keypress', ch);
    if (!kd.defaultPrevented && el.value === before) {
      var ok = false;
      try { ok = document.execCommand && document.execCommand('insertText', false, ch); } catch (e) {}
      if (!ok && el.value === before) {
        /* last resort: grow the value through the native setter */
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
  /* Type a string char by char (masked fields: pass digitsOnly=true). */
  async function typeText(el, str, digitsOnly) {
    try { el.focus(); el.scrollIntoView({ block: 'center' }); } catch (e) {}
    await clearField(el);
    var s = digitsOnly ? digits(str) : String(str);
    for (var i = 0; i < s.length; i++) { await typeChar(el, s[i]); await sleep(28); }
    fire(el, 'change');
    try { el.blur(); } catch (e) {}
    fire(el, 'blur');
  }

  /* ================= SOS's own validation = ground truth (v1.4) =============
     The visible "… is Required" texts currently on the page. A field is
     filled when SOS stops flagging it — full stop. DOM read-backs,
     display text and painted [selected] markings all lied in v1.2/v1.3. */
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
  /* Is SOS itself still flagging the field named by `words` (or the
     element `el`, via aria-invalid)? */
  function sosFlagFor(words, el) {
    if (el && el.getAttribute && el.getAttribute('aria-invalid') === 'true') return true;
    if (!words || !words.length) return false;
    var flags = flagTexts();
    for (var i = 0; i < flags.length; i++) {
      var name = norm(flags[i])
        .replace(/\s*is required.*$/, '')
        .replace(/\(marked invalid.*$/, '')
        .trim();
      for (var j = 0; j < words.length; j++) {
        var w = norm(words[j]);
        if (!w) continue;
        if (name === w || name.indexOf(w) === 0 || (w.length >= 5 && name.indexOf(w) >= 0)) return true;
      }
    }
    return false;
  }
  /* Poll until SOS's flag for the field disappears (or time runs out). */
  async function waitFlagClear(words, el, timeout) {
    return !!(await waitFor(function () { return sosFlagFor(words, el) ? null : true; }, timeout || 2500, 150));
  }

  /* ================= text writers (v1.4: genuine insertion first) =========
     Path 1: focus + select + execCommand('insertText') with the WHOLE
     string — the trusted-input path; frameworks commit on it.
     Path 2: char-by-char typing (keydown + insertText per char).
     Path 3: native setter + synthetic events (plain-field frameworks).
     Every path is verified AFTER a settle window (>= 350 ms), and —
     when `words` names the field — against SOS's own flag for it: a
     value that merely sits in the DOM while SOS still flags the field
     does NOT count. */
  async function setText(el, val, opts) {
    if (!el || val === undefined || val === null || val === '') return false;
    var words = opts && opts.words;
    function valueOk() { return (el.value || '') === String(val) || norm(el.value) === norm(val); }
    async function settled() {
      await sleep(350);
      if (!valueOk()) return false;
      if (words && sosFlagFor(words, el)) return false;
      return true;
    }
    try { el.scrollIntoView({ block: 'center' }); el.focus(); } catch (e) {}
    try { el.select(); } catch (e) {}
    /* v1.5 primary (probe Address/Zip technique (a)): execCommand. */
    var ins = false;
    try { ins = !!(document.execCommand && document.execCommand('insertText', false, String(val))); } catch (e) {}
    if (ins && await settled()) { setLast('execCommand(insertText)'); fire(el, 'change'); try { el.blur(); } catch (e) {} return true; }
    /* v1.5 reserve (probe technique (b)): native setter + input/change/blur. */
    nativeSet(el, val);
    fire(el, 'input', { inputType: 'insertText', data: String(val) });
    fire(el, 'change');
    try { el.blur(); } catch (e) {}
    fire(el, 'blur');
    if (await settled()) { setLast('native setter + input/change/blur (reserve)'); return true; }
    /* Last resort for steps 2–10 widgets: genuine char-by-char typing
       (the probe's D.O.B/mobile technique). */
    await typeText(el, String(val), false);
    if (await settled()) { setLast('char-by-char typing (last resort)'); return true; }
    setLast('execCommand + setter + typing', 'value did not commit' + (words ? ' — SOS still flags this field' : ''));
    return false;
  }
  /* Dates (v1.4): the real SOS date box is a genuine TEXT box — the
     human-proven path is typing the full "MM/DD/YYYY" string. Bare
     digits ("03141988") are NOT a date there and keep the flag, which
     is exactly what the v1.3 digit-typing produced. The calendar
     button is never opened; Escape closes any popup before moving on.
     Path 3 (digits only) remains for masked date widgets. */
  async function setDate(el, val, words) {
    var want = digits(val);
    if (!el || want.length !== 8) return false;
    var formatted = String(val); /* payload format: MM/DD/YYYY */
    async function checkFormatted() {
      await sleep(300);
      if (words && sosFlagFor(words, el)) return false;
      return (el.value || '') === formatted;
    }
    /* v1.5 primary (probe D.O.B technique (a), PROVED on the real
       page): type the full "MM/DD/YYYY" with the full event sequence
       + blur. The calendar popup is NEVER opened. */
    await typeText(el, formatted, false);
    if (await checkFormatted()) { setLast('full typing + blur (probe D.O.B (a))'); keyEvent(el, 'keydown', 'Escape'); return true; }
    /* v1.5 reserve (probe D.O.B technique (b)): native setter +
       input/change/blur. */
    try { el.focus(); } catch (e) {}
    nativeSet(el, formatted);
    fire(el, 'input', { inputType: 'insertText', data: formatted });
    fire(el, 'change');
    try { el.blur(); } catch (e) {}
    fire(el, 'blur');
    if (await checkFormatted()) { setLast('native setter + input/change/blur (reserve)'); keyEvent(el, 'keydown', 'Escape'); return true; }
    setLast('typing + setter', 'date did not commit — SOS still flags this field');
    keyEvent(el, 'keydown', 'Escape');
    return false;
  }
  /* Masked phone (v1.5 = probe Mobile technique, PROVED on the real
     page): type the 10 digits one by one (keydown/keypress/insert/
     keyup per digit via typeText/typeChar) so the mask applies, then
     verify the digits AND — when the field is named — that SOS's own
     flag is gone at 0.5 s and still gone at 2 s. */
  async function setPhone(el, val, words) {
    var want = digits(val);
    if (want.length === 11 && want.charAt(0) === '1') want = want.slice(1);
    if (!el || want.length !== 10) return false;
    for (var attempt = 0; attempt < 2; attempt++) {
      await typeText(el, want, true);
      await sleep(500);
      if (digits(el.value) !== want) continue;
      if (words && sosFlagFor(words, el)) continue;
      await sleep(1500);
      if (digits(el.value) === want && !(words && sosFlagFor(words, el))) {
        setLast('digit-by-digit typing (probe Mobile technique)');
        return true;
      }
    }
    setLast('digit-by-digit typing', 'masked value did not commit' + (words ? ' — SOS still flags this field' : ''));
    return false;
  }

  /* ================= finders ================= */
  function textInputs(root) {
    return vis('input, textarea', root).filter(function (e) {
      return ['checkbox', 'radio', 'file', 'hidden', 'submit', 'button'].indexOf(e.type) < 0;
    });
  }
  function findByLabel(words, root) {
    var list = textInputs(root || document);
    for (var i = 0; i < list.length; i++) if (matchesLabel(list[i], words)) return list[i];
    /* Second pass, long phrases only (>= 6 chars): some real SOS labels bury
       the key phrase mid-sentence ("Do you have a family member currently
       working at…?"). Short words ('to', 'from') never take this pass —
       contains-matching them would hit the wrong fields. */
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
  /* ================= field locators (v1.5.1) =================
     Strategies MOST SPECIFIC FIRST; the visible label is the LAST
     resort, never the only path (the v1.5 real-pass lesson: on the
     real SOS page the Mobile input's label reads "×" and the D.O.B
     input's label reads "" — both unfindable by label, both trivially
     findable the probe's way). LOCATED caches the element each fill
     helper resolved, so the step-1 sweep re-uses the very same node
     instead of locating twice. PHONE_CLAIMED orders multiple tel
     inputs (Mobile, Home, Work, Other) by DOM order when nothing
     more specific discriminates them. */
  var LOCATED = {};
  var PHONE_CLAIMED = [];
  function candidateInputs(root) { return textInputs(root || document); }
  function attrTokens(words, extra) {
    var out = [];
    (words || []).forEach(function (w) { var k = normKey(w); if (k.length >= 2 && out.indexOf(k) < 0) out.push(k); });
    (extra || []).forEach(function (w) { var k = normKey(w); if (k.length >= 2 && out.indexOf(k) < 0) out.push(k); });
    return out;
  }
  /* Match inputs by an attribute's normalized value against tokens:
     exact equality across all inputs first, then containment
     (tokens of 3+ chars), preferring the shortest attribute value
     (the most specific control name). */
  function matchByAttrTokens(inputs, attrs, tokens) {
    var a, i, t;
    for (a = 0; a < attrs.length; a++) {
      for (i = 0; i < inputs.length; i++) {
        var v = normKey((inputs[i].getAttribute && inputs[i].getAttribute(attrs[a])) || '');
        if (!v) continue;
        for (t = 0; t < tokens.length; t++) if (v === tokens[t]) return inputs[i];
      }
    }
    for (a = 0; a < attrs.length; a++) {
      var best = null;
      for (i = 0; i < inputs.length; i++) {
        var v2 = normKey((inputs[i].getAttribute && inputs[i].getAttribute(attrs[a])) || '');
        if (!v2) continue;
        for (t = 0; t < tokens.length; t++) {
          var tk = tokens[t];
          if (tk.length >= 3 && (v2.indexOf(tk) >= 0 || (v2.length >= 3 && tk.indexOf(v2) >= 0))) {
            if (!best || v2.length < best.len) best = { el: inputs[i], len: v2.length };
          }
        }
      }
      if (best) return best.el;
    }
    return null;
  }
  function isMaskPlaceholder(ph) { return /_{2,}/.test(ph || '') || /[X#]{2,}-[X#]{2,}/.test(ph || ''); }
  function isDatePlaceholder(ph) {
    var p = (ph || '').toLowerCase();
    if (p.indexOf('mm/dd/yyyy') >= 0) return true;
    return /[mdy]{1,4}\s*[\/\-.]\s*[mdy]{1,4}\s*[\/\-.]\s*[mdy]{1,4}/.test(p) || /_{1,2}\/_{1,2}\/_{2,4}/.test(p);
  }
  function phoneTokens(words) {
    var t = attrTokens(words);
    var joined = t.join(' ');
    function add(list) { list.forEach(function (k) { if (t.indexOf(k) < 0) t.push(k); }); }
    if (/mobile|cell/.test(joined)) add(['mobile', 'cell', 'cellular', 'mobilephone', 'mobilenumber', 'cellphone']);
    if (/home/.test(joined)) add(['home', 'homephone', 'homenumber']);
    if (/work/.test(joined)) add(['work', 'workphone', 'worknumber']);
    if (/other/.test(joined)) add(['other', 'otherphone', 'othernumber']);
    return t;
  }
  /* Phones, probe-style: formcontrolname → name/id → type="tel" /
     mask placeholder (unique wins; several are discriminated by
     their own label, then by DOM order among unclaimed tels) →
     inputmode → visible label LAST. */
  function findPhoneField(words, root) {
    var inputs = candidateInputs(root);
    var tokens = phoneTokens(words);
    var hit = matchByAttrTokens(inputs, ['formcontrolname'], tokens);
    if (hit) return hit;
    hit = matchByAttrTokens(inputs, ['name', 'id'], tokens);
    if (hit) return hit;
    var tels = inputs.filter(function (e) { return ((e.getAttribute('type') || '')).toLowerCase() === 'tel'; });
    var masked = inputs.filter(function (e) { return isMaskPlaceholder(e.getAttribute('placeholder')); });
    var pool = tels.length ? tels : masked;
    if (pool.length === 1) {
      /* the page's ONLY tel, and not already claimed by another phone
         field — a claimed tel is never stolen for a second number
         (that would overwrite the first field's committed value) */
      if (PHONE_CLAIMED.indexOf(pool[0]) < 0) return pool[0];
    }
    if (pool.length > 1) {
      for (var i = 0; i < pool.length; i++) if (matchesLabel(pool[i], words)) return pool[i];
      for (var j = 0; j < pool.length; j++) if (PHONE_CLAIMED.indexOf(pool[j]) < 0) return pool[j];
      /* every tel already belongs to another phone field: fall
         through to the remaining strategies instead of stealing one */
    }
    var im = inputs.filter(function (e) {
      return /^(tel|numeric|decimal)$/i.test(e.getAttribute('inputmode') || '') && PHONE_CLAIMED.indexOf(e) < 0;
    });
    if (im.length === 1) return im[0];
    return findByLabel(words, root);
  }
  /* Dates, probe-style: formcontrolname → [ngbdatepicker] /
     [appdategen] / [appdatepicker] attributes → placeholder
     "mm/dd/yyyy" → name="dp" / name tokens → date-shaped
     placeholder → visible label LAST. A structural pool with
     several members is discriminated by name/id tokens, then by
     label inside the pool, then by DOM order. */
  function findDateField(words, root) {
    var inputs = candidateInputs(root);
    var tokens = attrTokens(words);
    if (tokens.indexOf('dob') >= 0 || /birth/.test(tokens.join(' '))) {
      ['dob', 'dateofbirth', 'birthdate', 'birth'].forEach(function (k) { if (tokens.indexOf(k) < 0) tokens.push(k); });
    }
    var hit = matchByAttrTokens(inputs, ['formcontrolname'], tokens);
    if (hit) return hit;
    function discriminate(pool) {
      if (!pool.length) return null;
      if (pool.length === 1) return pool[0];
      var h = matchByAttrTokens(pool, ['name', 'id'], tokens);
      if (h) return h;
      for (var i = 0; i < pool.length; i++) if (matchesLabel(pool[i], words)) return pool[i];
      return pool[0];
    }
    var byAttr = inputs.filter(function (e) {
      return e.hasAttribute('ngbdatepicker') || e.hasAttribute('appdategen') || e.hasAttribute('appdatepicker') ||
        e.hasAttribute('ngb-datepicker') || /datepicker/i.test(e.getAttribute('formcontrolname') || '');
    });
    if (byAttr.length) { var a = discriminate(byAttr); if (a) return a; }
    var byPh = inputs.filter(function (e) { return norm(e.getAttribute('placeholder')).indexOf('mm/dd/yyyy') >= 0; });
    if (byPh.length) { var p = discriminate(byPh); if (p) return p; }
    hit = matchByAttrTokens(inputs, ['name', 'id'], tokens.concat(['dp']));
    if (hit) return hit;
    var byFmt = inputs.filter(function (e) { return isDatePlaceholder(e.getAttribute('placeholder')); });
    if (byFmt.length) { var f = discriminate(byFmt); if (f) return f; }
    return findByLabel(words, root);
  }
  /* Plain text: formcontrolname → name/id → placeholder → aria-label
     → visible label LAST. */
  function findTextField(words, root) {
    var inputs = candidateInputs(root);
    var tokens = attrTokens(words);
    var hit = matchByAttrTokens(inputs, ['formcontrolname'], tokens);
    if (hit) return hit;
    hit = matchByAttrTokens(inputs, ['name', 'id'], tokens);
    if (hit) return hit;
    var i, w;
    for (i = 0; i < inputs.length; i++) {
      var ph = norm(inputs[i].getAttribute('placeholder'));
      if (!ph) continue;
      for (w = 0; w < words.length; w++) if (ph === norm(words[w])) return inputs[i];
    }
    for (i = 0; i < inputs.length; i++) {
      var al = norm(inputs[i].getAttribute('aria-label'));
      if (!al) continue;
      for (w = 0; w < words.length; w++) if (al === norm(words[w]) || al.indexOf(norm(words[w])) === 0) return inputs[i];
    }
    return findByLabel(words, root);
  }
  function findField(words, root, kind) {
    if (kind === 'phone') return findPhoneField(words, root);
    if (kind === 'date') return findDateField(words, root);
    return findTextField(words, root);
  }
  /* Evidence dump for the fill report when a field cannot be
     located: every input-like control present in the scope, with
     the attributes the locators key on. Capped so the report stays
     copyable. */
  function dumpInputs(root) {
    var list = all('input, textarea, select, ng-select', root || document);
    var parts = [];
    for (var i = 0; i < list.length && i < 40; i++) {
      var e = list[i];
      var extra = [];
      if (e.attributes) {
        for (var a = 0; a < e.attributes.length; a++) {
          var n = e.attributes[a].name;
          if (/^(ngb|app|formcontrol)/i.test(n)) extra.push(n);
        }
      }
      parts.push('#' + (i + 1) + ' ' + e.tagName.toLowerCase() +
        ' type="' + (e.getAttribute('type') || '') + '"' +
        ' ph="' + (e.getAttribute('placeholder') || '') + '"' +
        ' name="' + (e.getAttribute('name') || '') + '"' +
        ' fcn="' + (e.getAttribute('formcontrolname') || '') + '"' +
        (extra.length ? ' attrs="' + extra.join(',') + '"' : ''));
    }
    var s = parts.join(' ; ');
    if (list.length > 40) s += ' ; … +' + (list.length - 40) + ' more';
    if (!s) s = '(no input-like controls found in this scope)';
    return s.length > 1600 ? s.slice(0, 1600) + '…' : s;
  }
  function notFoundNote(kindWord, root) {
    return 'no ' + kindWord + ' input located on the SOS page (locators tried in order: formcontrolname, name/id, type/placeholder/attributes, label last). Inputs present in this scope: ' + dumpInputs(root);
  }

  /* Scope = smallest ancestor block whose text starts with / contains the heading */
  function findBlock(headingWords, mustContainSel) {
    var heads = vis('h1,h2,h3,h4,h5,legend,label,div,span,p').filter(function (e) {
      return e.children.length <= 3 && e.textContent.trim().length < 70;
    });
    /* Among ALL matching headings prefer the SHORTEST text — the most
       specific block title. (Document order alone matched the section H2
       "Employment History" before the H3 "Employment 1", scoping the job
       fields to the whole step and overwriting Reference 1's phone.) */
    var best = null;
    for (var i = 0; i < heads.length; i++) {
      var t = norm(heads[i].textContent);
      for (var j = 0; j < headingWords.length; j++) {
        if (t === norm(headingWords[j]) || t.indexOf(norm(headingWords[j])) === 0) {
          if (!best || t.length < best.t.length) best = { el: heads[i], t: t };
        }
      }
    }
    if (best) {
      var node = best.el;
      for (var up = 0; up < 6 && node; up++) {
        node = node.parentElement;
        if (node && (!mustContainSel || node.querySelector(mustContainSel))) return node;
      }
      return best.el.closest('div,section,fieldset,li') || best.el.parentElement;
    }
    return null;
  }

  /* ================= radios & checkboxes ================= */
  function optionLabelText(input) {
    var t = '';
    if (input.id) { var lb = document.querySelector('label[for="' + CSS.escape(input.id) + '"]'); if (lb) t = lb.textContent; }
    if (!t) { var p = input.closest('label'); if (p) t = p.textContent; }
    if (!t) { var n = input.parentElement; if (n) t = n.textContent; }
    return norm(t);
  }
  function clickOption(input) {
    var label = null;
    if (input.id) label = document.querySelector('label[for="' + CSS.escape(input.id) + '"]');
    if (!label) label = input.closest('label');
    var target = label || input;
    try { target.scrollIntoView({ block: 'center' }); } catch (e) {}
    target.click();
    if (!input.checked) input.click();
    return input.checked;
  }
  /* v1.5 radio commit = the probe's radio sequence, PROVED on the
     real page: (a) JS click on the <input type=radio> itself; if the
     field is still flagged, (b) JS click on its <label>; then (c)
     the full pointer sequence on the label (or the input). Verified
     by the field's own "is Required" flag at 0.5 s / 2 s when the
     question words are known. */
  async function clickRadio(input, questionWords) {
    var label = null;
    if (input.id) label = document.querySelector('label[for="' + CSS.escape(input.id) + '"]');
    if (!label) label = input.closest('label');
    try { input.scrollIntoView({ block: 'center' }); } catch (e) {}
    async function committed() {
      await sleep(500);
      if (!input.checked) return false;
      if (questionWords && sosFlagFor(questionWords, input)) return false;
      return true;
    }
    input.click();
    if (await committed()) {
      await sleep(1500);
      if (input.checked && !(questionWords && sosFlagFor(questionWords, input))) {
        setLast('JS click on the radio <input> (probe (a))');
        return true;
      }
    }
    if (label) {
      label.click();
      if (await committed()) { setLast('JS click on the radio <label> (probe (b) reserve)'); return true; }
    }
    pointerTap(label || input);
    if (await committed()) { setLast('full pointer sequence on the radio option (probe (c) reserve)'); return true; }
    setLast('radio click sequence (a)/(b)/(c)', 'option did not commit' + (questionWords ? ' — SOS still flags this question' : ''));
    return input.checked && !(questionWords && sosFlagFor(questionWords, input));
  }
  /* Answer a Yes/No-style question: find the question text, search its block
     for the radio/checkbox whose label is `val`. Progressive scope widening. */
  async function answerQuestion(questionWords, val, kind) {
    if (val === undefined || val === null || val === '') return false;
    var want = norm(val);
    var heads = vis('label,span,p,div,legend,h4,h5').filter(function (e) {
      var t = norm(e.textContent);
      if (t.length > 700) return false;
      return questionWords.some(function (w) { return t.indexOf(norm(w)) >= 0; });
    });
    heads.sort(function (a, b) { return a.textContent.length - b.textContent.length; });
    for (var h = 0; h < heads.length; h++) {
      var scope = heads[h];
      for (var up = 0; up < 6 && scope; up++) {
        var inputs = all('input[type=' + (kind || 'radio') + ']', scope).filter(function (i) { return visible(i) || true; });
        var visInputs = inputs.filter(visible);
        var use = visInputs.length ? visInputs : inputs;
        for (var i = 0; i < use.length; i++) {
          if (optionLabelText(use[i]) === want) {
            if ((kind || 'radio') === 'radio') return await clickRadio(use[i], questionWords);
            return clickOption(use[i]);
          }
        }
        if (use.length) break; /* options live here but not our value; wider scope only adds noise */
        scope = scope.parentElement;
      }
    }
    return false;
  }
  async function checkByLabelText(text, root) {
    var want = norm(text);
    var boxes = all('input[type=checkbox]', root || document);
    for (var i = 0; i < boxes.length; i++) {
      if (optionLabelText(boxes[i]) === want) {
        if (!boxes[i].checked) clickOption(boxes[i]);
        return boxes[i].checked;
      }
    }
    return false;
  }

  /* ================= ng-select (v1.5 — probe-proved machinery) ======
     Copied in behavior from sosdiag.js v2, which committed 5 of the
     6 step-1 ng-selects on the REAL page (Gender, Ethnicity, State,
     City; County failed ONLY because its label carries a hyphen the
     clone value lacks — fixed here by NORMALIZED matching).
     window.ng is never used: it does not exist in production. */
  function findLabelEl(words, root) {
    var cands = vis('label, span, div, p, legend', root || document).filter(function (e) {
      if (e.children.length > 2) return false;
      var t = norm(e.textContent);
      if (!t || t.length > 60) return false;
      return words.some(function (w) { return t === norm(w) || t.indexOf(norm(w)) === 0; });
    });
    cands.sort(function (a, b) { return a.textContent.length - b.textContent.length; });
    return cands[0] || null;
  }
  function blockContaining(el, sel, maxUp) {
    var n = el, up = 0;
    while (n && up <= (maxUp || 6)) {
      if (n.querySelector && n.querySelector(sel)) return n;
      n = n.parentElement; up++;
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
  function findNgSelect(words, root) {
    root = root || document;
    var i, sel;
    /* strongest signal on the real page: formcontrolname="gender" */
    var allSel = all('ng-select', root);
    for (i = 0; i < allSel.length; i++) {
      var fcn = normKey(allSel[i].getAttribute('formcontrolname') || '');
      for (var j = 0; j < words.length; j++) if (fcn && fcn === normKey(words[j])) return wrapNgSelect(allSel[i]);
    }
    for (i = 0; i < words.length; i++) {
      var byId = root.getElementById ? root.getElementById('select' + normKey(words[i])) : null;
      if (byId) { sel = byId.tagName === 'NG-SELECT' ? byId : byId.querySelector('ng-select'); if (sel) return wrapNgSelect(sel); }
    }
    var lab = findLabelEl(words, root);
    if (lab) {
      var block = blockContaining(lab, 'ng-select', 6);
      if (block) { sel = block.querySelector('ng-select'); if (sel) return wrapNgSelect(sel); }
    }
    var hosts = all('app-form-select, ng-select', root);
    for (i = 0; i < hosts.length; i++) {
      sel = hosts[i].tagName === 'NG-SELECT' ? hosts[i] : hosts[i].querySelector('ng-select');
      if (!sel) continue;
      if (matchesLabel(sel, words)) return wrapNgSelect(sel);
    }
    return null;
  }
  function ngSelectDisplay(sel) {
    if (!sel) return '';
    var val = sel.querySelector('.ng-value');
    if (val && norm(val.textContent)) return val.textContent;
    return '';
  }
  function ngSelectHasValue(sel) {
    if (!sel) return false;
    var val = sel.querySelector('.ng-value');
    return !!(val && norm(val.textContent)) || /\bng-has-value\b/.test(sel.className || '');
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
  function panelLabels() {
    return panelOptions().map(function (o) { return (o.textContent || '').replace(/\s+/g, ' ').trim(); });
  }
  /* NORMALIZED option matching (v1.5 rule): exact after normKey;
     then containment; among several partial matches prefer the one
     containing the target's second word ("dade"). */
  function findPanelOptionNorm(val) {
    var want = normKey(val);
    if (!want) return null;
    var opts = panelOptions();
    var i;
    for (i = 0; i < opts.length; i++) if (normKey(opts[i].textContent) === want) return opts[i];
    var wordsArr = String(val).trim().split(/\s+/);
    var second = wordsArr.length > 1 ? normKey(wordsArr[1]) : '';
    var partials = opts.filter(function (o) {
      var k = normKey(o.textContent);
      return k && (k.indexOf(want) >= 0 || (want.length >= 4 && want.indexOf(k) >= 0));
    });
    if (second) {
      var withSecond = partials.filter(function (o) { return normKey(o.textContent).indexOf(second) >= 0; });
      if (withSecond.length) return withSecond[0];
    }
    return partials[0] || null;
  }
  /* Probe open sequence: JS click on the container → JS click on the
     <ng-select> itself → full pointer sequence on the container. */
  async function openNgSelect(ns, how) {
    how = how || [];
    if (openPanel()) return true;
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
  /* Probe-style verification: flag at 0.5 s, confirmed at 2 s. When
     the field has a flag, the flag is the ground truth; the display
     must also show the value (normalized) unless SOS cleared the
     flag for a differently-formatted label. */
  async function verifyNg(ns, val, flagWords) {
    await sleep(500);
    if (flagWords && sosFlagFor(flagWords, ns.sel)) return false;
    var dispOk = normKey(ngSelectDisplay(ns.sel)) === normKey(val) || ngSelectHasValue(ns.sel);
    if (flagWords && !dispOk) return false;
    if (!flagWords && !dispOk) return false;
    await sleep(1500);
    if (flagWords && sosFlagFor(flagWords, ns.sel)) return false;
    return normKey(ngSelectDisplay(ns.sel)) === normKey(val) || ngSelectHasValue(ns.sel) || !!flagWords;
  }
  async function solveNgSelect(ns, val, flagWords) {
    if (ns.disabled) { setLast('ng-select', 'the widget is disabled (a dependency is unmet)'); return false; }
    var matchedNote = function (label) {
      /* differ in raw text (hyphen/spaces) but equal after normKey:
         that IS the normalized match — say so in the report */
      return norm(label) !== norm(val)
        ? 'SOS option label is "' + String(label).replace(/\s+/g, ' ').trim() + '" for clone value "' + val + '" (normalized matching)'
        : '';
    };
    var labelsSeen = [];
    /* ---- technique (a): probe open sequence + JS click on the option ---- */
    await closePanels();
    var opened = await openNgSelect(ns, []);
    if (opened) {
      await waitFor(function () { return panelOptions().length ? true : null; }, 2500, 200);
      labelsSeen = panelLabels();
      var optA = findPanelOptionNorm(val);
      if (optA) {
        var labelA = optA.textContent;
        optA.click();
        if (await verifyNg(ns, val, flagWords)) {
          setLast('ng-select (a) open + JS click on .ng-option', matchedNote(labelA));
          await closePanels();
          return true;
        }
      }
    }
    /* ---- technique (b): filter typed (first word when the target
       has several — v1.5 rule 2) + click / Enter ---- */
    if (ns.input) {
      var wordsArr = String(val).trim().split(/\s+/);
      var filterText = wordsArr.length > 1 ? wordsArr[0] : String(val);
      await closePanels();
      opened = await openNgSelect(ns, []);
      if (opened) {
        await typeText(ns.input, filterText, false);
        await sleep(400);
        labelsSeen = panelLabels();
        var optB = findPanelOptionNorm(val);
        if (optB) {
          var labelB = optB.textContent;
          optB.click();
          if (await verifyNg(ns, val, flagWords)) {
            setLast('ng-select (b) filter "' + filterText + '" + JS click', matchedNote(labelB));
            await closePanels();
            return true;
          }
        }
        keyEvent(ns.input, 'keydown', 'Enter');
        keyEvent(ns.input, 'keypress', 'Enter');
        keyEvent(ns.input, 'keyup', 'Enter');
        if (await verifyNg(ns, val, flagWords)) {
          setLast('ng-select (b) filter "' + filterText + '" + Enter', matchedNote(optB ? optB.textContent : val));
          await closePanels();
          return true;
        }
      }
    }
    /* ---- technique (c): full pointer sequence on the option ---- */
    await closePanels();
    opened = await openNgSelect(ns, []);
    if (opened) {
      var optC = findPanelOptionNorm(val);
      if (!optC && ns.input) {
        var wArr2 = String(val).trim().split(/\s+/);
        await typeText(ns.input, wArr2.length > 1 ? wArr2[0] : String(val), false);
        await sleep(400);
        optC = findPanelOptionNorm(val);
      }
      labelsSeen = panelLabels().length ? panelLabels() : labelsSeen;
      if (optC) {
        var labelC = optC.textContent;
        try { optC.scrollIntoView({ block: 'center' }); } catch (e) {}
        await sleep(150);
        pointerTap(optC);
        if (await verifyNg(ns, val, flagWords)) {
          setLast('ng-select (c) full pointer sequence on the option', matchedNote(labelC));
          await closePanels();
          return true;
        }
      }
    }
    await closePanels();
    /* No match / no commit: dump the REAL rendered labels (rule 3)
       so the report shows what SOS actually offered. */
    setLast('ng-select (a)/(b)/(c)', 'NO matching option committed for "' + val + '". SOS rendered options (' +
      labelsSeen.length + '): ' + (labelsSeen.slice(0, 70).join(' | ') || '(none rendered)'));
    return false;
  }

  /* ================= searchable combos ================= */
  function comboControl(words, root) {
    /* native select first */
    var sels = vis('select', root || document);
    for (var i = 0; i < sels.length; i++) if (matchesLabel(sels[i], words)) return { kind: 'select', el: sels[i] };
    /* input-based combo (placeholder "Select a …" or readonly input by label) */
    var inputs = textInputs(root || document);
    for (var j = 0; j < inputs.length; j++) {
      var ph = norm(inputs[j].getAttribute('placeholder'));
      if (matchesLabel(inputs[j], words) && (ph.indexOf('select') === 0 || inputs[j].readOnly || inputs[j].getAttribute('role') === 'combobox')) {
        return { kind: 'input', el: inputs[j] };
      }
    }
    /* div/button-based combo: element showing "Select a …" near the label */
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
        /* shortest text first; on ties prefer the DEEPEST element — wrapper
           divs share the box's text ("Select a …") but clicking a wrapper
           does not open the dropdown (v1.1 mock caught exactly this). */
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
  /* A combo "has" the value if its display shows it OR a selected-item chip
     with that exact text exists in its block (multi-select combos). */
  function comboHasValue(ctrl, val) {
    if (comboDisplayValue(ctrl) === norm(val)) return true;
    /* Chips may live several levels above the clickable box (box -> combo
       wrapper -> slot -> field block): climb a few ancestors. */
    var scope = ctrl.el;
    for (var up = 0; up < 4 && scope; up++) {
      scope = scope.parentElement;
      if (!scope) break;
      var chips = vis('span, div, li', scope);
      for (var i = 0; i < chips.length; i++) {
        if (norm(chips[i].textContent) !== norm(val)) continue;
        if (chips[i].closest('ul, [role=listbox]')) continue; /* still an option, not a chip */
        if (chips[i] === ctrl.el || ctrl.el.contains(chips[i])) continue;
        return true;
      }
    }
    return false;
  }
  function findOptionElement(val) {
    var want = norm(val);
    var cands = vis('li, [role=option], [role=listbox] *, .dropdown-item, .ng-option, .combo-option, option');
    var best = null;
    for (var i = 0; i < cands.length; i++) {
      var t = norm(cands[i].textContent);
      if (t === want) {
        if (!best || cands[i].textContent.length < best.textContent.length) best = cands[i];
      }
    }
    if (best) return best;
    for (var j = 0; j < cands.length; j++) {
      if (norm(cands[j].textContent).indexOf(want) === 0 && cands[j].textContent.length < 80) return cands[j];
    }
    return null;
  }
  /* v1.3's model proof (framework's own selected marking on the option).
     DEMOTED in v1.4 to a last resort for fields SOS does not flag at
     all (optional/multi fields): the live diagnostic proved the real
     combos PAINT the first option [selected] on open with nothing
     chosen, so this marking can be a trap. Whenever the field has a
     flag, the flag — never this paint — decides (verifyCombo). */
  async function comboModelOk(ctrl, val) {
    if (!ctrl) return false;
    if (ctrl.kind === 'select') return comboDisplayValue(ctrl) === norm(val);
    if (comboDisplayValue(ctrl) !== norm(val) && comboHasValue(ctrl, val)) return true; /* committed chip */
    try { ctrl.el.scrollIntoView({ block: 'center' }); } catch (e) {}
    ctrl.el.click();
    var opt = await waitFor(function () { return findOptionElement(val); }, 1800);
    var ok = false;
    if (opt) {
      ok = opt.getAttribute('aria-selected') === 'true' ||
        /(^|\s)(sel|selected|active|checked)(\s|$)/.test(opt.className || '') ||
        (opt.querySelector && !!opt.querySelector('[aria-selected="true"], .sel, .selected, input:checked'));
    }
    keyEvent(ctrl.el, 'keydown', 'Escape');
    if (findOptionElement(val)) { try { ctrl.el.click(); } catch (e) {} }
    return ok;
  }
  /* THE v1.4 combo verdict. Order of evidence:
     1. If SOS flags this field, the selection did NOT register — no.
     2. Display text or a committed chip showing the value, with SOS
        NOT flagging the field — yes (for a required field, a painted-
        but-uncommitted value would still be flagged, so reaching this
        line means the model holds it).
     3. Flagless fields only: fall back to the framework's marking. */
  async function verifyCombo(ctrl, val, flagWords) {
    await sleep(250);
    if (flagWords && sosFlagFor(flagWords)) return false;
    if (comboHasValue(ctrl, val)) return true;
    if (comboDisplayValue(ctrl) === norm(val)) return true;
    if (!flagWords) return await comboModelOk(ctrl, val);
    return false;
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
  /* Virtualized listboxes render only the first chunk of options.
     Scroll the list in steps (each scroll can append the next chunk)
     until the option appears or the list stops growing. */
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
    if (opt) return opt;
    var anyOpt = vis('li, [role=option]')[0];
    var cont = anyOpt ? optionListContainer(anyOpt) : null;
    if (!cont) return null;
    var lastCount = -1, stale = 0;
    for (var i = 0; i < 40 && !pastDeadline(); i++) {
      cont.scrollTop = cont.scrollTop + Math.max(120, cont.clientHeight);
      await sleep(160);
      opt = findOptionElement(val);
      if (opt) return opt;
      var count = vis('li, [role=option]').length;
      if (count === lastCount) {
        stale++;
        if (stale >= 3 && cont.scrollTop + cont.clientHeight >= cont.scrollHeight - 4) break;
      } else stale = 0;
      lastCount = count;
    }
    return null;
  }
  async function trySelectOption(ctrl, val, flagWords) {
    var opt = await waitFor(function () { return findOptionElement(val); }, 1800);
    if (!opt) return false;
    try { opt.scrollIntoView({ block: 'center' }); } catch (e) {}
    pointerTap(opt);
    return await verifyCombo(ctrl, val, flagWords);
  }
  /* Last-resort commit: filter + ArrowDown + Enter — the exact
     sequence a keyboard user produces; most combo frameworks commit
     on that keydown even when pointer paths only paint. */
  async function comboKeyboardCommit(ctrl, val, flagWords) {
    var filter = await findComboFilter(ctrl);
    var target = filter || (ctrl.kind === 'input' && !ctrl.el.readOnly ? ctrl.el : null);
    if (!target) return false;
    try { target.focus(); } catch (e) {}
    await typeText(target, val, false);
    var opt = await waitFor(function () { return findOptionElement(val); }, 1800);
    if (!opt) return false;
    keyEvent(target, 'keydown', 'ArrowDown');
    keyEvent(target, 'keydown', 'Enter');
    keyEvent(target, 'keyup', 'Enter');
    return await verifyCombo(ctrl, val, flagWords);
  }
  async function solveCombo(words, val, opts) {
    opts = opts || {};
    if (val === undefined || val === null || val === '') return false;
    var flagWords = opts.flagWords !== undefined ? opts.flagWords : words;
    /* v1.5: an ng-select matching this field gets the probe-proved
       machinery FIRST (the legacy combo paths below remain only for
       native <select>s and non-ng widgets on steps 2–10). */
    var ns = findNgSelect(words, opts.root || document);
    if (ns) return await solveNgSelect(ns, val, flagWords);
    var ctrl = comboControl(words, opts.root);
    if (!ctrl) return false;
    if (ctrl.kind === 'select') {
      var options = all('option', ctrl.el);
      for (var i = 0; i < options.length; i++) {
        if (norm(options[i].textContent) === norm(val)) {
          ctrl.el.focus();
          nativeSet(ctrl.el, options[i].value);
          fire(ctrl.el, 'input'); fire(ctrl.el, 'change');
          await sleep(150);
          return comboDisplayValue(ctrl) === norm(val);
        }
      }
      return false;
    }
    if ((comboDisplayValue(ctrl) === norm(val) || comboHasValue(ctrl, val)) &&
        await verifyCombo(ctrl, val, flagWords)) return true;
    for (var attempt = 0; attempt < 2 && !pastDeadline(); attempt++) {
      try { ctrl.el.scrollIntoView({ block: 'center' }); } catch (e) {}
      /* open the dropdown — unless a list is already open (multi-select
         combos stay open after a pick; tapping again would close it) */
      var alreadyOpen = !!findOptionElement(val) || vis('li, [role=option]').length > 0;
      if (!alreadyOpen) {
        pointerTap(ctrl.el);
        if (ctrl.kind === 'input') { try { ctrl.el.focus(); } catch (e) {} }
        await sleep(300);
      }
      var ok = await trySelectOption(ctrl, val, flagWords);
      if (!ok) {
        /* the dropdown may hide its options behind its own filter:
           type the value GENUINELY so the list re-renders filtered */
        var filter = await findComboFilter(ctrl);
        var target = filter || (ctrl.kind === 'input' && !ctrl.el.readOnly ? ctrl.el : null);
        if (target) {
          await typeText(target, val, false);
          await sleep(250);
          ok = await trySelectOption(ctrl, val, flagWords);
        }
      }
      if (!ok) {
        /* still not rendered: walk the virtualized list */
        var opt = await findOptionScrolling(val);
        if (opt) {
          try { opt.scrollIntoView({ block: 'center' }); } catch (e) {}
          pointerTap(opt);
          ok = await verifyCombo(ctrl, val, flagWords);
        }
      }
      if (ok) return true;
      if (await comboKeyboardCommit(ctrl, val, flagWords)) return true;
      keyEvent(ctrl.el, 'keydown', 'Escape');
      await sleep(200);
    }
    return false;
  }

  /* ================= file injection (photo / card photos) ================= */
  function dataURLtoFile(dataURL, filename) {
    var parts = dataURL.split(',');
    var mime = (parts[0].match(/data:([^;]+)/) || [])[1] || 'image/jpeg';
    var bin = atob(parts[1] || '');
    var arr = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
    var ext = mime.indexOf('png') >= 0 ? 'png' : 'jpg';
    return new File([arr], filename.replace(/\.\w+$/, '') + '.' + ext, { type: mime });
  }
  async function injectFile(input, dataURL, filename) {
    if (!input || !dataURL) return false;
    try {
      var file = dataURLtoFile(dataURL, filename);
      var dt = new DataTransfer();
      dt.items.add(file);
      input.files = dt.files;
    } catch (e) { return false; }
    if (!input.files || input.files.length !== 1) return false;
    fire(input, 'input'); fire(input, 'change');
    return true;
  }
  function findCropperSave() {
    var btns = vis('button, a, input[type=button], input[type=submit]').filter(function (b) {
      return norm(b.textContent || b.value) === 'save';
    });
    for (var i = 0; i < btns.length; i++) {
      var anc = btns[i];
      for (var up = 0; up < 6 && anc; up++) {
        anc = anc.parentElement;
        if (!anc) break;
        var cls = (anc.className || '') + ' ' + (anc.getAttribute('role') || '');
        if (/modal|dialog|crop|overlay|popup/i.test(cls) || (anc.querySelector('img,canvas') && getComputedStyle(anc).position === 'fixed')) return btns[i];
      }
    }
    return null;
  }
  /* Inject a photo and confirm the SOS cropper with its default framing. */
  async function injectPhotoAndCrop(input, dataURL, filename) {
    if (!await injectFile(input, dataURL, filename)) return false;
    var saveBtn = await waitFor(findCropperSave, 7000);
    if (!saveBtn) {
      /* no cropper appeared: the change event alone may have registered it */
      return true;
    }
    saveBtn.click();
    var closed = await waitFor(function () { return !findCropperSave(); }, 5000);
    return !!closed;
  }
  function fileInputs() { return all('input[type=file]'); }
  function blockHeadingText(el) {
    var node = el;
    for (var up = 0; up < 7 && node; up++) {
      node = node.parentElement;
      if (!node) break;
      var h = node.querySelector('h1,h2,h3,h4,h5,legend,.card-title,.block-title');
      if (h && norm(h.textContent).length < 70) return norm(h.textContent);
    }
    return '';
  }

  /* ================= navigation ================= */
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
  /* v1.5 step detection BY CONTENT (the probe v1 lesson — never a
     step counter): step 1 is what it CONTAINS (Mobile Number and
     D.O.B labels, its heading, its "is Required" flags); step 0 is
     the Start button plus the name/email fields; the remaining steps
     are recognized by their own headings/labels. */
  function step1ContentMarkers() {
    var t = document.body ? (document.body.innerText || document.body.textContent || '') : '';
    var heads = vis('h1, h2, h3, h4').map(function (e) { return norm(e.textContent); });
    return {
      applicantInfoHeading: heads.some(function (h) { return h.indexOf('applicant information') >= 0; }),
      stepText: /step 1 of 10/i.test(t),
      mobileLabel: t.indexOf('Mobile Number') >= 0,
      dobLabel: t.indexOf('D.O.B') >= 0,
      flagCount: flagTexts().length
    };
  }
  function isStep1Content(m) {
    m = m || step1ContentMarkers();
    /* NOTE: a bare flag count must NEVER classify a step on its own —
       later steps also arrive with many "is Required" flags (the old
       mock's step 4 has 7). Flags only support the label evidence. */
    return (m.mobileLabel && m.dobLabel) || m.applicantInfoHeading || m.stepText ||
      (m.flagCount >= 5 && (m.mobileLabel || m.dobLabel));
  }
  function currentStep() {
    if (isStep1Content()) return 1;
    var btns0 = vis('button, a, input[type=button], input[type=submit]');
    var hasStart = btns0.some(function (b) { return norm(b.textContent || b.value).indexOf('start application') === 0; });
    if (hasStart && findByLabel(['first name'])) return 0;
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
    /* fallbacks by distinctive content */
    if (all('canvas').some(visible)) return 9;
    if (fileInputs().length && document.body.textContent.indexOf('Credentials') >= 0) return 3;
    return -1;
  }
  /* What does SOS ITSELF say is wrong on this step right now? Its
     visible inline errors ("… is Required"), the fields it marked
     aria-invalid, and whether Next is disabled. This is how a stuck
     step gets reported with SOS's own words — never a generic
     "would not advance" (the v1.2 failure report). */
  function collectStepDiagnostics() {
    var flags = flagTexts();
    all('[aria-invalid="true"]').filter(visible).forEach(function (el) {
      var lt = labelText(el);
      var t = (lt ? lt + ' ' : '') + '(marked invalid by SOS)';
      if (flags.indexOf(t) < 0) flags.push(t);
    });
    var nb = nextButton();
    return {
      flags: flags.slice(0, 16),
      nextDisabled: nb ? !btnEnabled(nb) : null,
      nextClass: nb ? String(nb.className || '') : null,
      invalidControls: auditInvalidControls().map(function (d) { return d.text; }),
      validationTexts: validationTexts(),
      ngSelectDisplays: all('ng-select').filter(visible).map(function (sel) {
        var nm = sel.getAttribute('formcontrolname') || sel.id || 'ng-select';
        return nm + ' = "' + String(ngSelectDisplay(sel) || '').replace(/\s+/g, ' ').trim() + '"';
      })
    };
  }
  /* Every visible validation-flavoured text on the page (not only
     the "is Required" flags): anything that says required / invalid /
     error / must, trimmed and capped — SOS sometimes explains a stuck
     step in words that are not flags. */
  function validationTexts() {
    var out = [];
    vis('div,span,p,label,small,li,strong,em,td').forEach(function (e) {
      if (e.closest && e.closest('#cap-banner')) return;
      var t = (e.textContent || '').replace(/\s+/g, ' ').trim();
      if (!t || t.length > 160) return;
      if (!/required|invalid|error|must/i.test(t)) return;
      if (out.indexOf(t) < 0) out.push(t);
    });
    return out.slice(0, 8);
  }

  /* ================= v1.7 — per-control validity audit =============
     Angular marks every invalid form control in its own classes —
     ng-invalid / is-invalid, or aria-invalid="true" — EVEN WHEN the
     page shows no error text for it (the v1.5.1 real pass: 17/17
     fields filled, zero flags, Next dead). After a step is filled,
     this audit scans ALL of the step's controls (inputs, textareas,
     native selects, ng-select hosts, [formcontrolname] hosts),
     skipping disabled controls (Angular excludes them from validity)
     and the filter inputs inside an ng-select (their host carries
     the state). Radio/checkbox groups are counted once, and a group
     with a checked member counts as satisfied. Each control still
     marked invalid gets ONE remedy round by type and the step is
     re-audited; what remains is returned so the runner can stop and
     NAME it. A remedy NEVER changes the applicant's answer: an
     ng-select is re-picked at the value it already SHOWS, an input
     re-commits the value it already HOLDS, a radio remedy only
     re-fires the already-checked option. */
  function controlMarkedInvalid(el) {
    var cls = (el && typeof el.className === 'string') ? el.className : '';
    if (/(^|\s)(ng-invalid|is-invalid|is-invalid-time)(\s|$)/.test(cls)) return true;
    return !!(el && el.getAttribute && el.getAttribute('aria-invalid') === 'true');
  }
  function describeControl(el) {
    var kind = el.tagName === 'NG-SELECT' ? 'ng-select' : String(el.tagName || 'control').toLowerCase();
    var id = (el.getAttribute && (el.getAttribute('formcontrolname') || el.getAttribute('name') || el.getAttribute('id'))) || '';
    if (!id) id = labelText(el) || '';
    if (!id && el.getAttribute) id = el.getAttribute('placeholder') || '';
    var val = '';
    if (el.tagName === 'NG-SELECT') val = String(ngSelectDisplay(el) || '').replace(/\s+/g, ' ').trim();
    else if (el.value !== undefined) val = String(el.value || '');
    var cls = (typeof el.className === 'string') ? el.className : '';
    return {
      el: el, kind: kind, id: id || '(unnamed)', value: val,
      text: kind + (id ? ' "' + id + '"' : '') + ' [class: ' + cls.slice(0, 120) + ']' +
        (val ? ' value="' + val.slice(0, 60) + '"' : ' (no value shown)')
    };
  }
  function auditInvalidControls() {
    var out = [], groupSeen = {};
    var els = all('input, textarea, select, ng-select, app-new-date-picker, [formcontrolname]');
    for (var i = 0; i < els.length; i++) {
      var el = els[i];
      if (el.disabled) continue;
      if (!visible(el)) continue;
      if (el.closest && el.closest('#cap-banner')) continue;
      if (el.tagName !== 'NG-SELECT' && el.closest && el.closest('ng-select')) continue;
      if (!controlMarkedInvalid(el)) continue;
      var type = (el.getAttribute && (el.getAttribute('type') || '')).toLowerCase();
      if (type === 'radio' || type === 'checkbox') {
        var gk = type + ':' + (el.getAttribute('name') || el.id || i);
        if (groupSeen[gk]) continue;
        groupSeen[gk] = true;
        if (el.name && all('input[name="' + el.name + '"]').some(function (r) { return r.checked; })) {
          /* the group HAS a chosen member; a lingering mark on an
             unchecked sibling is not the group's state */
          if (type === 'radio') continue;
        }
      }
      out.push(describeControl(el));
    }
    return out;
  }
  async function remedyNgSelect(desc) {
    var sel = desc.el;
    var ns = wrapNgSelect(sel);
    if (ns.disabled) return false;
    var target = String(ngSelectDisplay(sel) || '').replace(/\s+/g, ' ').trim();
    if (!target) {
      /* nothing painted at all — the known case is the phone block's
         country selector: re-run its dedicated filler */
      var node = sel;
      for (var up = 0; up < 6 && node; up++) {
        node = node.parentElement;
        if (!node || !node.querySelector) break;
        var tel = node.querySelector('input[type="tel"]');
        if (tel) { await fillCountryNgSelect(tel); break; }
      }
      return !controlMarkedInvalid(sel);
    }
    /* the reserve technique: reopen, genuinely type the filter, Enter */
    await closePanels();
    var opened = await openNgSelect(ns, []);
    if (opened && ns.input) {
      var first = String(target).trim().split(/\s+/)[0];
      await typeText(ns.input, first, false);
      await sleep(400);
      keyEvent(ns.input, 'keydown', 'Enter');
      keyEvent(ns.input, 'keypress', 'Enter');
      keyEvent(ns.input, 'keyup', 'Enter');
      await sleep(700);
      if (!controlMarkedInvalid(sel)) { await closePanels(); return true; }
      var opt = findPanelOptionNorm(target);
      if (opt) { pointerTap(opt); await sleep(700); }
    }
    await closePanels();
    return !controlMarkedInvalid(sel);
  }
  async function remedyControl(desc) {
    var el = desc.el;
    try {
      if (desc.kind === 'ng-select' || el.tagName === 'NG-SELECT') return await remedyNgSelect(desc);
      var type = (el.getAttribute && (el.getAttribute('type') || '')).toLowerCase();
      if (type === 'radio' || type === 'checkbox') {
        var group = el.name ? all('input[name="' + el.name + '"]') : [el];
        var chosen = group.filter(function (r) { return r.checked; })[0];
        if (type === 'radio' && !chosen) return false; /* never guess an answer */
        var srcEl = chosen || el;
        var lab = (srcEl.closest && srcEl.closest('label')) ||
          (srcEl.id ? document.querySelector('label[for="' + srcEl.id + '"]') : null);
        if (lab) { lab.click(); await sleep(400); }
        else if (type === 'checkbox' && !el.checked) { clickOption(el); await sleep(300); }
        else { fire(srcEl, 'change'); await sleep(300); }
        return !controlMarkedInvalid(el);
      }
      if (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT') {
        /* native setter + the full event sequence + blur: re-commit
           the value the control already holds */
        try { el.focus(); } catch (e) {}
        nativeSet(el, el.value);
        fire(el, 'input'); fire(el, 'change'); fire(el, 'blur');
        try { el.blur(); } catch (e) {}
        await sleep(500);
        return !controlMarkedInvalid(el);
      }
    } catch (e) {}
    return !controlMarkedInvalid(el);
  }
  async function auditAndRemedy(step) {
    var before = auditInvalidControls();
    if (!before.length) {
      FILL_REPORT.push('Step ' + (step + 1) + ' · Validity audit: 0 controls marked invalid by SOS (ng-invalid/is-invalid scan).');
      return { still: [] };
    }
    FILL_REPORT.push('Step ' + (step + 1) + ' · Validity audit: ' + before.length +
      ' control(s) still marked invalid by SOS although no error text is shown: ' +
      before.map(function (d) { return d.text; }).join('; '));
    for (var i = 0; i < before.length; i++) {
      var ok = await remedyControl(before[i]);
      FILL_REPORT.push('Step ' + (step + 1) + ' · Audit remedy · ' + before[i].text + ': ' + (ok ? 'now VALID' : 'STILL INVALID'));
    }
    await sleep(400);
    var after = auditInvalidControls();
    return { still: after.map(function (d) { return d.text; }) };
  }

  /* ================= v1.8 — Driver License block + reveal loop ====
     The v1.7 REAL pass: every known field committed, the pre-Next
     audit read 0 invalid, and Next stayed disabled=true — SOS's
     Driver License block (photo + appAlphanum number + two
     app-new-date-picker hosts, "issue"/"expire") carries Required
     validation that only EXISTS once the advance is attempted. The
     functions below fill that block from the clone's dl.* data and
     drive the reveal → fill → advance loop used by every step. */

  var DL_DONE = false;

  function dlBlockEl() {
    var b = findBlock(['driver license'], 'input, app-new-date-picker');
    if (b) return b;
    var anchor = document.querySelector('app-new-date-picker, input.appAlphanum');
    if (anchor && visible(anchor)) {
      return blockContaining(anchor, 'input[type="file"], app-new-date-picker, input', 6) || anchor.parentElement;
    }
    return null;
  }

  function pickerKindOf(host) {
    var attrs = [host.getAttribute('formcontrolname'), host.getAttribute('name'), host.getAttribute('id')].join(' ');
    var k = normKey(attrs);
    if (k.indexOf('issue') >= 0) return 'issue';
    if (k.indexOf('expire') >= 0 || k.indexOf('expiration') >= 0) return 'expire';
    var lt = labelText(host);
    if (/issued/.test(lt)) return 'issue';
    if (/expir/.test(lt)) return 'expire';
    return '';
  }

  async function fillDatePickerHost(host, val) {
    /* app-new-date-picker is a custom component — inspect its REAL
       structure at runtime and fill what it actually renders:
       one inner input (typed in full with the proven date path),
       three segment inputs (MM / DD / YYYY typed one by one), or
       native selects (setter + change). Returns true only when the
       value verifiably landed inside the component. */
    var formatted = String(val || '');
    if (digits(formatted).length !== 8) return false;
    var inputs = all('input', host).filter(function (e) {
      return ['hidden', 'file', 'checkbox', 'radio', 'submit', 'button'].indexOf((e.getAttribute('type') || '').toLowerCase()) < 0 && visible(e);
    });
    if (inputs.length === 1) {
      var ok = await setDate(inputs[0], formatted, null);
      await sleep(300);
      if (ok && inputs[0].value === formatted) return true;
      /* the model may live on the host: nudge a change through it too */
      fire(host, 'change');
      await sleep(200);
      return inputs[0].value === formatted && !controlMarkedInvalid(host);
    }
    if (inputs.length >= 3) {
      var parts = formatted.split('/');
      var okSeg = true;
      for (var i = 0; i < 3; i++) {
        await typeText(inputs[i], parts[i], true);
        if (digits(inputs[i].value) !== digits(parts[i])) okSeg = false;
      }
      fire(host, 'change');
      await sleep(300);
      return okSeg;
    }
    var sels = all('select', host).filter(visible);
    if (sels.length >= 3) {
      var p = formatted.split('/');
      var want = [parseInt(p[0], 10), parseInt(p[1], 10), parseInt(p[2], 10)];
      for (var s = 0; s < 3; s++) {
        var opts = all('option', sels[s]);
        var hit = null;
        for (var o = 0; o < opts.length; o++) {
          if (parseInt(opts[o].value, 10) === want[s] || parseInt(opts[o].textContent, 10) === want[s]) { hit = opts[o]; break; }
        }
        if (!hit) return false;
        nativeSet(sels[s], hit.value);
        fire(sels[s], 'input'); fire(sels[s], 'change');
      }
      await sleep(300);
      return true;
    }
    return false;
  }

  /* ================= v1.9 — the Driver License PHOTO hunt =======
     The v1.8 REAL pass (fill report pasted 2026-11-29T04:10Z):
     the 14 known fields, the license NUMBER and BOTH picker dates
     committed through the reveal loop — and the pass still stopped
     at "Photo is Required", with NO photo line in the report at
     all. Reading the v1.8 code against that report: its photo
     section ran only inside fillDLBlock, only when the clone
     carried photoData (silence when it did not), and only looked
     for the file input INSIDE the block element it had located —
     the same block that, on the real page, did not even contain
     the date pickers (the generic reveal loop filled those). And
     once DL_DONE was set, the reveal rounds never retried the
     photo: the photo has no audit-visible control, it exists only
     as a "Photo is Required" TEXT, so the audit loop cannot see it.
     The hunt below therefore runs whenever the step carries the
     block — at block fill and in EVERY reveal round — and:
       0. DECLARES the clone datum's state out loud the first time
          the block is met (present, ~NN KB / MISSING). A missing
          datum stops the pass NAMED — never in silence again.
       a. Tries EVERY input[type=file] in the step — hidden ones
          included — license/card-context inputs first, with the
          DataTransfer injection already proven.
       b. If no file input commits: dispatches dragenter/dragover/
          drop with a DataTransfer carrying the File onto the
          "Take Photo" component and its dropzone. NEVER a click
          on "Take Photo" — in the hidden WebView that would open
          the native picker and hang the pass.
       c. If nothing commits: dumps the photo block's outerHTML
          (trimmed) into the report and the pass stops naming
          Photo — the next fix is built on the real structure. */

  var DL_PHOTO_DONE = false;
  var DL_PHOTO_STATE_LOGGED = false;
  var DL_PHOTO_MISSING = false;
  var DL_PHOTO_DUMPED = false;
  var DL_PHOTO_TRIES = 0;
  var DL_NOCARD_LOGGED = false;

  function photoFlagPresent() {
    return flagTexts().some(function (t) { return /photo is required/i.test(t); });
  }

  function dlPhotoStateLine(rep, demand) {
    if (!DL_PHOTO_STATE_LOGGED) {
      DL_PHOTO_STATE_LOGGED = true;
      var pd = (D.dl || {}).photoData;
      if (pd) {
        var b64 = String(pd).split(',')[1] || '';
        var kb = Math.max(1, Math.round(b64.length * 3 / 4 / 1024));
        FILL_REPORT.push('Step ' + (rep.step + 1) + ' · Driver License photo data: present in clone data, ~' + kb + ' KB — the hunt for SOS\'s photo control follows.');
      } else {
        FILL_REPORT.push('Step ' + (rep.step + 1) + ' · Driver License photo data: MISSING in clone data — SOS requires the license card photo on this step and the app holds none for this applicant.');
      }
    }
    if (demand && !(D.dl || {}).photoData) DL_PHOTO_MISSING = true;
  }

  function photoCtxScore(el, block) {
    var s = 0;
    if (block && block.contains(el)) s += 4;
    var wrap = el.closest('div,section,li,td,fieldset');
    var ctx = norm((blockHeadingText(el) || '') + ' ' + (labelText(el) || '') + ' ' +
      (el.getAttribute('name') || '') + ' ' + (el.id || '') + ' ' +
      (wrap ? String(wrap.textContent || '').slice(0, 120) : ''));
    if (/driver|license|licence/.test(ctx)) s += 3;
    else if (/card|photo/.test(ctx)) s += 2;
    return s;
  }

  function findTakePhotoEl() {
    var els = all('button, a, span, div, label, p');
    for (var i = 0; i < els.length; i++) {
      var t = norm(els[i].textContent);
      if ((t === 'take photo' || t.indexOf('take photo') === 0) && els[i].children.length <= 2) return els[i];
    }
    return null;
  }

  function fireDropSequence(target, file) {
    var dt = new DataTransfer();
    dt.items.add(file);
    ['dragenter', 'dragover', 'drop'].forEach(function (type) {
      var ev;
      try { ev = new DragEvent(type, { bubbles: true, cancelable: true }); }
      catch (e) { try { ev = document.createEvent('Event'); ev.initEvent(type, true, true); } catch (e2) { return; } }
      try { Object.defineProperty(ev, 'dataTransfer', { value: dt }); } catch (e) {}
      try { target.dispatchEvent(ev); } catch (e) {}
    });
  }

  function dlCardPhotoControlPresent() {
    /* v1.11 — does this step present a CARD photo control at
       all? A file input with license/card context (and NOT the
       profile block's panel input), an upload component or
       dropzone inside the DL block's scope, or a "Take Photo"
       control inside the DL block that is NOT the Credentials
       Information (profile) button. The v1.10 gate let the hunt
       run on the profile step because the credentials component
       that dlBlockEl() locates CONTAINS the profile block, whose
       "Take Photo" text and button are the SELFIE's — the hunt
       chased them, dumped the whole DL block's HTML and told the
       report nothing the profile flow did not settle better. */
    var prof = null;
    try { prof = profileBlockEl(); } catch (e) { prof = null; }
    var block = dlBlockEl();
    var inputs = all('input[type=file]');
    for (var i = 0; i < inputs.length; i++) {
      if (prof && prof.contains(inputs[i])) continue;
      if (photoCtxScore(inputs[i], block) >= 2) return true;
    }
    if (block && block !== prof) {
      var scoped = all('app-photo-upload, [class*="drop"], input[type=file]', block)
        .filter(function (e) { return !(prof && prof.contains(e)); });
      if (scoped.length) return true;
      var tp = all('button, a, span, div, label, p', block).filter(function (e) {
        if (prof && prof.contains(e)) return false;
        var t = norm(e.textContent);
        return (t === 'take photo' || t.indexOf('take photo') === 0) && e.children.length <= 2;
      });
      if (tp.length) return true;
    }
    return false;
  }

  function anyHuntTargetRendered(block) {
    /* v1.12 — is at least one of the hunt's targets actually
       RENDERED (no display:none / hidden ancestor)? The target
       itself may be self-hidden — hunt path (a) legitimately
       injects into a display:none file input — but an ancestor
       subtree SOS has not rendered yet (the DL body before the
       revealing press) makes every target inside it unhuntable.
       Targets mirror dlCardPhotoControlPresent's own search:
       the block's file inputs / upload components / dropzones,
       or — the v1.9 case, the control living outside the
       located block — the step's contextual file inputs. */
    var targets = [];
    if (block) targets = all('input[type=file], app-photo-upload, [class*="drop"]', block);
    if (!targets.length) {
      var prof = null;
      try { prof = profileBlockEl(); } catch (e) { prof = null; }
      targets = all('input[type=file]').filter(function (c) {
        return !(prof && prof.contains(c)) && photoCtxScore(c, block) >= 2;
      });
    }
    return targets.some(function (t) {
      var node = t.parentElement;
      while (node && node !== document.body) {
        if (node.hidden) return false;
        var cs = null;
        try { cs = window.getComputedStyle(node); } catch (e) { cs = null; }
        if (cs && cs.display === 'none') return false;
        node = node.parentElement;
      }
      return true;
    });
  }

  async function attemptDLPhoto(rep) {
    /* One explicit photo attempt. Returns 'filled' | 'missing' |
       'failed' | 'absent'. Every outcome leaves a line in the
       report. */
    /* v1.10 gate, tightened in v1.11: hunt only when this step
       actually presents a CARD photo control (see
       dlCardPhotoControlPresent). A bare "Photo is Required"
       text is NOT enough: on the real page that text can be the
       PROFILE photo's (Credentials Information) — a different
       datum with its own flow (attemptProfilePhoto). When there
       is no card-photo control, the hunt does not run and does
       not dump anything: ONE line in the report says so. */
    if (!dlCardPhotoControlPresent()) {
      if (!DL_NOCARD_LOGGED) {
        DL_NOCARD_LOGGED = true;
        FILL_REPORT.push('Step ' + (rep.step + 1) + ' · Driver License card photo: no card-photo control on this step.');
      }
      return 'absent';
    }
    /* v1.12 gate: presence is not readiness. The v1.12 loop runs
       this hunt BEFORE the first advance of every step — on a
       step whose DL block sits in the DOM unrendered (the
       v1.7-shape step carries it from arrival), the hunt would
       demand a datum for a control SOS has not presented yet
       (stopping a healthy pass as "photo data MISSING"), or
       drop onto an unrendered component and "verify" against a
       flag that simply has not been shown (a false commit that
       silences the real hunt — the opaque control's dump never
       printed). While no hunt target is rendered, the hunt is
       simply not due: it returns 'absent' in silence and the
       reveal brings it back. */
    if (!anyHuntTargetRendered(dlBlockEl())) return 'absent';
    DL_PHOTO_TRIES++;
    dlPhotoStateLine(rep, true);
    var cred = D.dl || {};
    if (!cred.photoData) return 'missing';
    if (DL_PHOTO_DONE) return 'filled';
    if (typeof DataTransfer === 'undefined') {
      rep.add('Driver License photo', false, true, {
        note: 'DataTransfer is NOT available in this WebView — the saved license photo cannot be injected into SOS from inside the app; this piece needs a different approach'
      });
      return 'failed';
    }
    var block = dlBlockEl();

    /* (a) any file input in the step — hidden ones included —
       license/card-context inputs first; if none carries context,
       a LONE file input on the step is the candidate. */
    var inputs = all('input[type=file]');
    var scored = inputs.map(function (el) { return { el: el, s: photoCtxScore(el, block) }; })
      .filter(function (r) { return r.s > 0; })
      .sort(function (a, b) { return b.s - a.s; });
    var candidates = scored.map(function (r) { return r.el; });
    if (!candidates.length && inputs.length === 1) candidates = inputs.slice();
    for (var i = 0; i < candidates.length; i++) {
      var fIn = candidates[i];
      var okA = false;
      try { okA = await injectPhotoAndCrop(fIn, cred.photoData, 'driver-license.jpg'); } catch (e) { okA = false; }
      await sleep(400);
      var hasFile = !!(fIn.files && fIn.files.length === 1);
      if (okA && hasFile) {
        DL_PHOTO_DONE = true;
        rep.add('Driver License photo', true, true, {
          technique: 'DataTransfer injection into the step\'s file input (photo hunt path a)',
          note: 'file assigned (' + (fIn.files[0].name || '') + ', ' + (fIn.files[0].size || 0) + ' bytes, ' + (fIn.files[0].type || '') + ')' +
            (photoFlagPresent() ? ' — SOS still shows "Photo is Required" for now; the advance arbitrates' : ' — "Photo is Required" is gone')
        });
        return 'filled';
      }
    }

    /* (b) no file input committed: drop the File onto the
       "Take Photo" component / its dropzone. NEVER a click. */
    var takeEl = findTakePhotoEl();
    /* v1.10: the first "Take Photo" the scan finds can be the
       PROFILE photo's button (SOS's Credentials Information
       block) — the card hunt NEVER drops the license photo onto
       the applicant's selfie control; that button belongs to
       attemptProfilePhoto below. (On the real page this is
       exactly what the v1.9 hunt's path (b) aimed at.) */
    var profBlock0 = profileBlockEl();
    if (takeEl && profBlock0 && profBlock0.contains(takeEl)) takeEl = null;
    var comp = null;
    if (takeEl) {
      var node = takeEl;
      for (var up = 0; up < 6 && node; up++) {
        node = node.parentElement;
        if (!node) break;
        if (node.tagName && node.tagName.indexOf('-') > 0) { comp = node; break; }
      }
      if (!comp) comp = takeEl.closest('section, fieldset') || takeEl.parentElement;
    }
    if (comp) {
      var file = null;
      try { file = dataURLtoFile(cred.photoData, 'driver-license.jpg'); } catch (e) { file = null; }
      if (file) {
        var zones = all('*', comp).filter(function (e) {
          return /drop|dz-|dz_|upload|ngx/.test(String(e.className || '')) || /drop/.test(String(e.getAttribute && e.getAttribute('class') || ''));
        });
        var targets = [];
        if (zones.length) targets.push(zones[0]);
        if (targets.indexOf(comp) < 0) targets.push(comp);
        for (var ti = 0; ti < targets.length; ti++) {
          fireDropSequence(targets[ti], file);
          await sleep(700);
          var preview = comp.querySelector('img');
          var named = norm(comp.textContent).indexOf('driver-license') >= 0;
          if (!photoFlagPresent() || (preview && /^(blob:|data:)/.test(preview.getAttribute('src') || '')) || named) {
            DL_PHOTO_DONE = true;
            rep.add('Driver License photo', true, true, {
              technique: 'file drop (dragenter/dragover/drop with DataTransfer) on the "Take Photo" component (photo hunt path b)',
              note: 'the component accepted the dropped file (' + file.name + ', ' + file.size + ' bytes, ' + file.type + ')' +
                (photoFlagPresent() ? ' — "Photo is Required" still shows; the advance arbitrates' : '')
            });
            return 'filled';
          }
        }
      }
    }

    /* (c) nothing committed: dump the photo block's real structure
       (markup only, trimmed) so the next correction is built on
       evidence, then stop named Photo through the normal verdict. */
    if (!DL_PHOTO_DUMPED) {
      DL_PHOTO_DUMPED = true;
      var dumpEl = comp || block || (takeEl && takeEl.parentElement);
      if (dumpEl) {
        FILL_REPORT.push('Step ' + (rep.step + 1) + ' · Driver License photo: no file input and no drop target on this step accepted the photo. Photo block structure (outerHTML, trimmed): ' +
          String(dumpEl.outerHTML || '').replace(/\s+/g, ' ').slice(0, 1500));
      }
    }
    rep.add('Driver License photo', false, true, {
      note: 'photo hunt paths (a) file input and (b) drop did not commit' +
        (DL_PHOTO_DUMPED ? ' — the block structure is dumped in the report' : '')
    });
    return 'failed';
  }

  /* ================= v1.10 — the PROFILE photo (selfie) ========
     The v1.9 REAL pass (fill report pasted 2026-11-29T05:01Z)
     finally SHOWED the blocking control, in the outerHTML its
     path (c) dumped: the "Photo is Required" holding this step
     is NOT the license card photo. It is the applicant's PROFILE
     photo (a selfie) in SOS's <app-application-credentials>
     component ("Credentials Information"), on this SAME step:
     a .profile-container-photo whose <img> still shows
     /assets/media/avatar-image.jpg with class is-invalid-icon,
     a "Take Photo" button, and the text "Please upload a clear
     and recent photo of yourself… Take a selfie now using your
     device's camera, or Upload a photo from your gallery or
     computer… your face fully visible". At rest the block has
     NO input[type=file]: the control materializes only when
     "Take Photo" opens SOS's own web panel/modal. The card
     photo the user uploaded to the clone DID arrive (the v1.9
     report declares it, ~61 KB) — it is a DIFFERENT datum for a
     DIFFERENT control that this step does not present (this
     step's DL block asks only number + issue + expire, all
     already committed on the real page).
     The clone ALREADY collects the selfie as its own datum —
     A.photo ("Your Photo", required by the clone's own
     validation) — and the payload ALREADY carries it as
     D.photoData, DISTINCT from the card's D.dl.photoData. The
     engine simply never aimed it at this block: its only use
     was a generic fallback for an audit-visible file control,
     and this block has none (an <img> placeholder + a text —
     the audit cannot see it, exactly like the card photo).
     The flow below mirrors the card hunt, with its own datum,
     its own state line and its own named stop:
       0. DECLARE the datum (present, ~NN KB / MISSING). A
          missing datum stops the pass NAMED before SOS's
          control is touched at all.
       1. Click THIS block's "Take Photo" button — a plain
          button that opens SOS's web panel; it is NOT a file
          input and does NOT open the native picker. NEVER
          click any input[type=file] anywhere in this flow.
       2. In the panel: if it first asks HOW (Camera vs Upload /
          Gallery / Computer), click the UPLOAD choice (a
          button, never an input); then inject D.photoData into
          the input[type=file] the panel renders, through the
          proven DataTransfer path, and confirm SOS's cropper
          with its Save button (injectPhotoAndCrop).
       3. Verify on the block itself: its <img> no longer shows
          the avatar placeholder and lost is-invalid-icon.
       4. If no panel/input appears: dump what appeared (or the
          block) into the report and stop named Profile Photo —
          no further blind clicks. */

  var PROFILE_PHOTO_DONE = false;
  var PROFILE_PHOTO_STATE_LOGGED = false;
  var PROFILE_PHOTO_MISSING = false;
  var PROFILE_PHOTO_DUMPED = false;

  function profileBlockEl() {
    var comp = document.querySelector('app-application-credentials');
    if (comp) return comp;
    var pc = document.querySelector('.profile-container-photo');
    if (!pc) return null;
    var node = pc;
    for (var up = 0; up < 6 && node; up++) {
      node = node.parentElement;
      if (!node) break;
      if (node.tagName && node.tagName.indexOf('-') > 0) return node;
      if (node.querySelector && node.querySelector('button') && /take photo/i.test(node.textContent || '')) return node;
    }
    return pc.parentElement || pc;
  }

  function profileImgEl(block) {
    if (!block) return null;
    return block.querySelector('.profile-container-photo img') || block.querySelector('img');
  }

  function profilePhotoCommitted() {
    var block = profileBlockEl();
    if (!block) return false;
    var img = profileImgEl(block);
    if (!img) return false;
    var src = img.getAttribute('src') || '';
    if (!src || /avatar-image/i.test(src)) return false;
    if (/(^|\s)is-invalid-icon(\s|$)/.test(String(img.className || ''))) return false;
    return true;
  }

  function profilePhotoNeeded() {
    var block = profileBlockEl();
    if (!block) return false;
    if (profilePhotoCommitted()) return false;
    var img = profileImgEl(block);
    if (img && (/avatar-image/i.test(img.getAttribute('src') || '') ||
      /(^|\s)is-invalid-icon(\s|$)/.test(String(img.className || '')))) return true;
    var leaves = vis('div,span,p,small', block);
    for (var i = 0; i < leaves.length; i++) {
      if (leaves[i].children.length === 0 && /photo is required/i.test(leaves[i].textContent || '')) return true;
    }
    return false;
  }

  function profilePhotoStateLine(rep, demand) {
    if (!PROFILE_PHOTO_STATE_LOGGED) {
      PROFILE_PHOTO_STATE_LOGGED = true;
      if (D.photoData) {
        var b64 = String(D.photoData).split(',')[1] || '';
        var kb = Math.max(1, Math.round(b64.length * 3 / 4 / 1024));
        FILL_REPORT.push('Step ' + (rep.step + 1) + ' · Profile photo data: present in clone data, ~' + kb + ' KB — SOS\'s Credentials Information block asks for the applicant\'s own photo (selfie); the Take Photo flow follows.');
      } else {
        FILL_REPORT.push('Step ' + (rep.step + 1) + ' · Profile photo data: MISSING in clone data — SOS requires a photo of the applicant (selfie) on this step and the app holds none for this applicant.');
      }
    }
    if (demand && !D.photoData) PROFILE_PHOTO_MISSING = true;
  }

  async function attemptProfilePhoto(rep) {
    /* One explicit profile-photo attempt. Returns 'filled' |
       'missing' | 'failed' | 'absent'. Every outcome that meets
       the block leaves a line in the report. */
    var block = profileBlockEl();
    if (!block) return 'absent';
    if (PROFILE_PHOTO_DONE || profilePhotoCommitted()) { PROFILE_PHOTO_DONE = true; return 'filled'; }
    if (!profilePhotoNeeded()) return 'absent';
    profilePhotoStateLine(rep, true);
    if (!D.photoData) return 'missing';
    if (typeof DataTransfer === 'undefined') {
      rep.add('Profile photo', false, true, {
        note: 'DataTransfer is NOT available in this WebView — the saved profile photo cannot be injected into SOS from inside the app; this piece needs a different approach'
      });
      return 'failed';
    }
    var btn = all('button, a', block).filter(function (b) {
      return norm(b.textContent) === 'take photo';
    })[0];
    if (!btn) {
      rep.add('Profile photo', false, true, {
        note: 'no "Take Photo" button found inside SOS\'s Credentials Information block'
      });
      return 'failed';
    }
    var modalSel = '[class*="modal"], [class*="dialog"], [role="dialog"], [class*="crop"], [class*="overlay"], [class*="popup"]';
    var inputsBefore = all('input[type=file]');
    var modalsBefore = all(modalSel);
    btn.click();
    /* wait for SOS's panel: a file input that was NOT on the page
       before the click, or a NEW visible modal-ish container */
    var appeared = await waitFor(function () {
      var fresh = all('input[type=file]').filter(function (i) { return inputsBefore.indexOf(i) < 0; });
      if (fresh.length) return { input: fresh[0] };
      var mods = all(modalSel).filter(function (m) { return modalsBefore.indexOf(m) < 0 && visible(m); });
      for (var i = 0; i < mods.length; i++) {
        var inp = mods[i].querySelector('input[type=file]');
        if (inp) return { input: inp, modal: mods[i] };
      }
      return mods.length ? { modal: mods[0] } : null;
    }, 7000);
    var input = appeared && appeared.input;
    var modal = appeared && appeared.modal;
    if (!input) {
      /* the panel may ask HOW first: choose the file-upload
         option (a BUTTON — clicking an input[type=file] itself
         is forbidden: it would open the native picker inside
         the hidden WebView and hang the pass) */
      var scope = modal || document;
      var opt = all('button, a', scope).filter(visible).filter(function (b) {
        var t = norm(b.textContent);
        return /upload|gallery|computer|browse/.test(t) && !/camera|selfie|take/.test(t);
      })[0];
      if (opt) {
        opt.click();
        input = await waitFor(function () {
          var fresh = all('input[type=file]').filter(function (i) { return inputsBefore.indexOf(i) < 0; });
          return fresh.length ? fresh[0] : null;
        }, 7000);
      }
    }
    if (!input) {
      if (!PROFILE_PHOTO_DUMPED) {
        PROFILE_PHOTO_DUMPED = true;
        var dumpEl = modal || block;
        FILL_REPORT.push('Step ' + (rep.step + 1) + ' · Profile photo: "Take Photo" was clicked but SOS rendered no upload panel with a file input. Structure (outerHTML, trimmed): ' +
          String(dumpEl.outerHTML || '').replace(/\s+/g, ' ').slice(0, 1500));
      }
      rep.add('Profile photo', false, true, {
        note: 'SOS\'s Take Photo panel did not render a file input the engine can inject into — its structure is dumped in the report'
      });
      return 'failed';
    }
    var ok = false;
    try { ok = await injectPhotoAndCrop(input, D.photoData, 'profile-photo.jpg'); } catch (e) { ok = false; }
    await sleep(500);
    if (profilePhotoCommitted() || !profilePhotoNeeded()) {
      PROFILE_PHOTO_DONE = true;
      rep.add('Profile photo', true, true, {
        technique: '"Take Photo" panel — DataTransfer injection of the clone\'s profile photo into the panel\'s file input + cropper Save',
        note: 'SOS\'s Credentials Information block now shows the uploaded photo — the avatar placeholder and its "Photo is Required" are gone'
      });
      return 'filled';
    }
    rep.add('Profile photo', false, true, {
      note: 'the profile photo was injected into the Take Photo panel but SOS\'s Credentials Information block still shows the avatar placeholder' + (ok ? '' : ' (the injection itself did not confirm)')
    });
    return 'failed';
  }

  async function fillDLBlock(rep) {
    /* Fill SOS's Driver License block (photo + number + issue/expire
       pickers) from the clone's dl.* data, on whatever step presents
       it. Returns true when the block was present with usable
       controls and at least one piece committed. When the block is
       present but its controls are not rendered yet (SOS reveals
       them on validation), it only notes that — the reveal loop
       calls this again the moment they exist. */
    var cred = D.dl || {};
    if (!cred.number && !cred.issued && !cred.expiration && !cred.photoData) return false;
    var block = dlBlockEl();
    if (!block) return false;
    var numEl = block.querySelector('input.appAlphanum') ||
      findField(['license/certification', 'license number', 'certification number', 'license'], block, 'text');
    var pickers = all('app-new-date-picker', block);
    var usable = (numEl && visible(numEl)) || pickers.some(function (h) { return visible(h); });
    if (!usable) {
      /* v1.11: the photo datum's state line belongs to the card
         hunt — it is only owed when this step presents a card
         photo control at all (on the profile step it printed
         "the hunt follows" for a hunt that has nothing to hunt). */
      if (dlCardPhotoControlPresent()) dlPhotoStateLine(rep, false);
      FILL_REPORT.push('Step ' + (rep.step + 1) + ' · Driver License block: present on this step, but its controls are not rendered yet — SOS reveals them when it validates; the reveal loop will fill them then.');
      return false;
    }
    DL_DONE = true;
    var anyOk = false;

    /* number — the proven text path (execCommand; setter + events +
       blur in reserve), on the appAlphanum input */
    if (cred.number) {
      setLast('', '');
      var okNum = numEl ? await setText(numEl, cred.number, {}) : false;
      rep.add('Driver License number', okNum, true,
        numEl ? lastDetail(null, numEl) : { note: 'no license-number input found inside the Driver License block' });
      if (okNum) anyOk = true;
    }

    /* issued / expiration — the app-new-date-picker hosts, told
       apart by formcontrolname/name/label, DOM order as the reserve */
    var byKind = { issue: null, expire: null };
    pickers.forEach(function (h) {
      var k = pickerKindOf(h);
      if (k && !byKind[k]) byKind[k] = h;
    });
    var unassigned = pickers.filter(function (h) { return h !== byKind.issue && h !== byKind.expire; });
    if (!byKind.issue && unassigned.length) byKind.issue = unassigned.shift();
    if (!byKind.expire && unassigned.length) byKind.expire = unassigned.shift();
    async function fillPicker(kind, val, label) {
      if (!val) return;
      var host = byKind[kind];
      if (!host) {
        var el = findField(kind === 'issue' ? ['issued date', 'issued'] : ['expiration date', 'expiration', 'expires'], block, 'date');
        if (!el) {
          rep.add(label, false, true, { note: 'no date picker and no date input for this date inside the Driver License block' });
          return;
        }
        setLast('', '');
        var okF = await setDate(el, val, null);
        rep.add(label, okF, true, lastDetail(null, el));
        if (okF) anyOk = true;
        return;
      }
      var ok = await fillDatePickerHost(host, val);
      if (!ok) {
        FILL_REPORT.push('Step ' + (rep.step + 1) + ' · ' + label + ': the app-new-date-picker did not commit "' + val +
          '". Component structure (outerHTML, trimmed): ' +
          String(host.outerHTML || '').replace(/\s+/g, ' ').slice(0, 800));
      }
      rep.add(label, ok, true, {
        technique: 'app-new-date-picker — inner input full typing + blur (setter reserve)',
        note: ok ? '' : 'the component did not commit — its structure is dumped in the line above'
      });
      if (ok) anyOk = true;
    }
    await fillPicker('issue', cred.issued, 'Driver License issued date');
    await fillPicker('expire', cred.expiration, 'Driver License expiration date');

    /* photo — v1.9: the full hunt (datum state declared out loud,
       any file input in the step, drop on the "Take Photo"
       component, structure dump if nothing commits). */
    var photoRes = await attemptDLPhoto(rep);
    if (photoRes === 'filled') anyOk = true;
    return anyOk;
  }

  /* ================= v1.13 — THE LAST NAMED GAP, CLOSED ======
     The v1.12 REAL pass (fill report pasted 2026-11-29T08:42Z)
     is the general loop's proof on the real page: the 14 fields,
     the DL block, the profile photo, the FULL eligibility
     section (Next even reached disabled=false behind it), then
     a skills section (computer_skill_level, sos_app, golf_car)
     and a background section (work_company, convicted) — every
     one filled by the general path from the clone. The pass
     stopped on exactly ONE control: fuction_job [sic], "Have
     you a family member currently working on Capitol Security
     Services, Inc.?" — a question the clone answered only as
     free text, which cannot answer a Yes/No radio. v1.13:
       (1) the clone asks it as a required Yes/No (familyMember)
           with the employee name(s) (familyNames) when Yes —
           a legacy free-text answer migrates to Yes + names;
       (2) the engine maps it twice over: the FCN alias
           fuctionjob → familyMember and the question phrase
           "family member currently working", and a names text
           control under that question takes familyNames;
       (3) inventory hygiene, from the same real report: a
           checkbox group with a checked member is answered —
           its unchecked siblings (the unchosen days) no longer
           land in the missing list, and a day group counts
           once; a [formcontrolname] host that merely wraps a
           real control is no longer typed at ("mobile: FAILED"
           after the number had already committed inside it),
           and a control resolving to a phone datum is typed
           digit by digit whatever its own type claims;
       (4) the advance loop's safety cap rises 8 → 12 rounds —
           the progress gate remains the real stop. */

  /* ================= v1.11 — GENERAL datum resolution =========
     The v1.10 REAL pass (fill report pasted 2026-11-29T05:36Z):
     the profile photo COMMITTED in the real WebView — and the
     step STILL would not advance, because advancing revealed yet
     another hidden section of the SAME step (eligibility &
     availability: work_us, interested, the seven day checkboxes,
     have_smartphone, have_vehicle, availability_start,
     expected_earning). The engine only filled those questions on
     a later step it never reaches, and its reveal loop answered
     every one of them "no clone datum for this control" — the
     clone HAS all seven answers; the loop simply had no mapping
     for radios, checkboxes, that date-picker or that input.
     The user's question — "doesn't the same solution serve for
     ALL the missing fields, so we stop going one by one?" — is
     this section. ONE resolution mechanism, used by the main-pass
     step inventory AND by the reveal loop: a control finds its
     clone datum by
       (1) its own formcontrolname/name, matched exactly against
           the payload's keys (the payload IS the clone's data
           model, key for key);
       (2) a small alias table for the names SOS uses that differ
           from the clone's (work_us → eligible, have_vehicle →
           vehicle, expected_earning → wage…);
       (3) a containment match between the control name and a
           payload key (have_smartphone ∋ smartphone);
       (4) THE TEXT OF ITS OWN QUESTION, matched against the
           clone's questionnaire — the clone stores every answer
           under its question, so a control whose question the
           clone also asks resolves with NO field-specific code
           at all (that is how an uncommissioned control is meant
           to be filled: by the general path, not by a new case).
     A control no path resolves is NOT invented for: it lands in
     the step's single "the app does not collect yet" list. */

  var KEY_BY_NORM = {};
  Object.keys(D).forEach(function (k) { KEY_BY_NORM[normKey(k)] = k; });
  var FCN_ALIASES = {
    workus: 'eligible', interested: 'interest',
    havesmartphone: 'smartphone', havevehicle: 'vehicle',
    availabilitystart: 'startDate',
    expectedearning: 'wage', expectedearnings: 'wage',
    /* v1.13: SOS's own spelling — "fuction_job" [sic] is the
       family-member radio of the v1.12 real pass's final stop */
    fuctionjob: 'familyMember'
  };
  /* The clone's own questionnaire (EN), key phrase → payload
     key. Order matters: the more specific phrase comes first. */
  var QUESTION_KEYS = [
    ['eligible to work', 'eligible'],
    ['documentation to prove', 'eligible'],
    ['are you interested in', 'interest'],
    ['interested in', 'interest'],
    ['comfortable using a smartphone', 'smartphone'],
    ['reliable transportation', 'vehicle'],
    ['transportation to and from work', 'vehicle'],
    ['date available to start', 'startDate'],
    ['available to start', 'startDate'],
    ['expected earnings', 'wage'],
    ['family member currently working', 'familyMember'],
    ['worked for this company', 'workedBefore'],
    ['work for this company', 'workedBefore'],
    ['essential functions', 'essential'],
    ['felony', 'felony'],
    ['computer skill', 'computerLevel'],
    ['sos mobile app', 'sosApp'],
    ['smartphone', 'smartphone'],
    ['golf', 'golfCar'],
    ['availability', 'availability']
  ];
  var DATUM_NAMES = {
    eligible: 'Eligible to work in US', interest: 'Interest',
    availability: 'Availability', smartphone: 'Smartphone reports',
    vehicle: 'Reliable transportation', startDate: 'Date available to start',
    wage: 'Expected earnings', workedBefore: 'Worked for this company',
    felony: 'Felony conviction', essential: 'Essential functions',
    computerLevel: 'Computer skill level', sosApp: 'SOS mobile App',
    golfCar: 'Golf-car', familyMember: 'Family member at Capitol',
    familyNames: 'Family member name(s)'
  };
  /* v1.14 — DEEP payload lookup. datumByKey used to read only
     the payload's TOP level: an answer the payload carries
     under a nested object read as "no clone datum" — a payload
     SHAPE difference masquerading as a missing answer. The
     lookup now searches the whole payload: the top level first
     (the shape the clone builds today), then nested plain
     objects. Arrays are NOT walked — their items are records
     (jobs, extraCreds), not answers. */
  function deepFindKey(key) {
    if (Object.prototype.hasOwnProperty.call(D, key)) return { found: true, value: D[key] };
    var hit = null;
    function walk(obj, depth) {
      if (hit || !obj || typeof obj !== 'object' || Array.isArray(obj) || depth > 3) return;
      var keys = Object.keys(obj);
      for (var i = 0; i < keys.length; i++) {
        if (keys[i] === key) { hit = { found: true, value: obj[keys[i]] }; return; }
        var v = obj[keys[i]];
        if (v && typeof v === 'object' && !Array.isArray(v)) walk(v, depth + 1);
        if (hit) return;
      }
    }
    Object.keys(D).forEach(function (k) {
      var v = D[k];
      if (v && typeof v === 'object' && !Array.isArray(v)) walk(v, 1);
    });
    return hit || { found: false };
  }
  function datumByKey(key) {
    if (!key) return null;
    var f = deepFindKey(key);
    if (!f.found) return null;
    var v = f.value;
    if (v === undefined || v === null || v === '') return null;
    if (Array.isArray(v) && !v.length) return null;
    if (typeof v === 'object' && !Array.isArray(v)) return null; /* dl.*, ref*, jobs… are block data, not a control's datum */
    return { key: key, value: v, name: DATUM_NAMES[key] || key };
  }
  /* v1.14 — THREE-STATE datum knowledge: 'value' (an answer is
     there), 'empty' (the clone COLLECTS the answer — the key is
     present in the payload — but THIS application left it
     blank), 'absent' (the key exists nowhere in the payload:
     the app does not collect it yet). The report keeps the two
     failure kinds apart: an unanswered question is the
     applicant's to complete in the app (the v1.14 completeness
     gate now makes sure it is answered before a pass starts);
     an absent one is the app's to start collecting. */
  function datumKeyState(key) {
    if (!key) return 'absent';
    var f = deepFindKey(key);
    if (!f.found) return 'absent';
    var v = f.value;
    if (v !== null && typeof v === 'object' && !Array.isArray(v)) return 'absent'; /* block data, not an answer key */
    return datumByKey(key) ? 'value' : 'empty';
  }
  /* Presence index over the WHOLE payload (normalized key →
     actual key), top level first — identification counterpart
     of deepFindKey, used only for the absent/empty distinction
     when value resolution came back empty-handed. */
  var DEEP_KEY_BY_NORM = {};
  Object.keys(KEY_BY_NORM).forEach(function (nk) { DEEP_KEY_BY_NORM[nk] = KEY_BY_NORM[nk]; });
  (function buildDeepIndex(obj, depth) {
    if (!obj || typeof obj !== 'object' || Array.isArray(obj) || depth > 3) return;
    Object.keys(obj).forEach(function (k) {
      var nk = normKey(k);
      if (nk && !DEEP_KEY_BY_NORM[nk]) DEEP_KEY_BY_NORM[nk] = k;
      var v = obj[k];
      if (v && typeof v === 'object' && !Array.isArray(v)) buildDeepIndex(v, depth + 1);
    });
  })(D, 0);
  /* Which payload key does this control belong to — identified
     by PRESENCE, not by value: the same four paths as
     resolveGeneralDatum (exact / alias / containment /
     question text), except a key that is present-but-empty
     still identifies its control. Returns the key, or null
     when no path identifies one that exists in the payload. */
  function identifyDatumKey(el) {
    var cands = [];
    [el.getAttribute('formcontrolname'), el.getAttribute('name'), el.getAttribute('id')].forEach(function (a) {
      var k = normKey(a); if (k && cands.indexOf(k) < 0) cands.push(k);
    });
    var i;
    for (i = 0; i < cands.length; i++) {
      var ek = DEEP_KEY_BY_NORM[cands[i]];
      if (ek && datumKeyState(ek) !== 'absent') return ek;
    }
    for (i = 0; i < cands.length; i++) {
      var ak = FCN_ALIASES[cands[i]];
      if (ak && datumKeyState(ak) !== 'absent') return ak;
    }
    var keyNorms = Object.keys(DEEP_KEY_BY_NORM).filter(function (nk) { return nk.length >= 5; })
      .sort(function (a, b) { return b.length - a.length; });
    for (i = 0; i < cands.length; i++) {
      for (var m = 0; m < keyNorms.length; m++) {
        if (cands[i].indexOf(keyNorms[m]) >= 0 || keyNorms[m].indexOf(cands[i]) >= 0) {
          var kk = DEEP_KEY_BY_NORM[keyNorms[m]];
          if (datumKeyState(kk) !== 'absent') return kk;
        }
      }
    }
    var q = '';
    try { q = (questionTextFor(el) + ' ' + labelText(el)).trim(); } catch (e) { q = ''; }
    if (q) {
      for (i = 0; i < QUESTION_KEYS.length; i++) {
        if (q.indexOf(QUESTION_KEYS[i][0]) >= 0 && datumKeyState(QUESTION_KEYS[i][1]) !== 'absent') return QUESTION_KEYS[i][1];
      }
    }
    return null;
  }
  function displayText(s) { return (s || '').replace(/\s+/g, ' ').trim().replace(/\s*\*+$/, '').replace(/:$/, '').trim(); }
  function questionTextFor(el, raw) {
    /* The question a control belongs to: the nearest ancestor
       that holds a label/legend which is not itself an option
       label (option labels wrap their input) and reads like a
       question (not a two-letter option caption). Normalized by
       default (for matching); raw=true returns the label as SOS
       prints it (for the report's "does not collect yet" list). */
    var clean = raw ? displayText : norm;
    var node = el;
    for (var up = 0; up < 7 && node; up++) {
      node = node.parentElement;
      if (!node) break;
      var labs = all('label, legend', node).filter(function (l) {
        if (l.contains(el)) return false;
        if (l.querySelector('input, select, textarea, ng-select, app-new-date-picker')) return false;
        var t = clean(l.textContent);
        return t.length >= 8 && t.length <= 320;
      });
      if (labs.length) return clean(labs[0].textContent);
    }
    return '';
  }
  function resolveGeneralDatum(el) {
    var cands = [];
    [el.getAttribute('formcontrolname'), el.getAttribute('name'), el.getAttribute('id')].forEach(function (a) {
      var k = normKey(a); if (k && cands.indexOf(k) < 0) cands.push(k);
    });
    var i, dk;
    for (i = 0; i < cands.length; i++) {
      dk = datumByKey(KEY_BY_NORM[cands[i]]);
      if (dk) return dk;
    }
    for (i = 0; i < cands.length; i++) {
      dk = datumByKey(FCN_ALIASES[cands[i]]);
      if (dk) return dk;
    }
    var keyNorms = Object.keys(KEY_BY_NORM).filter(function (nk) { return nk.length >= 5; })
      .sort(function (a, b) { return b.length - a.length; });
    for (i = 0; i < cands.length; i++) {
      for (var m = 0; m < keyNorms.length; m++) {
        if (cands[i].indexOf(keyNorms[m]) >= 0 || keyNorms[m].indexOf(cands[i]) >= 0) {
          dk = datumByKey(KEY_BY_NORM[keyNorms[m]]);
          if (dk) return dk;
        }
      }
    }
    var q = (questionTextFor(el) + ' ' + labelText(el)).trim();
    if (q) {
      for (i = 0; i < QUESTION_KEYS.length; i++) {
        if (q.indexOf(QUESTION_KEYS[i][0]) >= 0) {
          dk = datumByKey(QUESTION_KEYS[i][1]);
          if (dk) return dk;
        }
      }
    }
    return null;
  }
  function radioGroupOf(el) {
    var fcn = el.getAttribute('formcontrolname');
    if (fcn) return all('input[type=radio]').filter(function (r) { return r.getAttribute('formcontrolname') === fcn; });
    if (el.name) return all('input[name="' + el.name + '"]');
    return [el];
  }
  function dayGroupOf(el) {
    if (/^\d+_\d+$/.test(el.getAttribute('formcontrolname') || '')) {
      return all('input[type=checkbox]').filter(function (b) { return /^\d+_\d+$/.test(b.getAttribute('formcontrolname') || ''); });
    }
    var box = el.closest('div, fieldset, section');
    if (box) {
      var inBox = all('input[type=checkbox]', box);
      if (inBox.length > 1) return inBox;
    }
    return [el];
  }
  function dayGroupComplete(el, days) {
    var boxes = dayGroupOf(el);
    return (days || []).every(function (d) {
      var b = boxes.filter(function (x) { return optionLabelText(x) === norm(d); })[0];
      return !!(b && b.checked);
    });
  }
  function checkboxDesired(el, data) {
    var nv = norm(data.value);
    if (nv === 'yes' || nv === 'true') return true;
    if (nv === 'no' || nv === 'false') return false;
    return nv === optionLabelText(el);
  }
  function datumReflected(el, data) {
    /* Is the control already showing exactly the clone datum?
       (The dedicated fillers ran before the inventory: what they
       committed is left alone — no duplicate lines, no rewrites.) */
    var v = data.value;
    if (data.kind === 'radio') {
      var t = radioGroupOf(el).filter(function (r) { return optionLabelText(r) === norm(v); })[0];
      return !!(t && t.checked);
    }
    if (data.kind === 'days') return dayGroupComplete(el, v);
    if (data.kind === 'checkbox') return el.checked === checkboxDesired(el, data);
    if (data.kind === 'datepicker') {
      var inp = all('input', el)[0];
      return !!inp && inp.value === String(v);
    }
    if (data.kind === 'select') {
      /* the display may carry more than the datum (the phone
         block's country shows "United States (+1)" for the datum
         "United States") — a prefix containment either way is
         the same answer, already committed */
      var da = normKey(ngSelectDisplay(el)), db = normKey(v);
      return !!da && (da === db || da.indexOf(db) === 0 || db.indexOf(da) === 0);
    }
    if (data.kind === 'phone') return digits(el.value) === digits(v);
    if (data.kind === 'file') return !!(el.files && el.files.length);
    return String(el.value || '') === String(v);
  }
  async function applyDatum(el, data) {
    /* Fill ONE control from its resolved datum with the proven
       technique for its kind. Shared by the reveal loop and the
       step inventory. Returns true only when the technique
       committed. */
    if (data.kind === 'file') {
      if (typeof DataTransfer === 'undefined') return false;
      return await injectPhotoAndCrop(el, data.value, data.filename || 'photo.jpg');
    }
    if (data.kind === 'datepicker') return await fillDatePickerHost(el, data.value);
    if (data.kind === 'select') {
      var ns = wrapNgSelect(el);
      return ngSelectHasValue(el) ? await remedyNgSelect({ el: el }) : await solveNgSelect(ns, data.value, null);
    }
    if (data.kind === 'phone') return await setPhone(el, data.value, null);
    if (data.kind === 'date') return await setDate(el, data.value, null);
    if (data.kind === 'radio') {
      var target = radioGroupOf(el).filter(function (r) { return optionLabelText(r) === norm(data.value); })[0];
      if (!target) return false;
      return await clickRadio(target, null);
    }
    if (data.kind === 'days') {
      var boxes = dayGroupOf(el);
      for (var i = 0; i < data.value.length; i++) {
        var b = boxes.filter(function (x) { return optionLabelText(x) === norm(data.value[i]); })[0];
        if (b && !b.checked) { setLast('', ''); clickOption(b); }
      }
      await sleep(300);
      return dayGroupComplete(el, data.value);
    }
    if (data.kind === 'checkbox') {
      var want = checkboxDesired(el, data);
      if (el.checked !== want) clickOption(el);
      await sleep(300);
      return el.checked === want;
    }
    return await setText(el, data.value, {});
  }
  /* ================================================================
     v1.12 — THE LOOP GOVERNS: PROGRESS ROUNDS, FULL RE-INVENTORY,
     SCROLL + ACTIVE WAIT, AND A HYGIENIC INVENTORY.

     Evidence (v1.11 REAL pass, report 2026-11-29T07:13Z): the
     profile photo committed (round 2 — its retry), the DL block
     committed (round 1) and the step inventory ran in the main
     pass — but the ELIGIBILITY & AVAILABILITY section was never
     filled: at the final stop its controls (work_us, interested,
     the day checkboxes, have_smartphone, have_vehicle,
     availability_start, expected_earning) were still
     ng-untouched ng-pristine — the engine never touched them.
     The evidence supports ONE model: SOS renders this step
     PROGRESSIVELY, section by section. During the main pass the
     section was NOT in the DOM yet (the inventory saw only a
     phone section — Mobile/Home/Work/Other — and Email, and even
     re-tried the already-committed Mobile and re-filled Email).
     After round 2 the advance diagnostics read "controls still
     invalid: none · validation texts: none" with Next still
     disabled — a snapshot taken BEFORE the new section finished
     rendering — and round 3 found nothing to fill; the final
     stop's own re-scan found the section, rendered and invalid.
     The three fixed rounds were spent (DL, photo, nothing)
     before the section existed for the engine.

     The v1.12 corrections, on top of the v1.11 engine (inventory,
     general resolution, single missing list and the profile-photo
     flow — including its retry — are all kept):
     1. EVERY advance round re-runs the FULL step inventory, not
        just the invalid audit: scroll the step through the
        viewport (top→bottom→top) to force intersection-lazy
        sections to render, wait briefly, inventory and fill
        everything fillable, then try to advance. The DL block
        and the profile photo ride this same cycle.
     2. Rounds run on PROGRESS, not a fixed count: continue while
        a round commits at least one NEW control or the step's
        state changes; safety cap 8 rounds. The stop — only when
        a full round commits nothing new AND the advance still
        fails — names what remains, re-scanned at that moment.
     3. ACTIVE WAIT after every advance attempt: before any
        "nothing invalid" diagnosis, poll the DOM up to ~4 s
        (every 500 ms) for a step change, NEW invalid controls,
        or Next becoming enabled. No more instant snapshots.
     4. HYGIENIC INVENTORY: (a) controls already committed in
        this pass are skipped (the real pass re-tried Mobile —
        "mobile: FAILED" — and re-filled Email); (b) phone
        inputs inside the inventory always use the proven
        digit-by-digit phone technique, never the generic text
        one, and a phone datum already shown by a sibling input
        of the same component is not re-typed into another one;
        (c) the single missing list only names controls SOS
        actually requires (required hint: invalid marks, a
        Required text, or a required marker) — the optional
        Home/Work/Other phones of the real pass are NOT listed
        when SOS does not require them; (d) the list dedupes by
        QUESTION — one question rendered with several internal
        inputs (the real pass's repeated "(unnamed)" entries)
        counts once, across all inventory runs of the pass. */

  /* Controls committed by the inventory in this pass (by
     controlKey) — later inventory runs skip them. */
  var COMMITTED_KEYS = {};
  /* Missing-list entries already printed in this pass, keyed by
     step + question — the single list stays single. */
  var MISSING_SEEN = {};
  /* v1.14 — missing-list CANDIDATES, collected by the inventory
     but NOT printed by it. The v1.13 real pass printed its list
     MID-ROUND, from the inventory, before the same round's
     remedies committed the availability day — and so named
     Wednesday/Thursday/Saturday as "does not collect yet" in a
     pass where the days were in fact answered moments later.
     The list is now computed ONCE per round, at the round's
     END (flushMissingList, after the remedies), from the final
     state: a candidate whose control shows its answer by then
     is dropped, and the availability day boxes count as ONE
     group — if any day committed, no day is named; if none
     did, "Availability" is named once. */
  var PENDING_MISSING = [];

  /* A stable identity for a control (or its group): radio groups
     and the availability day group key by their shared name;
     everything else by formcontrolname/name/id, falling back to
     the control's question text. */
  function controlKey(el) {
    if (!el || !el.getAttribute) return null;
    var type = (el.getAttribute('type') || '').toLowerCase();
    var fcn = el.getAttribute('formcontrolname') || '';
    var named = fcn || el.getAttribute('name') || el.id || '';
    if (type === 'radio') return 'radio:' + normKey(named);
    if (type === 'checkbox' && /^\d+_\d+$/.test(fcn)) return 'days:availability';
    if (type === 'checkbox') return 'checkbox:' + normKey(named);
    if (named) return 'ctl:' + normKey(named);
    var q = questionTextFor(el) || labelText(el);
    return q ? 'q:' + norm(q) : null;
  }

  /* Scroll the step through the viewport, top → bottom in steps
     → back to the top: sections SOS renders lazily on
     intersection get their chance to exist before the inventory
     looks for them. */
  async function scrollThroughStep() {
    try {
      var doc = document.documentElement;
      var total = Math.max(doc ? doc.scrollHeight : 0, document.body ? document.body.scrollHeight : 0);
      var view = window.innerHeight || 800;
      window.scrollTo(0, 0);
      await sleep(150);
      var stepPx = Math.max(300, Math.floor(view * 0.8));
      for (var y = stepPx; y < total; y += stepPx) {
        window.scrollTo(0, y);
        await sleep(120);
      }
      window.scrollTo(0, total);
      await sleep(150);
      window.scrollTo(0, 0);
      await sleep(150);
    } catch (e) {}
  }

  /* The step's observable state, for progress detection: which
     step, whether Next is enabled, and which controls are
     currently marked invalid. */
  function stepSignature() {
    var inv = auditInvalidControls().map(function (d) { return d.kind + ':' + d.id; }).sort().join(',');
    var nb = nextButton();
    return currentStep() + '|' + (nb ? (btnEnabled(nb) ? 'enabled' : 'disabled') : 'nobtn') + '|' + inv;
  }

  function controlRequiredHint(el) {
    /* Is this control one SOS requires? Signals: the control
       itself carries the required attribute, it is already
       marked invalid, or ITS OWN question carries the required
       asterisk/marker. (The audit and the advance remain the
       arbiters; this decides whether an unfilled control joins
       the step's missing list.)
       v1.12 tightening: the marker must belong to THIS
       control's question — the nearest ancestor that carries a
       question label/legend speaks for the control, and the
       climb stops there. The v1.11 walk (any marker in ANY
       ancestor up to 6 levels) brands every control on a step
       "required", because a whole step section contains many
       questions' asterisks — with the missing list gated on
       this hint, the optional Home/Work/Other phones of the
       real v1.11 pass would still be listed. */
    if (controlMarkedInvalid(el)) return true;
    if (el.hasAttribute && (el.hasAttribute('required') || el.getAttribute('aria-required') === 'true')) return true;
    var node = el;
    for (var up = 0; up < 6 && node; up++) {
      node = node.parentElement;
      if (!node || !node.querySelectorAll) break;
      /* a question label that WRAPS its control and carries
         the marker speaks for it directly */
      if (node.tagName === 'LABEL' && /\*/.test(node.textContent || '')) return true;
      var labs = node.querySelectorAll('label, legend');
      var hasQuestionLabel = false;
      for (var i = 0; i < labs.length; i++) {
        /* option labels wrap their own input — they are not
           the question; only input-free labels are */
        if (labs[i].querySelector('input, select, textarea')) continue;
        hasQuestionLabel = true;
        if (labs[i].querySelector && labs[i].querySelector('.req, .required')) return true;
        if (/\*/.test(labs[i].textContent || '')) return true;
      }
      if (hasQuestionLabel) {
        if (node.querySelector && node.querySelector('.req, .required')) return true;
        break;
      }
    }
    return false;
  }

  async function fillStepInventory(rep) {
    /* v1.11 — THE STEP INVENTORY. Enumerate EVERY control this
       step presents — marked invalid or not, known to the engine
       or not — resolve each one's clone datum by the general
       mechanism, and fill what is not already showing its datum.
       Controls the dedicated fillers already located are theirs
       (skipped); file inputs belong to the photo flows
       (skipped). Every REQUIRED control with NO clone datum is
       named in ONE closing list — so any question the clone does
       not collect yet surfaces ENTIRELY in a single run and is
       added to the clone once, never one per version.
       v1.12: the inventory no longer runs only in the main pass —
       the advance loop re-runs it in EVERY round, after a scroll
       pass, so sections SOS renders progressively are inventoried
       the moment they exist. It is also hygienic (see the v1.12
       section header): controls already committed in this pass
       are skipped, phone data is never re-typed into a sibling
       input of the same component, and the missing list names
       only controls SOS actually requires, deduped by question
       across all runs. Returns the number of controls committed
       NEW in this run — the advance loop's progress signal. */
    var locatedList = Object.keys(LOCATED).map(function (k) { return LOCATED[k]; }).filter(Boolean);
    var locatedKeys = {};
    locatedList.forEach(function (el) { var k = controlKey(el); if (k) locatedKeys[k] = true; });
    var els = all('input, textarea, select, ng-select, app-new-date-picker, [formcontrolname]');
    var seenGroups = {};
    var committed = 0;
    for (var i = 0; i < els.length; i++) {
      var el = els[i];
      if (el.disabled) continue;
      if (!visible(el)) continue;
      if (el.closest && el.closest('#cap-banner')) continue;
      if (el.tagName !== 'NG-SELECT' && el.closest && el.closest('ng-select')) continue;
      /* a date-picker's inner inputs are the host's business —
         the host is enumerated on its own and speaks for them */
      if (el.tagName !== 'APP-NEW-DATE-PICKER' && el.closest && el.closest('app-new-date-picker')) continue;
      /* v1.13: a generic host that merely WRAPS a real control
         (a [formcontrolname] element around a phone component's
         inputs) is a container, not a control — the control
         inside speaks for it. The real v1.12 pass's inventory
         still typed at such a host ("mobile: FAILED") after the
         dedicated filler had committed the number in the input
         inside it. ng-select and the date-picker hosts are
         controls in their own right and stay enumerated. */
      if (el.tagName !== 'INPUT' && el.tagName !== 'TEXTAREA' && el.tagName !== 'SELECT' &&
          el.tagName !== 'NG-SELECT' && el.tagName !== 'APP-NEW-DATE-PICKER' &&
          el.querySelector && el.querySelector('input, textarea, select')) continue;
      var type = (el.getAttribute && (el.getAttribute('type') || '')).toLowerCase();
      if (type === 'hidden' || type === 'file' || type === 'submit' || type === 'button') continue;
      if (locatedList.indexOf(el) >= 0) continue;
      var ck = controlKey(el);
      if (ck && (locatedKeys[ck] || COMMITTED_KEYS[ck])) continue;
      var gk = null;
      if (type === 'radio') gk = 'radio:' + (el.getAttribute('formcontrolname') || el.name || ('idx' + i));
      else if (type === 'checkbox' && /^\d+_\d+$/.test(el.getAttribute('formcontrolname') || '')) gk = 'days:availability';
      else if (type === 'checkbox') gk = 'checkbox:' + (el.getAttribute('formcontrolname') || el.name || ('idx' + i));
      if (gk) { if (seenGroups[gk]) continue; seenGroups[gk] = true; }
      var data = null;
      try { data = cloneDataForControl(el); } catch (e) { data = null; }
      if (!data || !data.value) {
        /* Nothing to fill with: name it in the single list ONLY
           when SOS actually requires this control (marked
           invalid, a Required text, or a required marker) — an
           optional control the clone leaves empty (the real
           pass's Home/Work/Other phones) is not a gap. The entry
           dedupes by QUESTION across the whole pass: one
           question rendered with several internal inputs (the
           real pass's repeated "(unnamed)" entries) counts once. */
        if (controlRequiredHint(el)) {
          /* v1.13 hygiene — a checkbox GROUP with at least one
             box already checked is an ANSWERED question: the
             unchecked siblings are the options the applicant did
             NOT choose, not data the app fails to collect. (The
             real v1.12 pass listed Wednesday / Thursday /
             Saturday — the unchosen days — as "does not collect
             yet" after the chosen days had committed.) And a
             day-pattern group counts ONCE in the list however
             many of its boxes are enumerated.
             v1.14: the candidate is only COLLECTED here — the
             list itself is computed at the END of the round,
             after the remedies, from the final state (see
             PENDING_MISSING / flushMissingList). */
          var isDayBox = type === 'checkbox' &&
            /^\d+_\d+$/.test(el.getAttribute('formcontrolname') || el.getAttribute('name') || '');
          var groupAnswered = false;
          if (type === 'checkbox') {
            var grp = dayGroupOf(el);
            if (grp.length > 1 && grp.some(function (b) { return b.checked; })) groupAnswered = true;
          }
          if (!groupAnswered) {
            var fcn = (el.getAttribute && (el.getAttribute('formcontrolname') || el.getAttribute('name') || el.id)) || '(unnamed)';
            var qtext = questionTextFor(el, true) || labelText(el) || fcn;
            var dk = rep.step + '|' + (isDayBox ? 'days:availability' : norm(qtext));
            /* v1.14: is the missing datum ABSENT from the
               payload (the app does not collect it) or present
               but UNANSWERED in this application? The two are
               named in different lists at flush time. */
            var ik = null;
            try { ik = identifyDatumKey(el); } catch (e) { ik = null; }
            var kind = (ik && datumKeyState(ik) === 'empty') ? 'empty' : 'absent';
            var already = MISSING_SEEN[dk] || PENDING_MISSING.some(function (p) { return p.dk === dk; });
            if (!already) {
              PENDING_MISSING.push({ step: rep.step, dk: dk, el: el, fcn: fcn, qtext: qtext, isDayBox: isDayBox, kind: kind, key: ik });
            }
          }
        }
        continue;
      }
      /* A phone component renders several inputs for ONE field:
         if a sibling input already shows this datum's digits,
         the field is committed — do not type the number into a
         second input of the same component (the real pass's
         "mobile: FAILED" came from exactly that re-try). */
      if (data.kind === 'phone') {
        var wantDigits = digits(data.value);
        var shownElsewhere = false;
        if (wantDigits.length >= 7) {
          var tels = all('input');
          for (var ti = 0; ti < tels.length; ti++) {
            var t2 = tels[ti];
            if (t2 === el) continue;
            var tt = (t2.getAttribute && (t2.getAttribute('type') || '')).toLowerCase();
            if (tt !== 'tel' && !isMaskPlaceholder(t2.getAttribute && t2.getAttribute('placeholder'))) continue;
            if (digits(t2.value) === wantDigits) { shownElsewhere = true; break; }
          }
        }
        if (shownElsewhere) { if (ck) COMMITTED_KEYS[ck] = true; continue; }
      }
      var reflected = false;
      try { reflected = datumReflected(el, data); } catch (e) { reflected = false; }
      if (reflected) { if (ck) COMMITTED_KEYS[ck] = true; continue; }
      setLast('', '');
      var ok = false;
      try { ok = await applyDatum(el, data); } catch (e) { ok = false; }
      await sleep(300);
      if (!ok) { try { ok = datumReflected(el, data); } catch (e) { ok = false; } }
      rep.add(data.name, ok, controlRequiredHint(el), lastDetail(null, el));
      if (ok) { committed++; if (ck) COMMITTED_KEYS[ck] = true; }
    }
    return committed;
  }

  /* Does this control SHOW an answer right now? (For the
     end-of-round missing list: a candidate the round's own
     remedies committed after the inventory collected it is not
     a gap.) A control that left the DOM counts as answered —
     the step moved on without it. */
  function controlShowsAnswer(el) {
    if (!el || !el.isConnected) return true;
    var ck = null;
    try { ck = controlKey(el); } catch (e) { ck = null; }
    if (ck && COMMITTED_KEYS[ck]) return true;
    var type = (el.getAttribute && (el.getAttribute('type') || '')).toLowerCase();
    if (type === 'radio') return radioGroupOf(el).some(function (r) { return r.checked; });
    if (type === 'checkbox') return !!el.checked;
    if ('value' in el) return String(el.value || '').trim() !== '';
    return false;
  }

  /* v1.14 — THE MISSING LIST, computed at the END of a round
     (called from revealFillRound, after every remedy of the
     round has run) from the FINAL state:
     - a candidate whose control now shows its answer is
       dropped silently;
     - the availability day boxes are ONE group: if any day is
       checked at flush time, no day is named; if none is and
       the group is still flagged, "Availability" is named
       once, in the list matching the datum's state;
     - what remains is printed in (at most) two single lists
       per step across the whole pass: answers the app does
       not collect yet, and answers the app collects but this
       application has NOT answered. MISSING_SEEN is marked
       only for what actually prints, so a candidate dropped
       by an early round can still be named by a later one if
       it is genuinely still missing then. */
  function flushMissingList(rep) {
    if (!PENDING_MISSING.length) return;
    var mine = [], rest = [];
    PENDING_MISSING.forEach(function (p) { (p.step === rep.step ? mine : rest).push(p); });
    PENDING_MISSING = rest;
    if (!mine.length) return;
    var absent = [], empty = [];
    var dayCandidates = mine.filter(function (p) { return p.isDayBox; });
    var others = mine.filter(function (p) { return !p.isDayBox; });
    others.forEach(function (p) {
      if (controlShowsAnswer(p.el)) return;
      if (MISSING_SEEN[p.dk]) return;
      MISSING_SEEN[p.dk] = true;
      (p.kind === 'empty' ? empty : absent).push(p.qtext + ' [' + p.fcn + ']');
    });
    if (dayCandidates.length) {
      var grp = [];
      try { grp = dayGroupOf(dayCandidates[0].el); } catch (e) { grp = []; }
      var anyChecked = grp.some(function (b) { return b.checked; });
      var anyInvalid = grp.some(function (b) { return controlMarkedInvalid(b); });
      var dayDk = rep.step + '|days:availability';
      if (!anyChecked && anyInvalid && !MISSING_SEEN[dayDk]) {
        var st = 'absent';
        try { st = datumKeyState('availability'); } catch (e) { st = 'absent'; }
        if (st === 'empty') { MISSING_SEEN[dayDk] = true; empty.push('Availability'); }
        else if (st === 'absent') { MISSING_SEEN[dayDk] = true; absent.push('Availability'); }
        /* st === 'value': the clone HAS days and none committed —
           a fill failure, not a missing datum; the round's own
           COULD NOT FILL lines and the stop name the controls. */
      }
    }
    if (absent.length) {
      FILL_REPORT.push('Step ' + (rep.step + 1) + ' · SOS asks — the app does not collect yet: ' + absent.join('; '));
    }
    if (empty.length) {
      FILL_REPORT.push('Step ' + (rep.step + 1) + ' · SOS asks — the app collects it, but this application has NOT answered it yet: ' + empty.join('; '));
    }
  }

  function cloneDataForControl(el) {
    /* Map a revealed-invalid control to the clone datum that belongs
       in it — by its own identity: formcontrolname/name/id tokens,
       its label, its block heading, its component type. Returns
       { kind, value, name, filename? } or null when the clone holds
       no datum for it (then only the remedy path is tried — the
       engine NEVER invents an answer). */
    var idk = normKey([el.getAttribute('formcontrolname'), el.getAttribute('name'), el.getAttribute('id')].join(' '));
    var lt = labelText(el);
    var head = blockHeadingText(el);
    var ctx = (idk + ' ' + lt + ' ' + head).trim();
    var tag = el.tagName;
    var type = (el.getAttribute('type') || '').toLowerCase();

    if (type === 'file') {
      if (/driver|license/.test(ctx) && D.dl && D.dl.photoData) return { kind: 'file', value: D.dl.photoData, name: 'Driver License photo', filename: 'driver-license.jpg' };
      if (/state id/.test(ctx) && D.stateId && D.stateId.photoData) return { kind: 'file', value: D.stateId.photoData, name: 'State ID photo', filename: 'state-id.jpg' };
      if (/work permit|work authorization/.test(ctx) && D.workPermit && D.workPermit.photoData) return { kind: 'file', value: D.workPermit.photoData, name: 'Work Permit photo', filename: 'work-permit.jpg' };
      if (/armed/.test(ctx) && D.armed && D.armed.photoData) return { kind: 'file', value: D.armed.photoData, name: 'Armed License photo', filename: 'armed-license.jpg' };
      if (/unarmed/.test(ctx) && D.unarmed && D.unarmed.photoData) return { kind: 'file', value: D.unarmed.photoData, name: 'Unarmed License photo', filename: 'unarmed-license.jpg' };
      if (D.photoData) return { kind: 'file', value: D.photoData, name: 'Applicant photo', filename: 'applicant-photo.jpg' };
      return null;
    }
    if (tag === 'APP-NEW-DATE-PICKER') {
      var pk = pickerKindOf(el);
      if (pk === 'issue' && D.dl && D.dl.issued) return { kind: 'datepicker', value: D.dl.issued, name: 'Driver License issued date' };
      if (pk === 'expire' && D.dl && D.dl.expiration) return { kind: 'datepicker', value: D.dl.expiration, name: 'Driver License expiration date' };
      if (/birth|dob/.test(ctx) && D.dob) return { kind: 'datepicker', value: D.dob, name: 'D.O.B' };
      /* v1.11: any other date-picker host (availability_start is
         the proven case) resolves through the general mechanism */
      var gdp = null;
      try { gdp = resolveGeneralDatum(el); } catch (e) { gdp = null; }
      if (gdp) return { kind: 'datepicker', value: gdp.value, name: gdp.name };
      return null;
    }
    if (tag === 'NG-SELECT') {
      var pairs = [
        ['gender', D.gender], ['ethnicity', D.ethnicity], ['state', D.state],
        ['city', D.city], ['county', D.county], ['relationship', D.emRelationship],
        ['country', 'United States']
      ];
      for (var i = 0; i < pairs.length; i++) {
        if ((idk.indexOf(pairs[i][0]) >= 0 || lt.indexOf(pairs[i][0]) >= 0) && pairs[i][1]) {
          return { kind: 'select', value: pairs[i][1], name: pairs[i][0] };
        }
      }
      return null;
    }
    if (type === 'tel' || isMaskPlaceholder(el.getAttribute('placeholder'))) {
      if (/mobile|cell/.test(ctx) && D.mobile) return { kind: 'phone', value: D.mobile, name: 'Mobile Number' };
      if (/home/.test(ctx) && D.homePhone) return { kind: 'phone', value: D.homePhone, name: 'Home Number' };
      if (/work/.test(ctx) && D.workPhone) return { kind: 'phone', value: D.workPhone, name: 'Work Number' };
      if (/other/.test(ctx) && D.otherPhone) return { kind: 'phone', value: D.otherPhone, name: 'Other Number' };
      return null;
    }
    var isDateEl = isDatePlaceholder(el.getAttribute('placeholder')) ||
      el.hasAttribute('ngbdatepicker') || el.hasAttribute('appdategen');
    if (isDateEl || /issued|expir|birth|\bdob\b|date/.test(ctx)) {
      if (/issued/.test(ctx) && D.dl && D.dl.issued) return { kind: 'date', value: D.dl.issued, name: 'Issued Date' };
      if (/expir/.test(ctx) && D.dl && D.dl.expiration) return { kind: 'date', value: D.dl.expiration, name: 'Expiration Date' };
      if (/birth|\bdob\b/.test(ctx) && D.dob) return { kind: 'date', value: D.dob, name: 'D.O.B' };
      if (/start/.test(ctx) && D.startDate) return { kind: 'date', value: D.startDate, name: 'Start Date' };
      if (isDateEl) return null;
    }
    if (/\bappAlphanum\b/.test(el.className || '') || /license|certification/.test(ctx)) {
      if (D.dl && D.dl.number) return { kind: 'text', value: D.dl.number, name: 'Driver License number' };
      return null;
    }
    if (/firstname|first name/.test(ctx) && D.firstName) return { kind: 'text', value: D.firstName, name: 'First Name' };
    if (/lastname|last name/.test(ctx) && D.lastName) return { kind: 'text', value: D.lastName, name: 'Last Name' };
    /* v1.12: a SECONDARY email control takes the secondary
       datum ONLY — the v1.11 branch matched any "email" context
       and poured the PRIMARY email into the secondary field
       (the classic mock's compare caught it: secondaryEmail
       filled with the primary address the clone leaves empty) */
    if (/secondary/.test(ctx) && /email/.test(ctx)) {
      return D.secondaryEmail ? { kind: 'text', value: D.secondaryEmail, name: 'Secondary Email' } : null;
    }
    if (/email/.test(ctx) && (D.primaryEmail || D.email)) return { kind: 'text', value: D.primaryEmail || D.email, name: 'Email' };
    if (/address/.test(ctx) && D.address) return { kind: 'text', value: D.address, name: 'Address' };
    if (/zip|postal/.test(ctx) && D.zip) return { kind: 'text', value: D.zip, name: 'Zip Code' };
    /* v1.13 — the family question's NAMES field: when the
       applicant answered Yes to fuction_job, SOS renders a text
       control for the employee name(s) under the same question.
       A text control whose question (its own, climbed) is the
       family question and that asks for names takes the clone's
       familyNames (the legacy free-text "family" is the fallback
       for drafts saved before the Yes/No existed). The radio
       itself never reaches here — it resolves by alias/question
       in the general fallback below. */
    if (tag === 'TEXTAREA' || type === 'text' || type === '') {
      var fq = '';
      try { fq = questionTextFor(el); } catch (e) { fq = ''; }
      var famCtx = ctx + ' ' + fq;
      if (/family/.test(famCtx) && /name/.test(famCtx) && (D.familyNames || D.family)) {
        return { kind: 'text', value: D.familyNames || D.family, name: 'Family member name(s)' };
      }
    }
    /* v1.11 — GENERAL fallback: radios, checkboxes and any other
       control the specific branches above do not know, resolved
       by control name / alias / containment / its own question
       text against the clone's questionnaire (see
       resolveGeneralDatum). This is the branch that ends the
       "no clone datum for this control" era: work_us, interested,
       have_smartphone, have_vehicle and expected_earning all
       resolve here. */
    var gen = null;
    try { gen = resolveGeneralDatum(el); } catch (e) { gen = null; }
    if (gen) {
      if (type === 'radio') return { kind: 'radio', value: gen.value, name: gen.name };
      if (type === 'checkbox') {
        if (Array.isArray(gen.value)) return { kind: 'days', value: gen.value, name: gen.name };
        return { kind: 'checkbox', value: gen.value, name: gen.name };
      }
      if (tag === 'NG-SELECT' && typeof gen.value === 'string') return { kind: 'select', value: gen.value, name: gen.name };
      if (typeof gen.value === 'string') {
        /* v1.12: a phone-shaped control NEVER takes the generic
           text technique — when its datum resolves generally
           (the payload key "mobile" matching this control's
           name, as in the real pass's "mobile: FAILED" line),
           it is filled with the proven digit-by-digit phone
           technique instead.
           v1.13: the shape test is the DATUM's identity too —
           a control that resolved to one of the clone's phone
           answers (mobile / homePhone / workPhone / otherPhone)
           is a phone control whatever its own type claims, so
           it is typed digit by digit; and once a sibling input
           of its component shows the number, the inventory's
           phone guard skips it in silence instead of reporting
           a FAILED re-try. */
        if (gen.key === 'mobile' || gen.key === 'homePhone' || gen.key === 'workPhone' || gen.key === 'otherPhone' ||
            type === 'tel' || isMaskPlaceholder(el.getAttribute('placeholder'))) {
          return { kind: 'phone', value: gen.value, name: gen.name };
        }
        return { kind: 'text', value: gen.value, name: gen.name };
      }
    }
    return null;
  }

  async function fillRevealedControl(desc) {
    /* One revealed-invalid control: fill it from its clone datum
       with the proven technique for its type; when the clone holds
       no datum for it, fall back to the v1.7 remedy (re-commit the
       value it already shows). */
    var el = desc.el;
    var data = null;
    try { data = cloneDataForControl(el); } catch (e) { data = null; }
    if (!data || !data.value) {
      var okR = await remedyControl(desc);
      if (!okR) {
        /* v1.14: name the failure KIND — an answer the payload
           carries but this application left blank is not "no
           clone datum" (the v1.13 real pass's fuction_job was
           exactly that: collected by the app, unanswered in the
           saved application). */
        var ik = null;
        try { ik = identifyDatumKey(el); } catch (e) { ik = null; }
        if (ik && datumKeyState(ik) === 'empty') {
          return { filled: false, via: 'the app collects this answer ("' + (DATUM_NAMES[ik] || ik) + '") but this application left it UNANSWERED, and the remedy did not take' };
        }
      }
      return { filled: okR, via: okR ? 'remedy — re-committed the value it already showed' : 'no clone datum for this control, and the remedy did not take' };
    }
    var ok = false;
    try {
      if (data.kind === 'file' && typeof DataTransfer === 'undefined') {
        return { filled: false, via: 'DataTransfer is NOT available in this WebView' };
      }
      /* v1.11: the application itself lives in applyDatum now —
         the reveal loop and the main-pass inventory share it. */
      ok = await applyDatum(el, data);
    } catch (e) { ok = false; }
    await sleep(300);
    var validNow = !controlMarkedInvalid(el);
    return {
      filled: !!(ok || validNow),
      via: 'clone datum "' + data.name + '"' + (validNow ? ' — the control is valid now' : ok ? ' — technique committed' : ' — technique did not commit')
    };
  }

  async function revealFillRound(step, rep, descs, roundNo) {
    /* One round of the advance loop. v1.11 shape: name what SOS is
       holding the step with, fill the Driver License block as a
       unit first (its photo has no audit-visible control — it
       only exists as a "Photo is Required" text), then every
       invalid control the fresh audit sees, from its clone datum.
       v1.12: BEFORE any of that, scroll the whole step through
       the viewport and let it settle, then run the FULL STEP
       INVENTORY — SOS renders this step progressively, section
       by section, and a section that only exists since the last
       advance is invisible to an audit of invalid controls until
       its validation activates; the inventory meets it while it
       is still dormant and fills it from the clone. Returns the
       number of controls committed NEW in this round — the
       loop's progress signal. */
    if (descs && descs.length) {
      FILL_REPORT.push('Step ' + (step + 1) + ' · Reveal round ' + roundNo + ': SOS is holding this step' +
        ' with ' + descs.length + ' invalid control(s): ' + descs.map(function (d) { return d.text; }).join('; ') +
        ' — filling from the clone data and retrying.');
    } else {
      FILL_REPORT.push('Step ' + (step + 1) + ' · Reveal round ' + roundNo + ': re-scanning the whole step (scroll + full inventory)' +
        ' — filling anything SOS has rendered since the last pass, then retrying.');
    }
    var committed = 0;
    await scrollThroughStep();
    await sleep(400);
    var triesBefore = DL_PHOTO_TRIES;
    if (!DL_DONE) {
      var dlTried = await fillDLBlock(rep);
      if (dlTried) committed++;
    }
    /* v1.12: the full inventory, in EVERY round — this is the
       piece that meets a progressively-rendered section. */
    var invCommitted = 0;
    try { invCommitted = await fillStepInventory(rep); } catch (e) { invCommitted = 0; }
    committed += invCommitted || 0;
    var fresh = auditInvalidControls();
    for (var i = 0; i < fresh.length; i++) {
      var d = fresh[i];
      if (!controlMarkedInvalid(d.el)) continue;
      var res = await fillRevealedControl(d);
      FILL_REPORT.push('Step ' + (step + 1) + ' · Reveal round ' + roundNo + ' · ' + d.text + ': ' +
        (res.filled ? 'FILLED (' + res.via + ')' : 'COULD NOT FILL (' + res.via + ')'));
      if (res.filled) committed++;
    }
    /* v1.9 — the photo has NO audit-visible control (it exists only
       as a "Photo is Required" text), so the loop above can never
       see it, and once DL_DONE is set fillDLBlock no longer runs:
       hunt the photo explicitly in EVERY round while the step
       carries the block or the flag. (The v1.8 real pass died
       exactly here: round 2 had nothing left to try.) */
    if (!DL_PHOTO_DONE && DL_PHOTO_TRIES === triesBefore && (dlBlockEl() || photoFlagPresent())) {
      var phRes = await attemptDLPhoto(rep);
      if (phRes === 'filled') committed++;
    }
    /* v1.10 — the PROFILE photo, like the card photo, has NO
       audit-visible control (an <img> placeholder plus a text),
       so the loop above can never see it either: attempt it
       explicitly in EVERY round while SOS still demands it.
       (v1.12 keeps this retry exactly as the real v1.11 pass
       proved it: the first attempt injected without confirming
       and the RETRY committed.) */
    if (!PROFILE_PHOTO_DONE && profilePhotoNeeded()) {
      var pfRes = await attemptProfilePhoto(rep);
      if (pfRes === 'filled') committed++;
    }
    /* v1.14: the missing list is computed HERE — at the END of
       the round, after every remedy above has run, from the
       final state of the step (never mid-round again). */
    try { flushMissingList(rep); } catch (e) {}
    await sleep(400);
    return committed;
  }

  async function advanceWithReveal(step, rep, preInvalid) {
    /* The advance loop. v1.8–v1.11 shape: press Next; if the step
       does not move, do NOT stop — fill what the press revealed
       and press again. v1.12 — THE LOOP GOVERNS (see the section
       header): rounds run on PROGRESS, not a fixed count. Each
       round FIRST fills (scroll + full inventory + the DL block +
       the photo flows + every invalid control — round 1 thereby
       absorbs the old pre-press "round 0" for controls the
       pre-Next audit already knew: a button SOS already shows as
       dead is not worth burning a wait on), THEN presses Next.
       The loop continues while a round commits at least one NEW
       control or the step's observable state changes (signature:
       step, Next enabled/disabled, the invalid-control set);
       safety cap 12 rounds (v1.13: raised from 8 — the real
       v1.12 pass spent its eight rounds revealing + filling
       section after section of this one step: DL, photo,
       eligibility, skills, background; the progress gate below
       remains the real stop). It stops only when a full round
       commits nothing new AND the state did not change AND the
       advance still failed — and the stop names what remains,
       re-scanned at that moment. */
    /* v1.9: a MISSING license-photo datum stops the pass at once,
       named — no advance can fix a photo the app does not hold. */
    if (DL_PHOTO_MISSING) return { moved: false, photoMissing: true, diagnostics: collectStepDiagnostics() };
    /* v1.10: same for a MISSING profile-photo (selfie) datum. */
    if (PROFILE_PHOTO_MISSING) return { moved: false, profilePhotoMissing: true, diagnostics: collectStepDiagnostics() };
    var lastDiag = null;
    var prevSig = stepSignature();
    for (var round = 1; round <= 12; round++) {
      var descs = auditInvalidControls();
      var committed = await revealFillRound(step, rep, descs, round);
      if (DL_PHOTO_MISSING) return { moved: false, photoMissing: true, diagnostics: collectStepDiagnostics() };
      if (PROFILE_PHOTO_MISSING) return { moved: false, profilePhotoMissing: true, diagnostics: collectStepDiagnostics() };
      var adv = await advance(step);
      if (adv.moved) return { moved: true };
      lastDiag = adv.diagnostics;
      var sig = stepSignature();
      var progressed = committed > 0 || sig !== prevSig;
      prevSig = sig;
      if (!progressed) break;
    }
    return {
      moved: false,
      diagnostics: lastDiag,
      stillInvalid: auditInvalidControls().map(function (d) { return d.text; })
    };
  }
  async function advance(fromStep) {
    /* v1.12: snapshot the invalid-control set BEFORE the press —
       the active wait below tells "the same controls as before"
       apart from "the press revealed NEW ones". */
    var preInvalid = {};
    auditInvalidControls().forEach(function (d) { preInvalid[d.kind + ':' + d.id] = true; });
    var btn = await waitFor(function () { var b = nextButton(); return btnEnabled(b) ? b : null; }, 12000);
    var revealed = false, nextEnabled = false;
    if (btn) {
      /* JS click first, watched briefly; the full pointer sequence
         follows ONLY if the click alone did not move the step — a
         doubled press can advance a wizard TWICE (the classic mock's
         flow caught exactly that: step 9 was skipped entirely). */
      btn.click();
      var moved = await waitFor(function () {
        var s = currentStep();
        return (s >= 0 && s !== fromStep) ? s : null;
      }, 1500);
      if (moved === null) {
        pointerTap(btn);
        moved = await waitFor(function () {
          var s = currentStep();
          return (s >= 0 && s !== fromStep) ? s : null;
        }, 6000);
      }
      if (moved !== null) return { moved: true };
      /* v1.12 — ACTIVE WAIT: the press may have unlocked a section
         SOS is still rendering (the real v1.11 pass: after round 2
         the diagnostics read "controls still invalid: none ·
         validation texts: none" with Next disabled — a snapshot
         taken BEFORE the new section existed). Before diagnosing
         anything, poll the DOM up to ~4 s, every 500 ms, for one
         of three outcomes: the step changes (moved after all),
         NEW invalid controls appear (the press revealed a
         section), or Next becomes enabled (a dormant section
         finished rendering). Only then is a snapshot honest. */
      var waitUntil = Date.now() + 4000;
      while (Date.now() < waitUntil) {
        await sleep(500);
        var sNow = currentStep();
        if (sNow >= 0 && sNow !== fromStep) return { moved: true };
        var nowInv = auditInvalidControls();
        var hasNew = false;
        for (var ni = 0; ni < nowInv.length; ni++) {
          if (!preInvalid[nowInv[ni].kind + ':' + nowInv[ni].id]) { hasNew = true; break; }
        }
        if (hasNew) { revealed = true; break; }
        var nbA = nextButton();
        if (nbA && btnEnabled(nbA)) { nextEnabled = true; break; }
      }
    }
    /* v1.7: a refused advance dumps EVERYTHING SOS's page can tell
       us into the fill report — the button's own state, the controls
       still marked invalid, every visible validation text, and every
       ng-select display value of the step — so a stop is diagnosed
       from evidence, never from a guess. */
    var diag = collectStepDiagnostics();
    var nbNow = nextButton();
    FILL_REPORT.push('Step ' + (fromStep + 1) + ' · Advance FAILED — diagnostics: ' +
      'Next button: ' + (nbNow
        ? ('text="' + norm(nbNow.textContent || nbNow.value) + '" disabled=' + !btnEnabled(nbNow) +
           ' class="' + String(nbNow.className || '') + '"')
        : 'NOT FOUND') +
      ' · controls still invalid: ' + (diag.invalidControls.length ? diag.invalidControls.join('; ') : 'none') +
      ' · validation texts: ' + (diag.validationTexts.length ? diag.validationTexts.join(' | ') : 'none') +
      ' · ng-select values: ' + (diag.ngSelectDisplays.length ? diag.ngSelectDisplays.join(' | ') : 'none'));
    return { moved: false, diagnostics: diag, revealed: revealed, nextEnabled: nextEnabled };
  }

  /* ================= step fillers ================= */
  function flagStateOf(words, el) {
    if (!words) return '';
    return sosFlagFor(words, el) ? 'STILL PRESENT' : 'GONE';
  }
  function lastDetail(words, el) {
    var d = { technique: LAST.technique, note: LAST.note, flagState: flagStateOf(words, el) };
    setLast('', '');
    return d;
  }
  async function fillText(rep, name, words, val, required, root) {
    if (val === undefined || val === null || val === '') { if (required) rep.add(name, false, true, { note: 'the saved application has no value for this field' }); return false; }
    var el = findField(words, root, 'text');
    if (!el) { rep.add(name, false, required, { note: notFoundNote('text', root) }); return false; }
    LOCATED[name] = el;
    setLast('', '');
    var ok = await setText(el, val, { words: root ? null : words });
    rep.add(name, ok, required, lastDetail(root ? null : words, el));
    return ok;
  }
  async function fillDate(rep, name, words, val, required, root) {
    if (!val) { if (required) rep.add(name, false, true, { note: 'the saved application has no value for this field' }); return false; }
    var el = findField(words, root, 'date');
    if (!el) { rep.add(name, false, required, { note: notFoundNote('date', root) }); return false; }
    LOCATED[name] = el;
    setLast('', '');
    var ok = await setDate(el, val, root ? null : words);
    rep.add(name, ok, required, lastDetail(root ? null : words, el));
    return ok;
  }
  /* A field SOS pre-fills and locks (step 1 names/email arrive DISABLED
     from step 0 on the real page): never rewrite it — verify the page
     holds exactly the payload value. If it is editable after all, fill
     it with the genuine path. */
  async function fillPrefilled(rep, name, words, val) {
    if (!val) { rep.add(name, false, true, { note: 'the saved application has no value for this field' }); return false; }
    var el = findByLabel(words);
    if (!el) { rep.add(name, false, true, { note: 'field not found on the SOS page' }); return false; }
    if (el.disabled || el.readOnly) {
      var ok = norm(el.value) === norm(val);
      rep.add(name, ok, true, { technique: 'prefilled by SOS from step 0 (locked) — verified, not rewritten', note: ok ? '' : 'SOS shows "' + (el.value || '') + '" but the clone says "' + val + '"' });
      return ok;
    }
    setLast('', '');
    var ok2 = await setText(el, val, { words: words });
    rep.add(name, ok2, true, lastDetail(words, el));
    return ok2;
  }
  /* v1.7 — the phone block's country NG-SELECT, filled EXPLICITLY.
     The probe saw it on the real page ("country selector in the phone
     block: <ng-select> display=(empty)") and nobody filled it: an
     unchosen country control can leave the whole Angular form invalid
     — Next dead, NO error text anywhere (the v1.5.1 real-pass stop).
     Target: the clone's own country when it carries one; otherwise
     the option whose NORMALIZED text contains "unitedstates", else
     one containing "+1", else one starting with "us". Returns a note
     for the fill report ('' when the block has no ng-select at all —
     the legacy paths below then apply). The commit sequence uses the
     probe's own techniques: full pointer sequence on the option
     first (the closest thing to a real tap), JS click as reserve,
     and solveNgSelect (filter + Enter included) as the last reserve;
     after each attempt the widget's displayed value arbitrates. */
  async function fillCountryNgSelect(phoneEl) {
    if (!phoneEl) return '';
    var node = phoneEl, selEl = null;
    for (var up = 0; up < 5 && node; up++) {
      node = node.parentElement;
      if (!node || !node.querySelector) break;
      selEl = node.querySelector('ng-select');
      if (selEl) break;
    }
    if (!selEl) return '';
    var ns = wrapNgSelect(selEl);
    if (ns.disabled) return 'country selector present but disabled (a dependency is unmet)';
    if (ngSelectHasValue(selEl)) {
      return 'country selector already set to "' + String(ngSelectDisplay(selEl)).replace(/\s+/g, ' ').trim() + '" — left as it was';
    }
    /* read the REAL options first: the choice is made from what SOS
       actually offers, never from a guessed label */
    await closePanels();
    var opened = await openNgSelect(ns, []);
    var labels = opened ? panelLabels() : [];
    var target = null, li;
    if (D.country) {
      var wantC = normKey(D.country);
      for (li = 0; li < labels.length; li++) if (normKey(labels[li]) === wantC) { target = labels[li]; break; }
      if (!target) for (li = 0; li < labels.length; li++) if (normKey(labels[li]).indexOf(wantC) >= 0) { target = labels[li]; break; }
    }
    if (!target) for (li = 0; li < labels.length; li++) if (normKey(labels[li]).indexOf('unitedstates') >= 0) { target = labels[li]; break; }
    if (!target) for (li = 0; li < labels.length; li++) if (labels[li].indexOf('+1') >= 0) { target = labels[li]; break; }
    if (!target) for (li = 0; li < labels.length; li++) if (normKey(labels[li]).indexOf('us') === 0) { target = labels[li]; break; }
    await closePanels();
    if (!target) {
      return 'country selector: NO U.S. option among what SOS offers (' + (labels.slice(0, 12).join(' | ') || 'no options rendered') + ') — left unset';
    }
    function countryCommitted() {
      return normKey(ngSelectDisplay(selEl)) === normKey(target) || ngSelectHasValue(selEl);
    }
    /* (c) full pointer sequence on the option */
    await openNgSelect(ns, []);
    var optP = findPanelOptionNorm(target);
    if (optP) {
      try { optP.scrollIntoView({ block: 'center' }); } catch (e) {}
      await sleep(150);
      pointerTap(optP);
      await sleep(700);
      if (countryCommitted()) { await closePanels(); return 'country selector set to "' + target + '" (full pointer sequence on the option)'; }
    }
    /* (a) JS click on the option */
    if (!openPanel()) await openNgSelect(ns, []);
    var optJ = findPanelOptionNorm(target);
    if (optJ) {
      optJ.click();
      await sleep(700);
      if (countryCommitted()) { await closePanels(); return 'country selector set to "' + target + '" (JS click on the option)'; }
    }
    await closePanels();
    /* last reserve: the full solveNgSelect machinery (filter + Enter) */
    var okS = await solveNgSelect(ns, target, null);
    if (okS && countryCommitted()) return 'country selector set to "' + target + '" (filter + Enter reserve)';
    return 'country selector: could not commit "' + target + '" — left unset';
  }
  /* SOS phone fields can carry a country selector (US by default).
     If one sits next to the phone and is still unset, choose United
     States/+1 first — a perfectly typed number can sit outside SOS's
     model when the country was never chosen. No control (or already
     US) = no-op. v1.4: also handles a CUSTOM country combo in the
     phone's block, not only a native <select>. v1.7: the ng-select
     path (fillCountryNgSelect) runs FIRST — it is the widget the real
     page actually carries — and the chosen option is RETURNED as a
     note so the fill report records it on the phone's own line. */
  async function ensurePhoneCountry(phoneEl) {
    if (!phoneEl) return '';
    var ngNote = '';
    try { ngNote = await fillCountryNgSelect(phoneEl); } catch (e) {}
    if (ngNote) return ngNote;
    var block = phoneEl.closest('div,td,li,section,fieldset');
    if (!block) return '';
    var sels = all('select', block);
    for (var i = 0; i < sels.length; i++) {
      var opts = all('option', sels[i]);
      var hasUS = opts.some(function (o) { return /united states|\+1|usa/i.test((o.textContent || '') + ' ' + (o.value || '')); });
      if (!hasUS) continue;
      var cur = sels[i].options[sels[i].selectedIndex];
      if (cur && /united states|\+1|usa/i.test((cur.textContent || '') + ' ' + (cur.value || ''))) return ''; /* already US */
      for (var j = 0; j < opts.length; j++) {
        if (/united states/i.test(opts[j].textContent || '') || opts[j].value === '+1' || opts[j].value === '1') {
          try { sels[i].focus(); } catch (e) {}
          nativeSet(sels[i], opts[j].value);
          fire(sels[i], 'input'); fire(sels[i], 'change');
          await sleep(200);
          return 'country selector (native) set to "' + String(opts[j].textContent || '').replace(/\s+/g, ' ').trim() + '"';
        }
      }
    }
    /* custom-combo country picker: only when the block actually shows
       an unchosen country selector (mentions "country" + a "Select…"
       placeholder); a block already showing +1/US is left alone */
    var bt = norm(block.textContent);
    if (bt.indexOf('country') >= 0 && bt.indexOf('select') >= 0) {
      try { await solveCombo(['country'], 'United States', { root: block, flagWords: null }); } catch (e) {}
    }
    return '';
  }
  async function fillPhone(rep, name, words, val, required, root) {
    if (!val) { if (required) rep.add(name, false, true, { note: 'the saved application has no value for this field' }); return false; }
    var el = findField(words, root, 'phone');
    if (!el) { rep.add(name, false, required, { note: notFoundNote('phone', root) }); return false; }
    LOCATED[name] = el;
    if (PHONE_CLAIMED.indexOf(el) < 0) PHONE_CLAIMED.push(el);
    /* v1.7: the block's country selector is filled FIRST and its
       outcome (the option chosen) rides on this field's report line */
    var countryNote = el ? await ensurePhoneCountry(el) : '';
    setLast('', '');
    var ok = await setPhone(el, val, root ? null : words);
    if (ok && el && !root && sosFlagFor(words, el)) {
      /* typed fine but SOS still flags it: one more pass with the
         country selector re-checked */
      var retryNote = await ensurePhoneCountry(el);
      if (retryNote) countryNote = retryNote;
      ok = await setPhone(el, val, words);
      if (sosFlagFor(words, el)) ok = false;
    }
    var detail = lastDetail(root ? null : words, el);
    if (countryNote) detail.note = detail.note ? detail.note + ' · ' + countryNote : countryNote;
    rep.add(name, ok, required, detail);
    return ok;
  }
  async function fillCombo(rep, name, words, val, required, root) {
    if (!val) { if (required) rep.add(name, false, true, { note: 'the saved application has no value for this field' }); return false; }
    setLast('', '');
    var ok = await solveCombo(words, val, { root: root, flagWords: root ? null : words });
    var d = lastDetail(root ? null : words, null);
    if (!d.technique) d.technique = 'legacy combo path (native select / non-ng widget)';
    rep.add(name, ok, required, d);
    return ok;
  }
  async function fillYesNo(rep, name, questionWords, val, required) {
    if (!val) { if (required) rep.add(name, false, true, { note: 'the saved application has no value for this field' }); return false; }
    setLast('', '');
    var ok = await answerQuestion(questionWords, val, 'radio');
    var d = lastDetail(questionWords, null);
    if (!d.technique) d.technique = 'radio click';
    rep.add(name, ok, required, d);
    return ok;
  }
  /* Dependent combos (City/County) stay disabled until their parent
     selection commits in SOS's model. Wait — with a floor so the
     framework has time to populate the lists — until the control
     exists and carries no disabled marking. */
  async function waitCombosReady(words, timeoutMs) {
    var floor = sleep(500);
    var ready = await waitFor(function () {
      /* v1.5: after State commits, City/County ng-selects repopulate
         asynchronously — poll until the widget exists and carries no
         disabled marking (up to the caller's 5 s). */
      var ns = findNgSelect(words);
      if (ns) return ns.disabled ? null : ns;
      var ctrl = comboControl(words);
      if (!ctrl) return null;
      var n = ctrl.el;
      for (var up = 0; up < 4 && n; up++) {
        if (n.disabled || (n.getAttribute && n.getAttribute('aria-disabled') === 'true') || /disabled/.test(n.className || '')) return null;
        n = n.parentElement;
      }
      return ctrl;
    }, timeoutMs || 5000);
    await floor;
    return !!ready;
  }

  async function step0(rep) {
    await fillText(rep, 'First Name', ['first name'], D.firstName, true);
    await fillText(rep, 'Last Name', ['last name'], D.lastName, true);
    await fillText(rep, 'Email', ['email'], D.email || D.primaryEmail, true);
    var boxes = vis('input[type=checkbox]');
    var checked = 0;
    for (var i = 0; i < boxes.length; i++) { if (!boxes[i].checked) clickOption(boxes[i]); if (boxes[i].checked) checked++; }
    rep.add('Terms accepted', boxes.length > 0 && checked === boxes.length, true);
  }
  /* STEP 1 — v1.4, in the REAL VISUAL ORDER of the SOS page:
     First Name / Last Name / Email (disabled, prefilled from step 0),
     Mobile Number, D.O.B, Gender, Ethnicity, (Marital Status —
     optional, not collected by the clone), Address, (Address 2 —
     optional, not collected), State, City, County, Zip Code,
     Home/Work/Other phones, Secondary Email, U.S. Citizen, U.S.
     Veteran. State is filled strictly before City and County, whose
     option lists only exist after a real State selection. Every
     required field is verified against SOS's own "is Required" flag
     for it, and the closing sweep re-attempts — with the alternative
     interaction — anything SOS still flags. */
  async function step1(rep) {
    await fillPrefilled(rep, 'First Name', ['first name'], D.firstName);
    await fillPrefilled(rep, 'Last Name', ['last name'], D.lastName);
    await fillPrefilled(rep, 'Email', ['primary email', 'email'], D.primaryEmail || D.email);
    await fillPhone(rep, 'Mobile Number', ['mobile number', 'mobile'], D.mobile, true);
    await fillDate(rep, 'D.O.B', ['d.o.b', 'date of birth', 'dob'], D.dob, true);
    await fillCombo(rep, 'Gender', ['gender'], D.gender, true);
    await fillCombo(rep, 'Ethnicity', ['ethnicity'], D.ethnicity, true);
    await fillText(rep, 'Address', ['address'], D.address, true);
    await fillCombo(rep, 'State', ['state'], D.state, true);
    /* v1.5: City/County lists only repopulate AFTER State commits —
       poll their readiness (options/placeholder change) up to 5 s
       before touching either one. */
    await waitCombosReady(['city'], 5000);
    await waitCombosReady(['county'], 5000);
    await fillCombo(rep, 'City', ['city'], D.city, true);
    await fillCombo(rep, 'County', ['county'], D.county, true);
    await fillText(rep, 'Zip Code', ['zip code', 'zip'], D.zip, true);
    await fillPhone(rep, 'Home Number', ['home number'], D.homePhone, false);
    await fillPhone(rep, 'Work Number', ['work number'], D.workPhone, false);
    await fillPhone(rep, 'Other Number', ['other number'], D.otherPhone, false);
    await fillText(rep, 'Secondary Email', ['secondary email'], D.secondaryEmail, false);
    await fillYesNo(rep, 'U.S. Citizen', ['u.s. citizen', 'us citizen', 'citizen'], D.citizen, true);
    await fillYesNo(rep, 'U.S. Veteran', ['veteran'], D.veteran, true);
    /* v1.4 SWEEP — read SOS's OWN visible validation for THIS step;
       anything SOS still flags gets ONE more pass with the
       alternative interaction (genuine typing / real tap / scroll /
       keyboard commit, per field type) before the step is reported.
       What remains flagged afterwards is handed to the runner, which
       reports SOS's own words as the error. */
    await sleep(600);
    var diag = collectStepDiagnostics();
    if (diag.flags.length) {
      var joined = diag.flags.join(' ').toLowerCase();
      if (/mobile|phone/.test(joined)) {
        var mobEl = LOCATED['Mobile Number'] || findField(['mobile number', 'mobile'], null, 'phone');
        if (mobEl) { await ensurePhoneCountry(mobEl); await setPhone(mobEl, D.mobile, ['mobile number', 'mobile']); }
      }
      if (/d\.o\.b|date of birth|birth/.test(joined)) {
        var dobEl = LOCATED['D.O.B'] || findField(['d.o.b', 'date of birth', 'dob'], null, 'date');
        if (dobEl) await setDate(dobEl, D.dob, ['d.o.b', 'date of birth', 'dob']);
      }
      if (/gender/.test(joined)) await solveCombo(['gender'], D.gender, {});
      if (/ethnicity/.test(joined)) await solveCombo(['ethnicity'], D.ethnicity, {});
      if (/address/.test(joined) && !/address 2/.test(joined)) {
        var addrEl = LOCATED['Address'] || findField(['address'], null, 'text');
        if (addrEl) await setText(addrEl, D.address, { words: ['address'] });
      }
      if (/state/.test(joined)) { await solveCombo(['state'], D.state, {}); await sleep(500); }
      if (/city/.test(joined)) await solveCombo(['city'], D.city, {});
      if (/county/.test(joined)) await solveCombo(['county'], D.county, {});
      if (/zip/.test(joined)) {
        var zipEl = LOCATED['Zip Code'] || findField(['zip code', 'zip'], null, 'text');
        if (zipEl) await setText(zipEl, D.zip, { words: ['zip code', 'zip'] });
      }
      if (/citizen/.test(joined)) await answerQuestion(['u.s. citizen', 'us citizen', 'citizen'], D.citizen, 'radio');
      if (/veteran/.test(joined)) await answerQuestion(['veteran'], D.veteran, 'radio');
      await sleep(500);
    }
    /* v1.8 — on the REAL page the Driver License block lives on
       THIS step (the v1.7 pass was stopped by it): fill it here
       too, not only on the Credentials step. If SOS has not
       rendered its controls yet, fillDLBlock only notes that —
       the reveal loop fills them the moment SOS reveals them. */
    await fillDLBlock(rep);
    /* v1.10 — the PROFILE photo block (Credentials Information)
       lives on THIS step on the real page too: run its Take Photo
       flow here. Inert ('absent') on steps that do not present
       the block. */
    await attemptProfilePhoto(rep);
    /* v1.11 — THE STEP INVENTORY: enumerate every control this
       step presents and fill each from its clone datum through
       the general resolution (control name / alias / its own
       question text), HERE in the main pass — the eligibility &
       availability section the v1.10 real pass only discovered
       at the advance is answered before Next is ever pressed,
       and any control the clone holds no datum for is named in
       the step's single "does not collect yet" list. */
    await fillStepInventory(rep);
    rep.sosFlags = collectStepDiagnostics().flags;
  }
  async function step2(rep) {
    await fillText(rep, 'Emergency Contact Name', ['full name', 'name'], D.emName, false);
    await fillCombo(rep, 'Relationship', ['relationship'], D.emRelationship, false);
    await fillPhone(rep, 'Emergency Mobile', ['mobile number', 'mobile'], D.emMobile, false);
    await fillPhone(rep, 'Emergency Home', ['home number'], D.emHome, false);
    await fillPhone(rep, 'Emergency Work', ['work number'], D.emWork, false);
    await fillPhone(rep, 'Emergency Other', ['other number'], D.emOther, false);
  }
  async function credBlock(rep, blockWords, cred, label, required) {
    if (!cred || (!cred.number && !cred.issued && !cred.expiration && !cred.photoData)) {
      if (required) { rep.add(label, false, true); }
      return;
    }
    var block = findBlock(blockWords, 'input');
    if (!block) {
      /* v1.8: SOS presents the Driver License block on the Applicant
         Information step on the real page — if it was already filled
         there, this step not repeating it is the correct outcome. */
      if (label === 'Driver License' && DL_DONE) {
        rep.add(label, true, required, { note: 'SOS presents this block on the Applicant Information step — it was filled there; this step does not repeat it' });
        return;
      }
      rep.add(label, false, required); return;
    }
    var numEl = findField(['license/certification', 'license number', 'certification number', 'license'], block, 'text');
    var okNum = cred.number ? (numEl ? await setText(numEl, cred.number) : false) : true;
    /* v1.8: when the block renders its dates as app-new-date-picker
       components, fill the components (their inner inputs do not
       discriminate by label the way plain date fields do). */
    var issHost = null, expHost = null;
    all('app-new-date-picker', block).forEach(function (h) {
      var k = pickerKindOf(h);
      if (k === 'issue' && !issHost) issHost = h;
      if (k === 'expire' && !expHost) expHost = h;
    });
    var issEl = findField(['issued date', 'issued'], block, 'date');
    var okIss = cred.issued ? (issHost ? await fillDatePickerHost(issHost, cred.issued) : (issEl ? await setDate(issEl, cred.issued) : false)) : true;
    var expEl = findField(['expiration date', 'expiration', 'expires'], block, 'date');
    var okExp = cred.expiration ? (expHost ? await fillDatePickerHost(expHost, cred.expiration) : (expEl ? await setDate(expEl, cred.expiration) : false)) : true;
    rep.add(label + ' number', okNum, required);
    rep.add(label + ' issued', okIss, required);
    rep.add(label + ' expiration', okExp, required);
    if (cred.photoData) {
      var inputs = fileInputs().filter(function (i) { return block.contains(i); });
      var okPhoto = inputs.length ? await injectPhotoAndCrop(inputs[0], cred.photoData, label.replace(/\s+/g, '') + '.jpg') : false;
      rep.add(label + ' photo', okPhoto, false);
    }
  }
  async function step3(rep) {
    /* Applicant photo — REQUIRED by SOS, injected from the clone photo. */
    var inputs = fileInputs();
    var photoInput = null;
    for (var i = 0; i < inputs.length; i++) {
      var h = blockHeadingText(inputs[i]);
      var around = inputs[i].closest('div,section');
      var aroundText = around ? norm(around.textContent).slice(0, 200) : '';
      if (h.indexOf('license') < 0 && h.indexOf('card') < 0 && aroundText.indexOf('license') < 0) { photoInput = inputs[i]; break; }
    }
    if (!photoInput && inputs.length) photoInput = inputs[0];
    var okPhoto = false;
    if (photoInput && D.photoData) okPhoto = await injectPhotoAndCrop(photoInput, D.photoData, 'applicant-photo.jpg');
    rep.add('Photo', okPhoto, true);

    await credBlock(rep, ['driver license'], D.dl, 'Driver License', true);
    await credBlock(rep, ['state id'], D.stateId, 'State ID', false);
    await credBlock(rep, ['work permit'], D.workPermit, 'Work Permit', false);
    await credBlock(rep, ['unarmed'], D.unarmed, 'Unarmed License', false);
    await credBlock(rep, ['armed'], D.armed, 'Armed License', false);

    /* Extra credentials the applicant added in the clone (best effort). */
    var extras = D.extraCreds || [];
    for (var e = 0; e < extras.length; e++) {
      var ex = extras[e];
      if (!ex || !ex.type) continue;
      var addBtn = vis('button, a').filter(function (b) { return norm(b.textContent).indexOf('add new licensing') >= 0 || norm(b.textContent).indexOf('add new credential') >= 0; })[0];
      if (!addBtn) { rep.add('Extra: ' + ex.type, false, false); continue; }
      addBtn.click();
      await sleep(600);
      var okType = await solveCombo(['licensing or credentials', 'select credential', 'credential'], ex.type, {});
      var dlgAdd = vis('button').filter(function (b) { return norm(b.textContent) === 'add'; })[0];
      if (dlgAdd) { dlgAdd.click(); await sleep(700); }
      if (okType) await credBlock(rep, [ex.type], ex, ex.type, false);
      else rep.add('Extra: ' + ex.type, false, false);
    }
  }
  async function step4(rep) {
    await fillYesNo(rep, 'Eligible to work in US', ['eligible to work'], D.eligible, true);
    if (D.interest) {
      var okInt = await answerQuestion(['are you interested in', 'interested in'], D.interest, 'radio');
      rep.add('Interest', okInt, true);
    } else rep.add('Interest', false, true);
    /* Availability checkboxes */
    var days = D.availability || [];
    var okDays = true;
    if (days.length >= 7) {
      okDays = await checkByLabelText('All');
      if (!okDays) { for (var d1 = 0; d1 < days.length; d1++) { if (!await checkByLabelText(days[d1])) okDays = false; } }
    } else {
      for (var d2 = 0; d2 < days.length; d2++) { if (!await checkByLabelText(days[d2])) okDays = false; }
    }
    rep.add('Availability', days.length ? okDays : false, true);
    await fillYesNo(rep, 'Smartphone reports', ['smartphone'], D.smartphone, true);
    await fillYesNo(rep, 'Reliable transportation', ['reliable transportation', 'transportation'], D.vehicle, true);
    await fillDate(rep, 'Date available to start', ['date available to start', 'available to start'], D.startDate, true);
    await fillText(rep, 'Expected earnings', ['expected earnings', 'expected'], D.wage, true);
  }
  async function refBlock(rep, heading, ref, label) {
    if (!ref || (!ref.first && !ref.last && !ref.mobile)) return;
    var block = findBlock([heading], 'input');
    var scope = block || document;
    await fillText(rep, label + ' first name', ['first name'], ref.first, false, scope);
    await fillText(rep, label + ' last name', ['last name'], ref.last, false, scope);
    await fillPhone(rep, label + ' mobile', ['mobile number', 'mobile'], ref.mobile, false, scope);
    await fillText(rep, label + ' occupation', ['occupation'], ref.occupation, false, scope);
    await fillText(rep, label + ' years known', ['years known'], ref.years, false, scope);
  }
  async function step5(rep) {
    await refBlock(rep, 'personal reference 1', D.ref1, 'Reference 1');
    await refBlock(rep, 'personal reference 2', D.ref2, 'Reference 2');
    var jobs = D.jobs || [];
    for (var j = 0; j < jobs.length; j++) {
      var job = jobs[j];
      if (!job || (!job.company && !job.title)) continue;
      if (j > 0) {
        var addBtn = vis('button, a').filter(function (b) { return norm(b.textContent) === 'add'; })[0];
        if (addBtn) { addBtn.click(); await sleep(600); }
      }
      var block = findBlock(['employment ' + (j + 1), 'employment history'], 'input');
      var scope = block || document;
      var lbl = 'Job ' + (j + 1);
      await fillText(rep, lbl + ' company', ['employer company name', 'company name', 'employer'], job.company, false, scope);
      await fillDate(rep, lbl + ' from', ['from'], job.from, false, scope);
      await fillDate(rep, lbl + ' to', ['to'], job.to, false, scope);
      await fillPhone(rep, lbl + ' mobile', ['mobile number', 'mobile'], job.mobile, false, scope);
      await fillText(rep, lbl + ' supervisor', ['supervisor name', 'supervisor'], job.supervisor, false, scope);
      await fillText(rep, lbl + ' title', ['job title', 'title'], job.title, false, scope);
      await fillText(rep, lbl + ' wage', ['hourly wage', 'ending salary', 'wage'], job.wage, false, scope);
      await fillText(rep, lbl + ' reason', ['reason for leaving', 'reason'], job.reason, false, scope);
      await fillText(rep, lbl + ' responsibilities', ['responsibilities'], job.responsibilities, false, scope);
    }
  }
  async function eduBlock(rep, heading, edu, label) {
    if (!edu || (!edu.name && !edu.from && !edu.to)) return;
    var block = findBlock([heading], 'input');
    var scope = block || document;
    await fillText(rep, label + ' school', ['school name & address', 'school name', 'school'], edu.name, false, scope);
    await fillDate(rep, label + ' from', ['from'], edu.from, false, scope);
    await fillDate(rep, label + ' to', ['to'], edu.to, false, scope);
    if (edu.graduated) {
      var ok = await answerQuestion(['graduated'], edu.graduated, 'radio');
      /* scoped radios preferred; answerQuestion searches globally by question
         text, which for repeated "Graduated" blocks is best-effort */
      rep.add(label + ' graduated', ok, false);
    }
  }
  async function step6(rep) {
    await eduBlock(rep, 'high school', D.eduHs, 'High School');
    await eduBlock(rep, 'college', D.eduCollege, 'College');
    await eduBlock(rep, 'other', D.eduOther, 'Other Education');
  }
  async function step7(rep) {
    var langs = D.languages || [];
    for (var i = 0; i < langs.length; i++) {
      var ok = await solveCombo(['language'], langs[i], {});
      rep.add('Language: ' + langs[i], ok, false);
      await sleep(300);
    }
    if (D.computerLevel) {
      var okC = await answerQuestion(['computer skill level', 'computer skill'], D.computerLevel, 'radio');
      rep.add('Computer level', okC, true);
    } else rep.add('Computer level', false, true);
    await fillYesNo(rep, 'Used SOS app', ['sos mobile app'], D.sosApp, true);
    await fillYesNo(rep, 'Golf-car patrol', ['golf'], D.golfCar, true);
    await fillText(rep, 'Other skills', ['other skills'], D.otherSkills, false);
  }
  async function step8(rep) {
    await fillText(rep, 'Family member', ['family member', 'relatives or friends', 'relatives', 'family'], D.family, false);
    await fillYesNo(rep, 'Worked for this company', ['ever work for this company'], D.workedBefore, true);
    await fillYesNo(rep, 'Felony conviction', ['convicted of a felony', 'felony'], D.felony, true);
    await fillText(rep, 'Remarks', ['remarks'], D.remarks, false);
    await fillYesNo(rep, 'Essential functions', ['essential function'], D.essential, true);
  }

  /* ================= signature (step 9) ================= */
  function padPixelCount(canvas) {
    try {
      var ctx = canvas.getContext('2d');
      var w = canvas.width, h = canvas.height;
      if (!w || !h) return 0;
      var data = ctx.getImageData(0, 0, w, h).data;
      var count = 0;
      for (var i = 3; i < data.length; i += 16) { if (data[i] > 0) count++; }
      return count;
    } catch (e) { return -1; }
  }
  function pointer(canvas, type, x, y) {
    var opts = { bubbles: true, cancelable: true, clientX: x, clientY: y, pointerId: 1, pointerType: 'touch', isPrimary: true, button: 0, buttons: type === 'pointerup' ? 0 : 1 };
    try { canvas.dispatchEvent(new PointerEvent(type, opts)); } catch (e) {}
    var mt = type === 'pointerdown' ? 'mousedown' : type === 'pointerup' ? 'mouseup' : 'mousemove';
    try { canvas.dispatchEvent(new MouseEvent(mt, opts)); } catch (e) {}
  }
  async function doSignature(rep) {
    var canvases = vis('canvas');
    var canvas = null;
    for (var i = 0; i < canvases.length; i++) {
      var around = canvases[i].closest('div,section');
      if (around && /signature/i.test(around.textContent)) { canvas = canvases[i]; break; }
    }
    if (!canvas && canvases.length) {
      canvases.sort(function (a, b) { return (b.width * b.height) - (a.width * a.height); });
      canvas = canvases[0];
    }
    if (!canvas) { rep.add('Signature', false, true); return false; }
    try { canvas.scrollIntoView({ block: 'center' }); } catch (e) {}
    await sleep(250);
    var rect = canvas.getBoundingClientRect();
    var method = '';
    var strokes = D.signatureStrokes;
    if (strokes && strokes.strokes && strokes.strokes.length && rect.width > 10) {
      var sx = rect.width / (strokes.w || rect.width);
      var sy = rect.height / (strokes.h || rect.height);
      for (var s = 0; s < strokes.strokes.length; s++) {
        var pts = strokes.strokes[s];
        if (!pts || !pts.length) continue;
        pointer(canvas, 'pointerdown', rect.left + pts[0].x * sx, rect.top + pts[0].y * sy);
        for (var p = 1; p < pts.length; p++) {
          pointer(canvas, 'pointermove', rect.left + pts[p].x * sx, rect.top + pts[p].y * sy);
          if (p % 6 === 0) await sleep(10);
        }
        pointer(canvas, 'pointerup', rect.left + pts[pts.length - 1].x * sx, rect.top + pts[pts.length - 1].y * sy);
        await sleep(60);
      }
      method = 'strokes';
      await sleep(250);
    }
    var ink = padPixelCount(canvas);
    if ((ink === 0 || ink < 0) && D.signatureData) {
      /* fallback: paint the captured signature image onto the pad and wake it */
      var img = new Image();
      var loaded = await new Promise(function (res) {
        img.onload = function () { res(true); };
        img.onerror = function () { res(false); };
        img.src = D.signatureData;
        setTimeout(function () { res(false); }, 3000);
      });
      if (loaded) {
        try {
          var ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          pointer(canvas, 'pointerdown', rect.left + 4, rect.top + 4);
          pointer(canvas, 'pointerup', rect.left + 4, rect.top + 4);
          method = 'image';
        } catch (e) {}
        await sleep(200);
        ink = padPixelCount(canvas);
      }
    }
    var ok = ink > 0;
    rep.add('Signature (' + (method || 'none') + ')', ok, true);
    return ok;
  }

  /* ================= final submit ================= */
  function saveButton() {
    var btns = vis('button, a, input[type=button], input[type=submit]');
    for (var i = 0; i < btns.length; i++) {
      if (findCropperSave() === btns[i]) continue;
      if (norm(btns[i].textContent || btns[i].value) === 'save') return btns[i];
    }
    return null;
  }
  async function submitAndConfirm() {
    var btn = await waitFor(function () { var b = saveButton(); return btnEnabled(b) ? b : null; }, 10000);
    if (!btn) btn = saveButton();
    if (!btn) return { ok: false, error: 'The final Save button was not found in SOS.' };
    btn.click();
    var startUrl = location.href;
    var found = await waitFor(function () {
      if (location.href !== startUrl) return { type: 'nav', text: document.body ? document.body.innerText.slice(0, 400) : '' };
      var text = document.body ? (document.body.innerText || '') : '';
      /* Prefer an explicit confirmation reference wherever it appears on
         the page; only fall back to the generic success wording (a plain
         "Thank You!" heading sits earlier in the text and would otherwise
         win by position). */
      var m = text.match(/(confirmation[^\n]{0,100})/i) ||
        text.match(/(application[^\n]{0,80}(?:submitted|received|sent|complete)[^\n]{0,100}|successfully[^\n]{0,100}|thank you[^\n]{0,140})/i);
      if (m) return { type: 'text', text: m[0].replace(/\s+/g, ' ').trim() };
      var errs = vis('div,span,p').filter(function (e) {
        return /is required/i.test(e.textContent) && e.textContent.length < 80;
      });
      if (errs.length && currentStep() === 9) return { type: 'rejected', text: errs.map(function (e) { return e.textContent.trim(); }).join('; ') };
      return null;
    }, 25000, 500);
    if (found && (found.type === 'text' || found.type === 'nav')) {
      return { ok: true, confirmation: found.text || 'Submitted (SOS page changed)' };
    }
    if (found && found.type === 'rejected') {
      return { ok: false, error: 'SOS asked for corrections: ' + found.text };
    }
    return { ok: false, error: 'Save was pressed in SOS but no confirmation came back. The application may or may not have been received — check with the office before sending again.' };
  }

  /* ================= runner ================= */
  var FILLERS = [step0, step1, step2, step3, step4, step5, step6, step7, step8];
  async function run() {
    attach();
    say('Capitol Security: submitting your application in the background…');
    var warnings = [];
    try {
      var first = await waitFor(function () { var s = currentStep(); return s >= 0 ? s : null; }, 30000);
      if (first === null) {
        post({ type: 'result', ok: false, error: 'The SOS form did not load. Check the internet connection and try again.' });
        return;
      }
      for (var step = 0; step <= 9; step++) {
        if (pastDeadline()) {
          post({ type: 'result', ok: false, step: step, error: 'The submission timed out at step ' + (step + 1) + '. Nothing was submitted — your answers are saved in the app.' });
          return;
        }
        var cur = await waitFor(function () { var s = currentStep(); return s === step ? s : (s > step ? s : null); }, 20000);
        if (cur === null) {
          post({ type: 'result', ok: false, step: step, error: 'SOS did not reach step ' + (step + 1) + ' as expected. Nothing was submitted.' });
          return;
        }
        if (cur > step) continue; /* already past this step */
        post({ type: 'progress', step: step, state: 'filling', filled: 0, total: 0, needs: [] });
        say('Capitol Security: filling step ' + (step + 1) + ' of 10…');
        var rep = new StepReport(step);
        if (step < 9) {
          await FILLERS[step](rep);
        } else {
          await doSignature(rep);
        }
        var tally = rep.tally();
        tally.failedOptional.forEach(function (f) { warnings.push('Step ' + (step + 1) + ': ' + f); });
        /* v1.7 — PER-CONTROL VALIDITY AUDIT, after the step is filled
           and BEFORE Next is pressed: SOS can hold a step with NO
           visible error text while a control stays ng-invalid (the
           v1.5.1 real-pass stop). One remedy round per invalid
           control, then re-audit.
           v1.8: controls STILL invalid after the remedy no longer
           stop the pass here — they are handed to the reveal loop
           below, which tries to fill them from their clone data
           before any verdict. And a CLEAN audit no longer reads as
           "step ready" either: SOS can hold a step with controls
           that only exist once the advance is attempted (the
           Driver License block of the v1.7 real pass). */
        var preInvalid = [];
        if (step < 9) {
          var audit = await auditAndRemedy(step);
          preInvalid = audit.still;
          if (preInvalid.length) {
            FILL_REPORT.push('Step ' + (step + 1) + ' · Validity audit: ' + preInvalid.length +
              ' control(s) stayed invalid after the remedy round: ' + preInvalid.join('; ') +
              ' — the reveal loop will try filling them from the clone data.');
          }
        }
        /* v1.5: every step's closing state is read from SOS's OWN
           flags (content), not from a counter. Step 1's filler
           already stored its post-sweep flags; for the other steps
           collect them now so Next is only pressed when the step
           conserves no "is Required" flags — or SOS itself arbitrates
           below when only the engine doubts. */
        if (rep.sosFlags === null || rep.sosFlags === undefined) {
          rep.sosFlags = (step === 9) ? [] : collectStepDiagnostics().flags;
        }
        post({
          type: 'progress', step: step,
          state: tally.needs.length ? 'partial' : 'done',
          filled: tally.filled, total: tally.total, needs: tally.needs
        });
        say('Capitol Security: step ' + (step + 1) + ' — ' + tally.filled + ' of ' + tally.total + ' fields filled' +
          (tally.needs.length ? ' — needs attention: ' + tally.needs.join(', ') : ''));
        if (step === 9) {
          if (tally.needs.length) {
            post({
              type: 'result', ok: false, step: step, needs: tally.needs,
              error: 'SOS still needs these fields on step ' + (step + 1) + ' (' + tally.needs.join(', ') + '). Nothing was submitted — check those answers in the app and send again.'
            });
            return;
          }
          say('Capitol Security: signing and submitting…');
          var res = await submitAndConfirm();
          if (res.ok) {
            post({ type: 'result', ok: true, confirmation: res.confirmation, warnings: warnings });
            say('Capitol Security: application sent. ' + res.confirmation);
          } else {
            post({ type: 'result', ok: false, step: 9, error: res.error });
            say('Capitol Security: ' + res.error);
          }
          return;
        }
        /* v1.4 ARBITRATION (absorbed by the v1.8 reveal loop below) —
           SOS's own verdict outranks the engine's tally in BOTH
           directions: fields only the ENGINE doubts are settled by
           SOS accepting the step, and fields SOS itself flags are
           settled by filling them until SOS accepts. The advance —
           not any single reading — is the verdict. */
        /* v1.8 — THE ADVANCE IS THE VERDICT, through the reveal
           loop: press Next; if SOS does not move, re-audit, fill
           everything newly revealed that the clone has a datum
           for, and press Next again (max 3 rounds). The v1.7
           readings are retired: SOS's step-1 flags after the sweep
           and a clean pre-Next audit no longer stop the pass by
           themselves, because SOS can hold a step with controls
           that only become visible/invalid at advance time (the
           Driver License block). What survives the rounds stops
           the pass, named with SOS's own words. */
        var outcome = await advanceWithReveal(step, rep, preInvalid);
        if (outcome.moved) {
          if (tally.needs.length) {
            warnings.push('Step ' + (step + 1) + ': the engine could not confirm ' + tally.needs.join(', ') +
              ' from the page, but SOS accepted the step.');
          }
          continue;
        }
        if (outcome.photoMissing) {
          post({
            type: 'result', ok: false, step: step, needs: tally.needs,
            error: 'SOS requires the Driver License card photo on step ' + (step + 1) +
              ', but no license photo is saved in the app for this applicant — the fill report names it: "Driver License photo data: MISSING in clone data".' +
              ' Nothing was submitted — add the license photo in the app (Credentials step) and send again.'
          });
          return;
        }
        if (outcome.profilePhotoMissing) {
          post({
            type: 'result', ok: false, step: step, needs: tally.needs,
            error: 'SOS requires a photo of the applicant (profile photo / selfie) on step ' + (step + 1) +
              ', but no profile photo is saved in the app for this applicant — the fill report names it: "Profile photo data: MISSING in clone data".' +
              ' Nothing was submitted — add your photo in the app (the "Your Photo" field of the application form) and send again.'
          });
          return;
        }
        var flags = (outcome.diagnostics && outcome.diagnostics.flags) || rep.sosFlags || [];
        var stillInv = outcome.stillInvalid || [];
        post({
          type: 'result', ok: false, step: step, sosFlags: flags, needs: tally.needs,
          error: 'SOS would not advance past step ' + (step + 1) + '.' +
            (flags.length
              ? ' SOS itself flags: ' + flags.join('; ') + '.'
              : stillInv.length
                ? ' Controls still invalid after the reveal rounds: ' + stillInv.join('; ') + '.'
                : ' SOS shows no field error, but its Next Step stayed ' + (outcome.diagnostics && outcome.diagnostics.nextDisabled ? 'disabled' : 'unresponsive') + '.') +
            ' Nothing was submitted — your answers are saved in the app; please try again.'
        });
        return;
      }
    } catch (e) {
      post({ type: 'result', ok: false, error: 'Unexpected error during submission: ' + (e && e.message ? e.message : e) });
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', run);
  else run();
})();
