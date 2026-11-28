/* Capitol Security — SOS auto-fill script.
   Injected by the native shell into the REAL SOS employment application
   (my.securityonlinesolutions.com) after the page loads. It fills the
   form with the data the applicant entered in the app's clone form
   (window.__CAP_DATA), walks through the steps with "Next Step" when the
   step validates, and STOPS at the two things only the applicant can do:
   uploading their photo (step 3) and drawing the signature + tapping
   "Save" (step 9). It NEVER clicks "Save". */
(function () {
  if (window.__capFillRunning) return;
  window.__capFillRunning = true;
  var D = window.__CAP_DATA || {};

  /* ---------- status banner ---------- */
  var banner = document.createElement('div');
  banner.id = 'cap-banner';
  banner.style.cssText = 'position:fixed;top:0;left:0;right:0;z-index:99999;background:#28176F;color:#fff;' +
    'font:600 13px/1.35 -apple-system,Helvetica,Arial,sans-serif;padding:10px 14px;border-bottom:3px solid #C9A227;' +
    'text-align:center;box-shadow:0 2px 10px rgba(0,0,0,.35);';
  function say(msg) { banner.textContent = msg; }
  function attach() { if (!document.getElementById('cap-banner') && document.body) document.body.appendChild(banner); }
  attach();
  say('Capitol Security: filling in your application…');

  /* ---------- helpers ---------- */
  function visible(el) {
    if (!el) return false;
    var r = el.getBoundingClientRect();
    var cs = getComputedStyle(el);
    return r.width > 0 && r.height > 0 && cs.display !== 'none' && cs.visibility !== 'hidden';
  }
  function norm(s) { return (s || '').replace(/\s+/g, ' ').trim().toLowerCase(); }
  function labelText(el) {
    var t = '';
    if (el.id) {
      var lb = document.querySelector('label[for="' + el.id + '"]');
      if (lb) t = lb.textContent;
    }
    if (!t) {
      var p = el.closest('label');
      if (p) t = p.textContent;
    }
    if (!t) {
      var wrap = el.closest('div,td,li,section');
      if (wrap) {
        var cand = wrap.querySelector('label,span,p,div');
        if (cand && cand.textContent.length < 90) t = cand.textContent;
      }
    }
    return norm(t);
  }
  function setVal(el, val) {
    if (!el || val === undefined || val === null || val === '') return false;
    el.focus();
    var proto = el.tagName === 'TEXTAREA' ? window.HTMLTextAreaElement.prototype : window.HTMLInputElement.prototype;
    var setter = Object.getOwnPropertyDescriptor(proto, 'value');
    if (setter && setter.set) setter.set.call(el, String(val)); else el.value = String(val);
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
    el.dispatchEvent(new Event('blur', { bubbles: true }));
    return true;
  }
  function fields() {
    return Array.prototype.slice.call(document.querySelectorAll('input, textarea, select')).filter(visible);
  }
  function fillByLabel(words, val, opts) {
    opts = opts || {};
    if (val === undefined || val === null || val === '') return false;
    var list = fields();
    for (var i = 0; i < list.length; i++) {
      var el = list[i];
      if (opts.type && el.type !== opts.type) continue;
      if (el.type === 'checkbox' || el.type === 'radio' || el.type === 'file' || el.type === 'hidden') continue;
      var lt = labelText(el);
      var ph = norm(el.getAttribute('placeholder'));
      for (var j = 0; j < words.length; j++) {
        var w = norm(words[j]);
        if (lt === w || lt.indexOf(w) === 0 || ph === w) { return setVal(el, val); }
      }
    }
    return false;
  }
  function checkByText(text) {
    var target = norm(text);
    var boxes = Array.prototype.slice.call(document.querySelectorAll('input[type=checkbox], input[type=radio]')).filter(visible);
    for (var i = 0; i < boxes.length; i++) {
      var b = boxes[i];
      var t = '';
      if (b.id) { var lb = document.querySelector('label[for="' + b.id + '"]'); if (lb) t = lb.textContent; }
      if (!t) { var p = b.closest('label'); if (p) t = p.textContent; }
      if (!t) { var n = b.parentElement; if (n) t = n.textContent; }
      if (norm(t) === target || norm(t).indexOf(target) === 0) {
        if (!b.checked) b.click();
        return true;
      }
    }
    /* clickable pills / list items */
    var clickables = Array.prototype.slice.call(document.querySelectorAll('button, li, span, div')).filter(visible);
    for (var k = 0; k < clickables.length; k++) {
      var c = clickables[k];
      if (c.children.length === 0 && norm(c.textContent) === target) { c.click(); return true; }
    }
    return false;
  }
  function chooseOption(words, val) {
    /* native <select> matched by label */
    var sels = Array.prototype.slice.call(document.querySelectorAll('select')).filter(visible);
    for (var i = 0; i < sels.length; i++) {
      var lt = labelText(sels[i]);
      for (var j = 0; j < words.length; j++) {
        if (lt.indexOf(norm(words[j])) === 0) {
          var opts = Array.prototype.slice.call(sels[i].options);
          for (var o = 0; o < opts.length; o++) {
            if (norm(opts[o].textContent) === norm(val)) {
              sels[i].value = opts[o].value;
              sels[i].dispatchEvent(new Event('change', { bubbles: true }));
              sels[i].dispatchEvent(new Event('input', { bubbles: true }));
              return true;
            }
          }
        }
      }
    }
    /* searchable combo: click to open, type, click the option */
    var inputs = fields().filter(function (e) { return e.tagName === 'INPUT' && e.type !== 'checkbox' && e.type !== 'radio' && e.type !== 'file'; });
    for (var m = 0; m < inputs.length; m++) {
      var inp = inputs[m];
      var lt2 = labelText(inp);
      for (var n = 0; n < words.length; n++) {
        if (lt2.indexOf(norm(words[n])) === 0) {
          inp.click(); inp.focus();
          setVal(inp, val);
          return waitForOption(val, 2500);
        }
      }
    }
    return false;
  }
  function waitForOption(val, ms) {
    var start = Date.now();
    return new Promise(function (resolve) {
      (function tick() {
        var items = Array.prototype.slice.call(document.querySelectorAll('li, [role=option], [role=listbox] div, .dropdown-item, option')).filter(visible);
        for (var i = 0; i < items.length; i++) {
          if (norm(items[i].textContent) === norm(val)) { items[i].click(); resolve(true); return; }
        }
        if (Date.now() - start > ms) { resolve(false); return; }
        setTimeout(tick, 200);
      })();
    });
  }
  function nextButton() {
    var btns = Array.prototype.slice.call(document.querySelectorAll('button, a, input[type=button], input[type=submit]')).filter(visible);
    for (var i = 0; i < btns.length; i++) {
      var t = norm(btns[i].textContent || btns[i].value);
      if (t === 'next step' || t === 'next' || t.indexOf('start application') === 0) return btns[i];
    }
    return null;
  }
  function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  async function advance() {
    for (var i = 0; i < 24; i++) {
      var b = nextButton();
      if (b && !b.disabled && b.getAttribute('aria-disabled') !== 'true') { b.click(); await sleep(1400); return true; }
      await sleep(400);
    }
    return false;
  }
  function credBlockFill(startWords, cred) {
    if (!cred) return;
    fillByLabel(startWords.concat(['license/certification', 'license number', 'certification']), cred.number);
    /* issued / expiration dates near the same block are best-effort */
    fillByLabel(['issued date', 'issued'], cred.issued);
    fillByLabel(['expiration date', 'expiration', 'expires'], cred.expiration);
  }

  /* ---------- per-step fillers ---------- */
  async function step0() {
    fillByLabel(['first name'], D.firstName);
    fillByLabel(['last name'], D.lastName);
    fillByLabel(['email'], D.email || D.primaryEmail);
    checkByText('I accept');
    var boxes = Array.prototype.slice.call(document.querySelectorAll('input[type=checkbox]')).filter(visible);
    boxes.forEach(function (b) { if (!b.checked) b.click(); });
    await advance();
  }
  async function step1() {
    fillByLabel(['first name'], D.firstName);
    fillByLabel(['last name'], D.lastName);
    fillByLabel(['d.o.b', 'date of birth', 'dob'], D.dob);
    await chooseOption(['gender'], D.gender);
    await chooseOption(['ethnicity'], D.ethnicity);
    fillByLabel(['address'], D.address);
    await chooseOption(['state'], D.state);
    await sleep(500);
    await chooseOption(['city'], D.city);
    fillByLabel(['city'], D.city);
    await chooseOption(['county'], D.county);
    fillByLabel(['county'], D.county);
    fillByLabel(['zip code', 'zip'], D.zip);
    fillByLabel(['mobile number', 'mobile'], D.mobile, {});
    fillByLabel(['home number', 'home'], D.homePhone);
    fillByLabel(['work number', 'work'], D.workPhone);
    fillByLabel(['other number', 'other'], D.otherPhone);
    fillByLabel(['primary email'], D.primaryEmail);
    fillByLabel(['secondary email'], D.secondaryEmail);
    if (D.citizen) { checkByText(D.citizen); }
    if (D.veteran) { /* second Yes/No group: best effort via labels */ fillYesNoNear('veteran', D.veteran); }
    await advance();
  }
  function fillYesNoNear(word, val) {
    var heads = Array.prototype.slice.call(document.querySelectorAll('label, span, p, div')).filter(visible);
    for (var i = 0; i < heads.length; i++) {
      if (norm(heads[i].textContent).indexOf(word) >= 0 && heads[i].textContent.length < 60) {
        var scope = heads[i].closest('div, section, li') || document;
        var radios = Array.prototype.slice.call(scope.querySelectorAll('input[type=radio]')).filter(visible);
        for (var j = 0; j < radios.length; j++) {
          var t = '';
          var p = radios[j].closest('label'); if (p) t = p.textContent;
          if (!t && radios[j].id) { var lb = document.querySelector('label[for="' + radios[j].id + '"]'); if (lb) t = lb.textContent; }
          if (norm(t) === norm(val)) { radios[j].click(); return true; }
        }
      }
    }
    return false;
  }
  async function step2() {
    fillByLabel(['full name', 'name'], D.emName);
    await chooseOption(['relationship'], D.emRelationship);
    fillByLabel(['mobile number', 'mobile'], D.emMobile);
    fillByLabel(['home number', 'home'], D.emHome);
    fillByLabel(['work number', 'work'], D.emWork);
    fillByLabel(['other number', 'other'], D.emOther);
    await advance();
  }
  async function step3() {
    credBlockFill(['driver license'], D.dl);
    credBlockFill(['state id'], D.stateId);
    credBlockFill(['work permit'], D.workPermit);
    credBlockFill(['unarmed'], D.unarmed);
    credBlockFill(['armed'], D.armed);
    say('Almost there: please upload your photo and your Driver License photo on this screen — exactly like in the app — then tap "Next Step". Auto-fill continues on the following screens.');
    /* Do not advance: the applicant must upload the photo here. */
  }
  async function step4() {
    fillYesNoNear('eligible to work', D.eligible);
    if (D.interest) checkByText(D.interest);
    (D.availability || []).forEach(function (d) { checkByText(d); });
    if ((D.availability || []).length === 7) checkByText('All');
    fillYesNoNear('smartphone', D.smartphone);
    fillYesNoNear('reliable transportation', D.vehicle);
    fillByLabel(['date available to start', 'available to start'], D.startDate);
    fillByLabel(['expected earnings', 'expected'], D.wage);
    await advance();
  }
  async function step5() {
    if (D.ref1) {
      fillByLabel(['first name'], D.ref1.first);
      fillByLabel(['last name'], D.ref1.last);
      fillByLabel(['mobile number', 'mobile'], D.ref1.mobile);
      fillByLabel(['occupation'], D.ref1.occupation);
      fillByLabel(['years known'], D.ref1.years);
    }
    await advance();
  }
  async function step6() { await advance(); }
  async function step7() {
    (D.languages || []).forEach(function (l) { chooseOption(['language'], l); });
    if (D.computerLevel) checkByText(D.computerLevel);
    fillYesNoNear('sos mobile app', D.sosApp);
    fillYesNoNear('golf', D.golfCar);
    fillByLabel(['other skills'], D.otherSkills);
    await advance();
  }
  async function step8() {
    fillByLabel(['family member'], D.family);
    fillYesNoNear('ever work for this company', D.workedBefore);
    fillYesNoNear('convicted of a felony', D.felony);
    fillByLabel(['remarks'], D.remarks);
    fillYesNoNear('essential function', D.essential);
    await advance();
  }
  async function step9() {
    say('Your application is filled in. Last step: draw your signature in the box below and tap the green "Save" button to submit it to Capitol Security.');
    /* Signature + Save are the applicant's own actions. Never automated. */
  }

  /* ---------- runner: detect the current step by its heading ---------- */
  function currentStep() {
    var heads = Array.prototype.slice.call(document.querySelectorAll('h1, h2, h3, h4, div, span')).filter(visible);
    for (var i = 0; i < heads.length; i++) {
      var t = norm(heads[i].textContent);
      if (t.length > 90) continue;
      if (t.indexOf('acknowledgement') >= 0 || t.indexOf('acknowledgment') >= 0) return 9;
      if (t === 'others' || t.indexOf('other information') >= 0) return 8;
      if (t === 'skills') return 7;
      if (t === 'education') return 6;
      if (t.indexOf('employment history') >= 0 || t.indexOf('personal reference') >= 0) return 5;
      if (t === 'information' && t.indexOf('applicant') < 0) return 4;
      if (t.indexOf('credentials') >= 0 || t.indexOf('licensing') >= 0) return 3;
      if (t.indexOf('emergency contact') >= 0) return 2;
      if (t.indexOf('applicant information') >= 0) return 1;
      if (t.indexOf('employment application') >= 0) return 0;
    }
    return -1;
  }
  var done = {};
  async function run() {
    attach();
    for (var round = 0; round < 40; round++) {
      var s = currentStep();
      if (s < 0) { await sleep(1200); continue; }
      if (done[s]) { await sleep(1200); continue; }
      done[s] = true;
      say('Capitol Security: filling step ' + (s + 1) + ' of 10…');
      try {
        if (s === 0) await step0();
        else if (s === 1) await step1();
        else if (s === 2) await step2();
        else if (s === 3) { await step3(); return; }
        else if (s === 4) await step4();
        else if (s === 5) await step5();
        else if (s === 6) await step6();
        else if (s === 7) await step7();
        else if (s === 8) await step8();
        else if (s === 9) { await step9(); return; }
      } catch (e) { /* keep going; the applicant can correct anything by hand */ }
      await sleep(800);
    }
    say('Auto-fill finished what it could. Please review every screen before you sign and tap "Save".');
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', run);
  else run();
})();
