/* Talks to the Google Sheet. Keeps a copy on this device so the app opens fast and works with a weak signal. */
window.Store = (function () {
  'use strict';
  var C = window.SW_CONFIG;
  var live = /^https:\/\/script\.google\.com\//.test(C.API_URL || '') || /^http:\/\/localhost[:/]/.test(C.API_URL || '');
  var mem = {}, listeners = [];
  var box = {
    get: function (k) { try { return JSON.parse(localStorage.getItem('sw.' + k)); } catch (e) { return k in mem ? mem[k] : null; } },
    set: function (k, v) { mem[k] = v; try { localStorage.setItem('sw.' + k, JSON.stringify(v)); return true; } catch (e) { return false; } },
    del: function (k) { delete mem[k]; try { localStorage.removeItem('sw.' + k); } catch (e) { /* nothing saved */ } }
  };
  var S = { live: live, colleges: [], updates: [], students: [], loaded: false, sync: 'saved', problem: '' };
  var outbox = live ? (box.get('outbox') || []) : [];
  var busy = false, again = false, retry = null, version = 0;

  function pad(n) { return String(n).padStart(2, '0'); }
  function today(d) { d = d || new Date(); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function now() { var d = new Date(); return today(d) + 'T' + pad(d.getHours()) + ':' + pad(d.getMinutes()) + ':' + pad(d.getSeconds()); }
  function ref() { var a = new Uint8Array(10); crypto.getRandomValues(a); return Array.from(a, function (b) { return ('0' + b.toString(16)).slice(-2); }).join(''); }
  function tell(what) { listeners.forEach(function (f) { f(what); }); }

  function call(action, body) {
    var stop = new AbortController(), timer = setTimeout(function () { stop.abort(); }, 45000);
    // Sent as plain text on purpose: Apps Script does not accept a JSON content type from another site.
    return fetch(C.API_URL, { method: 'POST', body: JSON.stringify(Object.assign({ action: action, token: box.get('token') }, body)), signal: stop.signal, credentials: 'omit' })
      .then(function (r) { if (!r.ok) throw new Error('network'); return r.json(); })
      .then(function (r) {
        if (r.ok) return r;
        var e = new Error(r.error); e.code = r.error;
        throw e;
      })
      .finally(function () { clearTimeout(timer); });
  }

  // Applies one change to the copy on this device. The Apps Script does the same to the Sheet.
  function apply(op) {
    var row;
    if (op.type === 'student') {
      row = S.students.find(function (s) { return s.ID === op.id; });
      if (row) row.Status = op.status;
      return;
    }
    if (op.type === 'add') {
      if (!S.colleges.some(function (c) { return c.ID === op.id; })) S.colleges.push(Object.assign({ 'ID': op.id, 'Status': 'Not contacted', 'Sign-up code': '' }, op.fields));
      return;
    }
    row = S.colleges.find(function (c) { return c.ID === op.id; });
    if (!row) return;
    Object.assign(row, op.fields);
    if (op.log && !S.updates.some(function (u) { return u.Ref === op.ref; })) {
      S.updates.push({ 'Ref': op.ref, 'Time': op.log.time, 'College ID': op.id, 'College': row.College, 'Kind': op.log.kind, 'Note': op.log.note, 'Status after': row.Status, 'Next step': row['Next step'] || '', 'Next date': row['Next date'] || '' });
    }
  }

  function keep() { if (live) box.set('cache', { colleges: S.colleges, updates: S.updates, students: S.students }); }
  function take(d) { S.colleges = d.colleges; S.updates = d.updates; S.students = d.students; S.loaded = true; }

  function change(ops) {
    ops = [].concat(ops); version++;
    ops.forEach(function (op) { op.ref = ref(); if (op.log) op.log.time = now(); apply(op); });
    if (live) {
      outbox = outbox.concat(ops);
      if (!box.set('outbox', outbox)) S.problem = 'This device cannot store unsent changes. Keep the app open until it says Saved.';
      keep();
      flush();
    }
    tell('data');
  }

  async function flush() {
    clearTimeout(retry);
    if (!live || !outbox.length || !box.get('token')) return;
    if (busy) { again = true; return; }
    busy = true; S.sync = 'saving'; tell('sync');
    var rejected = false, added = false;
    try {
      while (outbox.length) {
        var part = outbox.slice(0, 40);
        added = added || part.some(function (op) { return op.type === 'add'; });
        var out = await call('sync', { ops: part });
        var done = {};
        out.results.forEach(function (r) { done[r.ref] = 1; if (!r.ok) rejected = true; });
        outbox = outbox.filter(function (op) { return !done[op.ref]; });
        box.set('outbox', outbox);
      }
      S.sync = 'saved';
    } catch (e) {
      trouble(e);
      if (e.code !== 'signed_out') retry = setTimeout(flush, 20000);
    }
    busy = false; tell('sync');
    if (rejected) tell('rejected');
    // A new college gets its sign-up link from the Sheet, so fetch it.
    if (rejected || (added && !outbox.length)) refresh();
    if (again) { again = false; flush(); }
  }

  function trouble(e) {
    if (e.code === 'signed_out') { box.del('token'); S.sync = 'signed_out'; tell('signed_out'); }
    else S.sync = e.code === 'sheet_not_ready' ? 'not_ready' : 'offline';
  }

  async function refresh() {
    if (!live) { tell('data'); return true; }
    if (!box.get('token')) return false;
    S.sync = 'saving'; tell('sync');
    try {
      if (outbox.length) await flush();
      if (!box.get('token')) return false;
      var d, before;
      // If something was changed here while loading, that copy is already old: load again.
      do { before = version; d = await call('data'); } while (before !== version && !outbox.length);
      take(d);
      outbox.forEach(apply);
      keep();
      S.sync = outbox.length ? 'offline' : 'saved';
      tell('data');
      return true;
    } catch (e) { trouble(e); return false; } finally { tell('sync'); }
  }

  function start() {
    if (!live) { take(window.SW_SAMPLE()); return true; }
    if (!box.get('token')) return false;
    var c = box.get('cache');
    if (c && c.colleges) { take(c); }
    refresh();
    return true;
  }

  async function login(passcode) {
    var r = await call('login', { passcode: passcode });
    if (!box.set('token', r.token)) { /* private window: stays signed in until it closes */ }
    return refresh();
  }

  function logout() {
    var end = call('logout').catch(function () { /* the session ends by itself after 30 days */ });
    ['token', 'cache', 'outbox', 'filters'].forEach(box.del);
    outbox = []; S.colleges = []; S.updates = []; S.students = []; S.loaded = false;
    return end;
  }

  addEventListener('online', function () { flush(); });
  document.addEventListener('visibilitychange', function () { if (!document.hidden) flush(); });

  return { state: S, start: start, login: login, logout: logout, change: change, refresh: refresh, today: today, box: box,
    waiting: function () { return outbox.length; }, signedIn: function () { return !live || !!box.get('token'); }, on: function (f) { listeners.push(f); }, newId: function () { return 'C' + ref().slice(0, 10); } };
})();
