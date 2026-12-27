(function () {
  'use strict';
  var C = window.SW_CONFIG, $ = function (id) { return document.getElementById(id); };
  var live = /^https:\/\/script\.google\.com\//.test(C.API_URL || '') || /^http:\/\/localhost[:/]/.test(C.API_URL || '');
  var code = new URLSearchParams(location.search).get('c') || '';
  if (!/^[a-z]{7}$/.test(code)) code = '';
  var known = '';

  $('price').textContent = '₹' + C.PASS_PRICE;
  document.querySelector('#i-pass + span').textContent = '₹' + C.PASS_PRICE + ' Coding Pass';
  if (!live) $('sample-note').innerHTML = '<p class="note">Preview only. The Google Sheet is not connected yet, so sign-ups are not saved.</p>';

  function send(body) {
    var stop = new AbortController(), timer = setTimeout(function () { stop.abort(); }, 40000);
    return fetch(C.API_URL, { method: 'POST', body: JSON.stringify(body), signal: stop.signal, credentials: 'omit' })
      .then(function (r) { if (!r.ok) throw new Error('network'); return r.json(); })
      .finally(function () { clearTimeout(timer); });
  }
  function wait(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }

  // A full classroom may press the button together, so try again a few times before giving up.
  async function sendPatiently(body) {
    for (var i = 0; ; i++) {
      try {
        var out = await send(body);
        if (out.ok || (out.error !== 'busy' && out.error !== 'server_error')) return out;
        if (i >= 3) return out;
      } catch (e) { if (i >= 3) throw e; }
      await wait(1500 * (i + 1) + Math.random() * 2500);
    }
  }

  if (live && code) send({ action: 'collegeName', code: code }).then(function (r) {
    if (!r.ok || !r.college) return;
    known = r.college + ', ' + r.town;
    $('where').textContent = 'For students of ' + known + '. Coding labs and mock tests you can use on your own time.';
    $('college-field').hidden = true;
  }).catch(function () { /* the student can type the college */ });

  $('form').addEventListener('submit', async function (e) {
    e.preventDefault();
    var phone = $('phone').value.replace(/\D/g, '').replace(/^(?:0|91)(?=\d{10}$)/, '');
    var email = $('email').value.trim(), problem = null;
    if ($('name').value.trim().length < 2) problem = ['name', 'Enter your full name.'];
    else if (!/^[6-9]\d{9}$/.test(phone)) problem = ['phone', 'Enter a 10-digit mobile number.'];
    else if (!known && $('college').value.trim().length < 2) problem = ['college', 'Enter your college and town.'];
    else if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) problem = ['email', 'Check the email address, or leave it empty.'];
    else if (!$('agreed').checked) problem = ['agreed', 'Tick the box to agree before signing up.'];
    $('error').textContent = problem ? problem[1] : '';
    document.querySelectorAll('[aria-invalid]').forEach(function (n) { n.removeAttribute('aria-invalid'); });
    if (problem) { $(problem[0]).setAttribute('aria-invalid', 'true'); $(problem[0]).focus(); return; }

    var interest = document.querySelector('[name=interest]:checked').value;
    var body = { action: 'register', code: known ? code : '', name: $('name').value.trim(), phone: phone, email: email, college: known || $('college').value.trim(),
      course: $('course').value.trim(), year: $('year').value, interest: interest, agreed: true, website: $('website').value };
    $('send').disabled = true; $('send').textContent = 'Signing up';
    var out;
    try { out = live ? await sendPatiently(body) : { ok: true }; } catch (err) { out = { ok: false, error: 'network' }; }
    $('send').disabled = false; $('send').textContent = 'Sign up';
    if (!out.ok) {
      $('error').textContent = out.error === 'bad_value' ? 'Some details were not accepted. Check your name, mobile number and email.'
        : out.error === 'network' ? 'No connection. Your details are still here. Check your internet and press Sign up again.'
        : 'Many students are signing up right now. Your details are still here. Wait a minute and press Sign up again.';
      return;
    }
    done(interest);
  });

  function done(interest) {
    var box = $('join-form'), h = document.createElement('h2'), p = document.createElement('p'), a = document.createElement('a'), b = document.createElement('button');
    h.textContent = live ? 'You are signed up' : 'This is what students will see';
    h.tabIndex = -1;
    p.textContent = interest === 'Free demo' ? 'We will share the demo details with you or your college. There is nothing to pay.'
      : 'Your place is noted, but you have not paid yet. We will contact you with how to pay ₹' + C.PASS_PRICE + ' to ScriptWave.';
    a.className = 'btn secondary wide'; a.href = C.SITE_URL; a.textContent = 'Visit ScriptWave'; a.rel = 'noopener';
    b.className = 'btn text wide'; b.type = 'button'; b.textContent = 'Sign up another student'; b.onclick = function () { location.reload(); };
    var wrap = document.createElement('div'); wrap.className = 'joined'; wrap.append(h, p, a, b);
    box.replaceChildren(wrap); h.focus();
  }
})();
