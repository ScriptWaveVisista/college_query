(function () {
  'use strict';
  var C = window.SW_CONFIG, store = window.Store, S = store.state;
  var $ = function (id) { return document.getElementById(id); };
  var STATUSES = ['Not contacted', 'Called', 'Visit booked', 'Met', 'Demo agreed', 'Demo done', 'Passes sold', 'Not interested'];
  var STEPS = ['', 'Call', 'Visit', 'Send details', 'Demo', 'Collect payments'];
  var TYPES = ['Engineering', 'Degree', 'Polytechnic', 'MBA / MCA', 'University / institute'];
  var STAGE = { 'Not contacted': 'none', 'Called': 'talk', 'Visit booked': 'talk', 'Met': 'talk', 'Demo agreed': 'demo', 'Demo done': 'demo', 'Passes sold': 'sold', 'Not interested': 'no' };
  var STAGES = [['talk', 'In conversation'], ['demo', 'Demo agreed or done'], ['sold', 'Passes sold'], ['none', 'Not contacted']];
  var CLOSED = 'Likely closed';

  /* ---------- Safe HTML: everything put into a template is escaped unless it is itself a template ---------- */
  function Raw(s) { this.s = s; }
  function esc(v) { return String(v === null || v === undefined || v === false ? '' : v).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); }
  function put(v) { return v instanceof Raw ? v.s : Array.isArray(v) ? v.map(put).join('') : esc(v); }
  function html(parts) { var v = arguments; return new Raw(parts.reduce(function (a, p, i) { return a + put(v[i]) + p; })); }
  function show(el, tpl) { el.innerHTML = put(tpl); }
  function link(u) { return /^https?:\/\//i.test(u || '') ? u : ''; }

  /* ---------- Facts ---------- */
  function num(v) { var n = Number(v); return isFinite(n) && v !== '' && v !== null ? n : 0; }
  function fmt(n) { return Number(n).toLocaleString('en-IN'); }
  function byId(id) { return S.colleges.find(function (c) { return c.ID === id; }); }
  function route(c) { return String(c.Route || 'No route').replace(/^\d+\s+/, ''); }
  function priority(c) { return String(c.Priority || '').replace(/^\d+\s+/, ''); }
  function active(c) { return c.Priority !== CLOSED && c.Status !== 'Not interested'; }
  function plural(n, one, many) { return fmt(n) + ' ' + (n === 1 ? one : many || one + 's'); }
  function paidAt(c) { return c['Sign-up code'] ? S.students.filter(function (s) { return s['Sign-up code'] === c['Sign-up code'] && s.Interest === 'Coding Pass' && (s.Status === 'Paid' || s.Status === 'Access given'); }).length : 0; }
  function passes(c) { return Math.max(num(c['Passes sold']), paidAt(c)); }
  function toDate(s) { var p = String(s).slice(0, 10).split('-'); return new Date(+p[0], p[1] - 1, +p[2]); }
  function daysTo(s) { return Math.round((toDate(s) - toDate(store.today())) / 864e5); }
  function dateText(s, long) { return s ? toDate(s).toLocaleDateString('en-IN', long ? { weekday: 'long', day: 'numeric', month: 'long' } : { weekday: 'short', day: 'numeric', month: 'short' }) : ''; }
  function due(s) {
    var n = daysTo(s);
    return n === 0 ? 'Today' : n === 1 ? 'Tomorrow' : n === -1 ? '1 day late' : n < 0 ? -n + ' days late' : dateText(s);
  }
  function clock(mins) { mins = Math.round(mins / 5) * 5; var h = Math.floor(mins / 60) % 24; return (h % 12 || 12) + ':' + String(mins % 60).padStart(2, '0') + (h < 12 ? ' am' : ' pm'); }
  function hours(mins) { mins = Math.round(mins / 5) * 5; var h = Math.floor(mins / 60), m = mins % 60; return (h ? h + ' h' : '') + (h && m ? ' ' : '') + (m || !h ? m + ' min' : ''); }
  function phones(v) {
    return String(v || '').split(/[\/,;]/).map(function (p) { return p.trim(); }).filter(function (p) { return p.replace(/\D/g, '').length >= 7; }).map(function (p) {
      var d = p.replace(/\D/g, '');
      var mobile = d.replace(/^(?:0|91)(?=\d{10}$)/, '');
      return { text: p, tel: d.length === 10 && !/^1800/.test(d) ? '+91' + d : d, wa: /^[6-9]\d{9}$/.test(mobile) ? '91' + mobile : '' };
    });
  }
  function place(c) { return [c.College, c.Town, c.State].filter(Boolean).join(', '); }
  function directions(stops) {
    var q = new URLSearchParams({ api: '1', origin: C.HOME, travelmode: 'driving' });
    if (stops.length === 1) q.set('destination', place(stops[0]));
    else { q.set('destination', C.HOME); q.set('waypoints', stops.map(place).join('|')); }
    return 'https://www.google.com/maps/dir/?' + q;
  }
  function signupLink(code) { return new URL('register.html' + (code ? '?c=' + encodeURIComponent(code) : ''), location.href.split('#')[0]).href; }
  function pill(status) { return html`<span class="pill ${STAGE[status] || 'none'}">${status || 'Not contacted'}</span>`; }
  function options(list, value, label) { return list.map(function (o) { return html`<option value="${o}" ${new Raw(String(o) === String(value) ? 'selected' : '')}>${label ? label(o) : o}</option>`; }); }

  /* ---------- View state ---------- */
  var saved = store.box.get('filters') || {};
  var F = Object.assign({ q: '', status: '', route: '', priority: '', sort: 'priority' }, saved);
  var T = { route: '', date: '', mode: 'bike', start: '08:30', stay: 45, picked: null };
  var P = { q: '', status: '', college: '' };
  var view = 'today', openId = null, addOpen = false;

  /* ---------- Today ---------- */
  function today() {
    var follow = S.colleges.filter(function (c) { return c['Next date'] && c.Status !== 'Not interested'; }).sort(function (a, b) { return a['Next date'] < b['Next date'] ? -1 : 1; });
    var now = follow.filter(function (c) { return daysTo(c['Next date']) <= 0; });
    var soon = follow.filter(function (c) { var n = daysTo(c['Next date']); return n > 0 && n <= 7; });
    var open = S.colleges.filter(active);
    var contacted = S.colleges.filter(function (c) { return c.Status !== 'Not contacted'; }).length;
    var demos = S.colleges.filter(function (c) { return ['Demo agreed', 'Demo done', 'Passes sold'].indexOf(c.Status) >= 0; }).length;
    var promised = S.colleges.reduce(function (n, c) { return n + num(c['Students promised']); }, 0);
    var sold = S.colleges.reduce(function (n, c) { return n + passes(c); }, 0);
    var starters = open.filter(function (c) { return c.Status === 'Not contacted' && c.Phone; }).sort(order('priority')).slice(0, 5);
    var figures = [[contacted, 'colleges contacted', 'of ' + fmt(S.colleges.length)], [demos, 'demos agreed', 'or already done'], [promised, 'students promised', 'by colleges'], [sold, 'passes sold', '₹' + fmt(sold * C.PASS_PRICE) + ' in total']];

    var names = Array.from(new Set(open.map(function (c) { return c.Route; }))).sort();
    var groups = names.map(function (r) {
      var list = open.filter(function (c) { return c.Route === r; }), kms = list.map(function (c) { return num(c['Distance km']); });
      var by = {}; list.forEach(function (c) { var k = STAGE[c.Status]; by[k] = (by[k] || 0) + 1; });
      return { r: r, n: list.length, by: by, name: route(list[0]), from: Math.min.apply(0, kms), to: Math.max.apply(0, kms) };
    });
    var most = Math.max.apply(0, groups.map(function (g) { return g.n; }).concat(1));

    return html`
      <div class="head"><h1>${dateText(store.today(), true)}</h1></div>
      <section class="figures" aria-label="Progress so far">${figures.map(function (f) { return html`<div><b>${fmt(f[0])}</b><span>${f[1]}</span><small>${f[2]}</small></div>`; })}</section>
      <div class="cols">
        <section class="card">
          <h2>${now.length ? plural(now.length, 'follow-up') + ' due' : 'Nothing due today'}</h2>
          ${now.length ? followList(now) : html`<p>${S.updates.length ? 'You are up to date.' : 'Set a next step and date on a college, and it shows up here on the day.'}</p>`}
          ${soon.length ? html`<h3>Next 7 days</h3>${followList(soon)}` : ''}
        </section>
        <section class="card">
          <h2>Call these next</h2>
          ${starters.length ? html`<ul class="list">${starters.map(function (c) {
            var p = phones(c.Phone)[0];
            return html`<li><button type="button" class="row" data-open="${c.ID}"><strong>${c.College}</strong><span>${c.Town}, ${fmt(num(c['Distance km']))} km</span></button>${p ? html`<a class="btn secondary small" href="tel:${p.tel}" aria-label="Call ${c.College}">Call</a>` : ''}</li>`;
          })}</ul>` : html`<p>Every college with a phone number has been contacted.</p>`}
        </section>
      </div>
      <section class="card">
        <h2>Progress by route</h2>
        <p class="legend">${STAGES.map(function (s) { return html`<span class="${s[0]}">${s[1]}</span>`; })}</p>
        <div class="routes">${groups.map(function (g) {
          var words = STAGES.filter(function (s) { return g.by[s[0]]; }).map(function (s) { return g.by[s[0]] + ' ' + s[1].toLowerCase(); }).join(', ');
          return html`<button type="button" data-route="${g.r}" title="${words}" aria-label="${g.name}: ${words}">
            <span class="name">${g.name}<small>${g.from === g.to ? g.to : g.from + ' to ' + g.to} km</small></span>
            <span class="track"><span class="bar" style="width:${(g.n / most * 100).toFixed(1)}%">${STAGES.map(function (s) { return g.by[s[0]] ? html`<i class="${s[0]}" style="flex:${g.by[s[0]]}"></i>` : ''; })}</span></span>
            <span class="count">${g.n - (g.by.none || 0)} of ${g.n}</span></button>`;
        })}</div>
        <p class="small">The number shows how many colleges you have contacted on that route. Likely closed and not interested colleges are left out.</p>
      </section>
      ${S.live ? html`<p class="foot"><button type="button" class="btn text" data-act="logout">Sign out of this device</button></p>` : ''}`;
  }
  function followList(list) {
    return html`<ul class="list">${list.map(function (c) {
      var late = daysTo(c['Next date']) < 0;
      return html`<li><button type="button" class="row" data-open="${c.ID}"><strong>${c.College}</strong><span>${c['Next step'] || 'Follow up'}, ${c.Town}</span></button><span class="when ${late ? 'late' : ''}">${due(c['Next date'])}</span></li>`;
    })}</ul>`;
  }

  /* ---------- Colleges ---------- */
  function order(by) {
    var p = ['1 Start here', '2 Next', '3 Later', 'Call first', CLOSED];
    var rank = function (c) { var i = p.indexOf(c.Priority); return i < 0 ? 2.5 : i; };
    return function (a, b) {
      if (by === 'date') { var x = a['Next date'] || '9999', y = b['Next date'] || '9999'; if (x !== y) return x < y ? -1 : 1; }
      if (by === 'name') return a.College.localeCompare(b.College);
      if (by === 'priority' && rank(a) !== rank(b)) return rank(a) - rank(b);
      return num(a['Distance km']) - num(b['Distance km']) || a.College.localeCompare(b.College);
    };
  }
  function filtered() {
    var words = F.q.toLowerCase().split(/\s+/).filter(Boolean);
    return S.colleges.filter(function (c) {
      if (F.status && c.Status !== F.status) return false;
      if (F.route && c.Route !== F.route) return false;
      if (F.priority ? c.Priority !== F.priority : c.Priority === CLOSED && !words.length) return false;
      if (!words.length) return true;
      // Dots are ignored, so "gprec" style and "k v" searches still find "K.V."
      var hay = [c.College, c.Town, c['Contact person'], c.Phone, c.Email, c.Type].join(' ').toLowerCase(), plain = hay.replace(/[.\s]/g, '');
      return words.every(function (w) { return hay.indexOf(w) >= 0 || plain.indexOf(w.replace(/\./g, '')) >= 0; });
    }).sort(order(F.sort));
  }
  function colleges() {
    var routes = Array.from(new Set(S.colleges.map(function (c) { return c.Route; }).filter(Boolean))).sort();
    var ranks = Array.from(new Set(S.colleges.map(function (c) { return c.Priority; }).filter(Boolean))).sort(function (a, b) { return order('priority')({ Priority: a, College: '' }, { Priority: b, College: '' }); });
    return html`
      <div class="head"><h1>Colleges</h1><button type="button" class="btn primary" data-act="add">Add college</button></div>
      <div class="filters">
        <label class="search"><span class="sr">Search colleges</span><input type="search" id="f-q" value="${F.q}" placeholder="Search name, town or person"></label>
        <label><span class="sr">Status</span><select id="f-status"><option value="">Any status</option>${options(STATUSES, F.status)}</select></label>
        <label><span class="sr">Route</span><select id="f-route"><option value="">All routes</option>${options(routes, F.route, function (r) { return r.replace(/^\d+\s+/, ''); })}</select></label>
        <label><span class="sr">Priority</span><select id="f-priority"><option value="">Any priority</option>${options(ranks, F.priority, function (r) { return r.replace(/^\d+\s+/, ''); })}</select></label>
        <label><span class="sr">Sort</span><select id="f-sort">${options(['priority', 'distance', 'date', 'name'], F.sort, function (s) { return { priority: 'Priority first', distance: 'Nearest first', date: 'Next date first', name: 'Name A to Z' }[s]; })}</select></label>
      </div>
      <div id="results">${results()}</div>`;
  }
  function results() {
    var list = filtered(), hidden = !F.priority && !F.q ? S.colleges.filter(function (c) { return c.Priority === CLOSED; }).length : 0;
    var any = F.q || F.status || F.route || F.priority;
    if (!list.length) return html`<div class="empty"><h2>No colleges match</h2><p>Try fewer words or clear the filters.</p><button type="button" class="btn secondary" data-act="clear">Clear filters</button></div>`;
    return html`<p class="tally">${plural(list.length, 'college')}${hidden ? html`, with ${hidden} likely closed hidden` : ''} ${any ? html`<button type="button" class="btn text" data-act="clear">Clear filters</button>` : ''}</p>
      <div class="table" role="list">
        <div class="tr th" aria-hidden="true"><span>College</span><span>Distance</span><span>Contact</span><span>Status</span><span>Next step</span></div>
        ${list.map(function (c) {
          return html`<div role="listitem"><button type="button" class="tr" data-open="${c.ID}">
            <span class="c-name"><strong>${c.College}</strong><small>${c.Town}${priority(c) ? html`<em>${priority(c)}</em>` : ''}</small></span>
            <span class="c-km">${fmt(num(c['Distance km']))} km</span>
            <span class="c-who">${c['Contact person'] || (c.Phone ? 'College office' : 'No contact yet')}<small>${String(c.Phone || '')}</small></span>
            <span class="c-status">${pill(c.Status)}</span>
            <span class="c-next">${c['Next step'] || c['Next date'] ? html`${c['Next step'] || 'Follow up'}${c['Next date'] ? html`<small class="${daysTo(c['Next date']) < 0 ? 'late' : ''}">${due(c['Next date'])}</small>` : ''}` : ''}</span>
          </button></div>`;
        })}
      </div>`;
  }

  /* ---------- One college ---------- */
  function detail(c) {
    var ps = phones(c.Phone), log = S.updates.filter(function (u) { return u['College ID'] === c.ID; }).sort(function (a, b) { return a.Time < b.Time ? 1 : -1; });
    var km = num(c['Distance km']), signups = c['Sign-up code'] ? S.students.filter(function (s) { return s['Sign-up code'] === c['Sign-up code']; }).length : 0, paid = paidAt(c);
    var site = link(c['Contact page']), li = link(c['LinkedIn link']), map = link(c['Map link']);
    var warn = c.Priority === CLOSED || c.Priority === 'Call first' || /call|check|closed|same college/i.test(c['Listing check'] || '');
    return html`
      <header class="sheet-head"><div><h2 id="sheet-title" tabindex="-1">${c.College}</h2><p>${c.Town}. ${c.Type}. ${pill(c.Status)}</p></div><button type="button" class="x" data-act="close" aria-label="Close">×</button></header>
      <div class="sheet-body">
        ${warn && c['Listing check'] ? html`<p class="note warn">${c['Listing check']}</p>` : ''}
        <dl class="facts"><div><dt>From Dhone</dt><dd>${fmt(km)} km</dd></div><div><dt>Round trip</dt><dd>${fmt(km * 2)} km</dd></div><div><dt>Bike, one way</dt><dd>${hours(Math.max(5, km / C.BIKE_KMPH * 60))}</dd></div><div><dt>Priority</dt><dd>${priority(c) || 'Not set'}</dd></div></dl>

        <section>
          <h3>Contact</h3>
          ${c['Contact person'] ? html`<p class="person">${c['Contact person']}</p>` : ''}
          ${ps.map(function (p) { return html`<div class="contact"><span>${p.text}</span><a class="btn primary small" href="tel:${p.tel}">Call</a>${p.wa ? html`<a class="btn secondary small" href="https://wa.me/${p.wa}" target="_blank" rel="noopener">WhatsApp</a>` : ''}</div>`; })}
          ${c.Email ? html`<div class="contact"><span>${c.Email}</span><a class="btn secondary small" href="mailto:${c.Email}">Email</a></div>` : ''}
          ${!ps.length && !c.Email ? html`<p>No phone or email yet. Add one when you find it.</p>` : ''}
          ${c['Other contacts'] ? html`<p>${c['Other contacts']}</p>` : ''}
          <p class="links"><a href="${directions([c])}" target="_blank" rel="noopener">Directions</a>${map ? html`<a href="${map}" target="_blank" rel="noopener">Map listing</a>` : ''}${site ? html`<a href="${site}" target="_blank" rel="noopener">College page</a>` : ''}${li ? html`<a href="${li}" target="_blank" rel="noopener">LinkedIn search</a>` : ''}</p>
          ${c['Contact source'] ? html`<p class="small">Contact found on: ${c['Contact source']}</p>` : ''}
        </section>

        <form class="panel" data-form="log" data-id="${c.ID}">
          <h3>Add an update</h3>
          <fieldset class="seg"><legend class="sr">What did you do?</legend>${['Call', 'Visit', 'WhatsApp', 'Email', 'Note'].map(function (k, i) { return html`<label><input type="radio" name="kind" value="${k}" ${new Raw(i ? '' : 'checked')}><span>${k}</span></label>`; })}</fieldset>
          <label class="field">What happened?<textarea name="note" rows="3" maxlength="2000" placeholder="Who you spoke to and what they said"></textarea></label>
          <label class="field">Status now<select name="Status">${options(STATUSES, c.Status || 'Not contacted')}</select></label>
          <div class="two">
            <label class="field">Next step<select name="Next step">${options(STEPS.indexOf(c['Next step'] || '') < 0 ? STEPS.concat(c['Next step']) : STEPS, c['Next step'] || '', function (s) { return s || 'None'; })}</select></label>
            <label class="field">On<input type="date" name="Next date" value="${c['Next date'] || ''}"></label>
          </div>
          <button class="btn primary wide">Save update</button>
        </form>

        <form data-form="numbers" data-id="${c.ID}">
          <h3>Demo and passes</h3>
          <div class="three">
            <label class="field">Demo date<input type="date" name="Demo date" value="${c['Demo date'] || ''}"></label>
            <label class="field">Students promised<input type="number" inputmode="numeric" min="0" max="100000" name="Students promised" value="${c['Students promised']}"></label>
            <label class="field">Passes sold<input type="number" inputmode="numeric" min="0" max="100000" name="Passes sold" value="${c['Passes sold']}"></label>
          </div>
          ${paid ? html`<p class="small">${plural(paid, 'sign-up')} marked paid. The higher of the two numbers is counted.</p>` : ''}
          <button class="btn secondary">Save numbers</button>
        </form>

        <section>
          <h3>Student sign-up link</h3>
          ${c['Sign-up code'] ? html`<p>Show the QR code at the demo. Students who scan it are saved under this college.${signups ? ' ' + plural(signups, 'sign-up') + ' so far.' : ''}</p>
          <p class="actions"><button type="button" class="btn secondary" data-act="qr" data-id="${c.ID}">Show QR code</button><button type="button" class="btn text" data-act="copy" data-code="${c['Sign-up code']}">Copy link</button></p>`
          : html`<p>The link is created when this college reaches your Google Sheet. Press the sync button at the top, then open the college again.</p>`}
        </section>

        <section>
          <h3>History</h3>
          ${log.length ? html`<ol class="log">${log.map(function (u) { return html`<li><b>${u.Kind}</b> <time>${dateText(u.Time)}</time><p>${u.Note || 'No note'}</p><small>${u['Status after'] || ''}</small></li>`; })}</ol>` : html`<p>No updates yet.</p>`}
        </section>

        <details><summary>Edit college details</summary>${editForm(c)}</details>
      </div>`;
  }
  function editForm(c) {
    var routes = Array.from(new Set(S.colleges.map(function (x) { return x.Route; }).filter(Boolean))).sort();
    var ranks = ['1 Start here', '2 Next', '3 Later', 'Call first', CLOSED];
    return html`<form data-form="${c.ID ? 'edit' : 'add'}" data-id="${c.ID || ''}">
      <label class="field">College name<input name="College" maxlength="400" required value="${c.College || ''}"></label>
      <div class="two"><label class="field">Town<input name="Town" maxlength="400" required value="${c.Town || ''}"></label>
      <label class="field">Road km from Dhone<input name="Distance km" type="number" inputmode="decimal" min="0" max="5000" step="any" required value="${c['Distance km']}"></label></div>
      <div class="two"><label class="field">Route<select name="Route">${options(routes, c.Route, function (r) { return r.replace(/^\d+\s+/, ''); })}</select></label>
      <label class="field">Type<select name="Type">${options(TYPES.indexOf(c.Type || TYPES[0]) < 0 ? TYPES.concat(c.Type) : TYPES, c.Type)}</select></label></div>
      <label class="field">Priority<select name="Priority">${options(ranks, c.Priority || '2 Next', function (r) { return r.replace(/^\d+\s+/, ''); })}</select></label>
      <label class="field">Contact person and role<input name="Contact person" maxlength="400" value="${c['Contact person'] || ''}"></label>
      <div class="two"><label class="field">Phone<input name="Phone" type="text" inputmode="tel" maxlength="400" value="${String(c.Phone || '')}"></label>
      <label class="field">Email<input name="Email" type="email" maxlength="400" value="${c.Email || ''}"></label></div>
      <label class="field">Notes<textarea name="Notes" rows="3" maxlength="4000">${c.Notes || ''}</textarea></label>
      <button class="btn ${c.ID ? 'secondary' : 'primary wide'}">${c.ID ? 'Save details' : 'Add college'}</button>
    </form>`;
  }

  /* ---------- Trips ---------- */
  function trips() {
    var open = S.colleges.filter(active), routes = Array.from(new Set(open.map(function (c) { return c.Route; }).filter(Boolean))).sort();
    if (routes.indexOf(T.route) < 0) { T.route = routes[1] || routes[0] || ''; T.picked = null; }
    if (!T.date) { var d = new Date(); do { d.setDate(d.getDate() + 1); } while (d.getDay() === 0); T.date = store.today(d); }
    var list = open.filter(function (c) { return c.Route === T.route; }).sort(order('distance'));
    if (!T.picked) T.picked = new Set(list.slice().sort(order('priority')).filter(function (c) { return STAGE[c.Status] === 'none' || c['Next step'] === 'Visit'; }).slice(0, 3).map(function (c) { return c.ID; }));
    var planned = {};
    S.colleges.forEach(function (c) { if (c['Next step'] === 'Visit' && c['Next date'] && daysTo(c['Next date']) >= 0) (planned[c['Next date']] = planned[c['Next date']] || []).push(c); });
    var dates = Object.keys(planned).sort();
    return html`
      <div class="head"><h1>Plan a trip</h1></div>
      ${dates.length ? html`<section class="card"><h2>Planned visits</h2><ul class="list">${dates.map(function (d) {
        var stops = planned[d].sort(order('distance'));
        return html`<li class="trip"><div><strong>${dateText(d)}</strong><p>${stops.map(function (c) { return html`<button type="button" class="inline" data-open="${c.ID}">${c.College}</button>`; })}</p></div>${stops.length <= 9 ? html`<a class="btn secondary small" href="${directions(stops)}" target="_blank" rel="noopener">Open map</a>` : ''}</li>`;
      })}</ul></section>` : ''}
      <div class="filters">
        <label class="grow">Route<select id="t-route">${options(routes, T.route, function (r) { return r.replace(/^\d+\s+/, ''); })}</select></label>
        <label>Date<input type="date" id="t-date" value="${T.date}" min="${store.today()}"></label>
        <label>Travel by<select id="t-mode">${options(['bike', 'car'], T.mode, function (m) { return m === 'bike' ? 'Bike' : 'Car'; })}</select></label>
        <label>Leave at<input type="time" id="t-start" value="${T.start}"></label>
        <label>At each college<select id="t-stay">${options([30, 45, 60, 90], T.stay, function (m) { return hours(m); })}</select></label>
      </div>
      <div class="cols plan">
        <section class="card"><h2>Choose colleges</h2><div class="pick">${list.map(function (c) {
          return html`<label><input type="checkbox" data-pick="${c.ID}" ${new Raw(T.picked.has(c.ID) ? 'checked' : '')}><span><strong>${c.College}</strong><small>${c.Town}, ${fmt(num(c['Distance km']))} km. ${c.Status}${c.Phone ? '' : '. No phone'}</small></span></label>`;
        })}</div></section>
        <section class="road" id="road" aria-live="polite">${road()}</section>
      </div>`;
  }
  function plan() {
    var stops = Array.from(T.picked || []).map(byId).filter(Boolean).sort(order('distance'));
    var speed = T.mode === 'bike' ? C.BIKE_KMPH : C.CAR_KMPH, p = (T.start || '08:30').split(':'), t = p[0] * 60 + +p[1], at = 0, total = 0, out = [];
    stops.forEach(function (c) {
      var km = num(c['Distance km']), hop = out.length ? Math.max(3, km - at) : Math.max(1, km);
      t += hop / speed * 60; total += hop;
      out.push({ c: c, km: km, arrive: t }); t += +T.stay; at = km;
    });
    if (stops.length) { total += Math.max(1, at); t += Math.max(1, at) / speed * 60; }
    return { stops: out, km: Math.round(total), home: t };
  }
  function road() {
    var p = plan(), n = p.stops.length;
    if (!n) return html`<h2>Your day</h2><p>Tick the colleges you want to visit and the day is worked out here.</p>`;
    var warn = [], last = p.stops[n - 1];
    if (toDate(T.date).getDay() === 0) warn.push('This is a Sunday, when most colleges are closed.');
    if (last.arrive > 16 * 60) warn.push('You reach the last college after 4 pm, when offices may be closing. Leave earlier or visit fewer.');
    if (T.mode === 'bike' && p.km > 160) warn.push('That is a long day on a bike. A car, train or bus is safer for this trip.');
    var cold = p.stops.filter(function (s) { return s.c.Status !== 'Visit booked' && s.c.Status !== 'Demo agreed'; }).length;
    if (cold && last.km > 80) warn.push((cold === n ? 'None of these visits is' : cold + ' of these visits ' + (cold === 1 ? 'is not' : 'are not')) + ' booked. Phone ahead before going this far.');
    return html`<h2>${dateText(T.date, true)}</h2>
      <p class="sum">About ${fmt(p.km)} km. Home by about ${clock(p.home)}.</p>
      <ol class="line"><li class="home"><time>${clock(T.start.split(':')[0] * 60 + +T.start.split(':')[1])}</time><div><strong>Leave home</strong></div></li>
      ${p.stops.map(function (s) { var ph = phones(s.c.Phone)[0]; return html`<li><time>${clock(s.arrive)}</time><div><button type="button" class="inline" data-open="${s.c.ID}">${s.c.College}</button><small>${s.c.Town}, ${fmt(s.km)} km from home${ph ? html`. <a href="tel:${ph.tel}">Call ahead</a>` : '. No phone number'}</small></div></li>`; })}
      <li class="home"><time>${clock(p.home)}</time><div><strong>Back home</strong></div></li></ol>
      ${warn.map(function (w) { return html`<p class="note warn">${w}</p>`; })}
      <p class="actions"><button type="button" class="btn primary" data-act="saveTrip">Save trip</button>${n <= 9 ? html`<a class="btn ghost" href="${directions(p.stops.map(function (s) { return s.c; }))}" target="_blank" rel="noopener">Open in Google Maps</a>` : ''}</p>
      <p class="small">${n > 9 ? 'Google Maps takes at most 9 stops. ' : n > 3 ? 'Google Maps on a phone may show only the first 3 stops. ' : ''}Times are estimates at ${T.mode === 'bike' ? C.BIKE_KMPH : C.CAR_KMPH} km an hour. Check the live route before you leave.</p>`;
  }

  /* ---------- Students ---------- */
  function studentList() {
    var words = P.q.toLowerCase().split(/\s+/).filter(Boolean);
    return S.students.filter(function (s) {
      if (P.status && s.Status !== P.status) return false;
      if (P.college && s.College !== P.college) return false;
      var hay = [s.Name, s.Phone, s.College, s.Course].join(' ').toLowerCase();
      return words.every(function (w) { return hay.indexOf(w) >= 0; });
    }).sort(function (a, b) { return a.Time < b.Time ? 1 : -1; });
  }
  function students() {
    var names = Array.from(new Set(S.students.map(function (s) { return s.College; }))).sort();
    return html`<div class="head"><h1>Students</h1><span class="actions"><button type="button" class="btn text" data-act="copy" data-code="">Copy general link</button><button type="button" class="btn secondary" data-act="csv">Download list</button></span></div>
      ${S.students.length ? html`<div class="filters">
        <label class="search"><span class="sr">Search students</span><input type="search" id="p-q" value="${P.q}" placeholder="Search name, phone or course"></label>
        <label><span class="sr">Status</span><select id="p-status"><option value="">Any status</option>${options(['New', 'Paid', 'Access given', 'Cancelled'], P.status)}</select></label>
        <label class="grow"><span class="sr">College</span><select id="p-college"><option value="">All colleges</option>${options(names, P.college)}</select></label></div>
        <div id="people">${people()}</div>`
      : html`<div class="empty"><h2>No sign-ups yet</h2><p>Open a college and show its QR code at your demo. Students who sign up appear here.</p><a class="btn secondary" href="#colleges">Go to colleges</a></div>`}`;
  }
  function people() {
    var list = studentList();
    if (!list.length) return html`<div class="empty"><h2>No students match</h2><p>Try fewer words or another college.</p></div>`;
    var pass = list.filter(function (s) { return s.Interest === 'Coding Pass' && s.Status !== 'Cancelled'; }), paid = pass.filter(function (s) { return s.Status !== 'New'; }).length;
    return html`<p class="tally">${plural(list.length, 'sign-up')}. ${plural(pass.length, 'wants', 'want')} the Coding Pass, and ${fmt(paid)} paid.</p>
      <div class="people">${list.slice(0, 400).map(function (s) {
        var ph = phones(s.Phone)[0];
        return html`<article><div class="who"><strong>${s.Name}</strong><small>${s.College}${s.Course || s.Year ? html`. ${[s.Course, s.Year].filter(Boolean).join(', ')}` : ''}</small></div>
          <span class="tag ${s.Interest === 'Coding Pass' ? 'pass' : ''}">${s.Interest}</span>
          <span class="reach">${ph ? html`<a href="tel:${ph.tel}">${ph.text}</a>` : String(s.Phone)}${ph && ph.wa ? html`<a href="https://wa.me/${ph.wa}" target="_blank" rel="noopener">WhatsApp</a>` : ''}</span>
          <label><span class="sr">Status of ${s.Name}</span><select data-student="${s.ID}">${options(['New', 'Paid', 'Access given', 'Cancelled'], s.Status)}</select></label></article>`;
      })}</div>${list.length > 400 ? html`<p class="small">Showing the newest 400. Search or pick a college to see others.</p>` : ''}`;
  }

  /* ---------- Sign in ---------- */
  function signIn() {
    return html`<div class="signin"><form data-form="login"><p class="brand">ScriptWave <span>Outreach</span></p><h1>Enter your passcode</h1>
      <label class="field"><span class="sr">Passcode</span><input type="password" id="passcode" name="passcode" autocomplete="current-password" required></label>
      <p class="error" id="login-error" role="alert"></p><button class="btn primary wide">Sign in</button>
      <p class="small">Forgot it? Open your Google Sheet and choose ScriptWave, then Set passcode.</p></form></div>`;
  }
  var ERRORS = { wrong_passcode: 'That passcode is not right. Try again.', locked: 'Too many wrong tries. Wait 15 minutes, then try again.', no_passcode: 'No passcode is set yet. In your Google Sheet, choose ScriptWave, then Set passcode.', busy: 'Google is busy. Try again in a few seconds.' };

  /* ---------- Drawing ---------- */
  var VIEWS = { today: today, colleges: colleges, trips: trips, students: students };
  function draw() {
    var ok = store.signedIn();
    $('nav').hidden = !ok; document.body.classList.toggle('out', !ok);
    if (!ok) { closeSheet(); show($('main'), signIn()); $('notice').innerHTML = ''; return; }
    show($('notice'), S.live ? (S.sync === 'not_ready' ? html`<p>Your Google Sheet is not ready. In the Sheet, choose ScriptWave, then Prepare this sheet.</p>` : S.problem ? html`<p>${S.problem}</p>` : '') : html`<p>These are made-up sample colleges. Your own list appears once the Google Sheet is connected.</p>`);
    drawSync();
    document.querySelectorAll('[data-tab]').forEach(function (a) { if (a.dataset.tab === view) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
    show($('main'), S.loaded ? VIEWS[view]() : html`<div class="empty"><h2>${S.sync === 'offline' ? 'No connection' : 'Loading your colleges'}</h2><p>${S.sync === 'offline' ? 'Check your internet, then press Try again.' : 'The first load takes a few seconds.'}</p>${S.sync === 'offline' ? html`<button type="button" class="btn primary" data-act="refresh">Try again</button>` : ''}</div>`);
  }
  function drawSync() {
    var n = store.waiting(), text = !S.live ? 'Sample data' : S.sync === 'saving' ? 'Syncing' : n ? n + ' not sent' : S.sync === 'offline' ? 'Offline' : 'Saved';
    $('sync').textContent = text; $('sync').className = 'sync ' + (!S.live ? 'sample' : S.sync === 'saving' ? 'saving' : n || S.sync === 'offline' ? 'wait' : 'ok');
    $('sync').title = S.live ? 'Refresh from the Google Sheet' : '';
    $('sync').disabled = !S.live;
  }
  function typing() { var a = document.activeElement; return a && /INPUT|TEXTAREA|SELECT/.test(a.tagName) && ($('main').contains(a)); }
  function openSheet(tpl) { var d = $('sheet'); show(d, tpl); if (!d.open) d.showModal(); d.querySelector('.sheet-body').scrollTop = 0; $('sheet-title').focus(); }
  function closeSheet() { openId = null; addOpen = false; if ($('sheet').open) $('sheet').close(); }
  function go() {
    var h = location.hash.slice(1), m = /^college-(C[\w-]+)$/.exec(h);
    if (m) {
      var c = byId(m[1]);
      if (!$('main').firstChild) draw();
      if (c) { openId = c.ID; openSheet(detail(c)); }
      return;
    }
    closeSheet();
    var next = VIEWS[h] ? h : 'today';
    var moved = next !== view; view = next; draw();
    if (moved) scrollTo(0, 0);
  }
  function leaveSheet() { if (/^#college-/.test(location.hash)) location.hash = view; else closeSheet(); }
  var toastTimer;
  function toast(text) { $('toast').textContent = text; $('toast').className = 'on'; clearTimeout(toastTimer); toastTimer = setTimeout(function () { $('toast').className = ''; }, 3200); }

  // Unsaved words in an open college survive a redraw after another part is saved.
  function redrawSheet(savedForm) {
    var c = openId && byId(openId); if (!c || !$('sheet').open) return;
    var body = $('sheet').querySelector('.sheet-body'), top = body.scrollTop, keep = [];
    var wasOpen = body.querySelector('details') && body.querySelector('details').open;
    $('sheet').querySelectorAll('form').forEach(function (f) {
      if (f === savedForm || !f.dataset.dirty) return;
      keep.push([f.dataset.form, Array.from(new FormData(f))]);
    });
    show($('sheet'), detail(c));
    if (wasOpen) $('sheet').querySelector('details').open = true;
    keep.forEach(function (k) {
      var f = $('sheet').querySelector('[data-form="' + k[0] + '"]'); f.dataset.dirty = '1';
      k[1].forEach(function (e) { f.elements[e[0]].value = e[1]; });
    });
    $('sheet').querySelector('.sheet-body').scrollTop = top;
  }

  /* ---------- Actions ---------- */
  var act = {
    refresh: function () { store.refresh().then(function (ok) { draw(); toast(ok ? 'Up to date' : 'Could not reach Google. Your changes are kept on this device.'); }); },
    close: leaveSheet,
    clear: function () { Object.assign(F, { q: '', status: '', route: '', priority: '' }); store.box.set('filters', F); draw(); },
    add: function () { addOpen = true; openSheet(html`<header class="sheet-head"><div><h2 id="sheet-title" tabindex="-1">Add a college</h2></div><button type="button" class="x" data-act="close" aria-label="Close">×</button></header><div class="sheet-body">${editForm({ 'Distance km': '' })}</div>`); },
    qr: function (b) {
      var c = byId(b.dataset.id), url = signupLink(c['Sign-up code']), q = window.qrcode(0, 'M'); q.addData(url); q.make();
      var n = q.getModuleCount(), path = '';
      for (var y = 0; y < n; y++) for (var x = 0; x < n; x++) if (q.isDark(y, x)) path += 'M' + (x + 4) + ' ' + (y + 4) + 'h1v1h-1z';
      show($('qr'), html`<button type="button" class="x" data-act="closeQr" aria-label="Close">×</button><h2 id="qr-title">Scan to sign up</h2><p>${c.College}</p>
        <svg viewBox="0 0 ${n + 8} ${n + 8}" role="img" aria-label="QR code for the sign-up page" shape-rendering="crispEdges"><rect width="100%" height="100%" fill="#fff"/><path d="${path}" fill="#1F2A44"/></svg>
        <p class="url">${url}</p>${S.live ? '' : html`<p class="note warn">Sample only. Connect your Google Sheet before showing this to students.</p>`}`);
      $('qr').showModal();
    },
    closeQr: function () { $('qr').close(); },
    copy: function (b) {
      var url = signupLink(b.dataset.code);
      Promise.resolve().then(function () { return navigator.clipboard.writeText(url); }).then(function () { toast('Sign-up link copied'); }, function () { toast('Copy did not work. The link is ' + url); });
    },
    saveTrip: function () {
      var stops = plan().stops.map(function (s) { return s.c; });
      if (!T.date || daysTo(T.date) < 0) { toast('Choose a date from today onwards.'); return; }
      store.change(stops.map(function (c) { return { type: 'college', id: c.ID, fields: { 'Next step': 'Visit', 'Next date': T.date } }; }));
      draw(); scrollTo(0, 0); toast('Trip saved for ' + dateText(T.date));
    },
    csv: function () {
      var cols = ['Name', 'Phone', 'Email', 'College', 'Course', 'Year', 'Interest', 'Status', 'Time'];
      var cell = function (v) { v = String(v === null || v === undefined ? '' : v); if (/^[=+\-@\t]/.test(v)) v = "'" + v; return '"' + v.replace(/"/g, '""') + '"'; };
      var text = '\ufeff' + [cols].concat(studentList().map(function (s) { return cols.map(function (k) { return s[k]; }); })).map(function (r) { return r.map(cell).join(','); }).join('\r\n');
      var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: 'text/csv' })); a.download = 'scriptwave-students-' + store.today() + '.csv'; a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 5000);
    },
    logout: function (b) {
      var n = store.waiting();
      if (n && !b.dataset.sure) { b.dataset.sure = '1'; b.textContent = plural(n, 'change') + ' not sent will be lost. Press again to sign out.'; return; }
      store.logout(); location.hash = 'today'; draw();
    }
  };

  document.addEventListener('click', function (e) {
    var b = e.target.closest('[data-act],[data-open],[data-route]');
    if (!b) { if (e.target === $('sheet')) leaveSheet(); else if (e.target === $('qr')) $('qr').close(); return; }
    if (b.dataset.open) location.hash = 'college-' + b.dataset.open;
    else if (b.dataset.route) { Object.assign(F, { q: '', status: '', priority: '', route: b.dataset.route }); location.hash = 'colleges'; }
    else act[b.dataset.act](b);
  });
  $('sheet').addEventListener('cancel', function (e) { e.preventDefault(); leaveSheet(); });

  document.addEventListener('input', function (e) {
    var t = e.target, form = t.closest('form'); if (form) form.dataset.dirty = '1';
    if (/^f-/.test(t.id)) { F[t.id.slice(2)] = t.value; store.box.set('filters', F); show($('results'), results()); }
    else if (/^p-/.test(t.id)) { P[t.id.slice(2)] = t.value; show($('people'), people()); }
    else if (t.dataset.pick) { T.picked[t.checked ? 'add' : 'delete'](t.dataset.pick); show($('road'), road()); }
    else if (t.id === 't-route') { T.route = t.value; T.picked = null; draw(); $('t-route').focus(); }
    else if (/^t-/.test(t.id)) { if (t.value) T[t.id.slice(2)] = t.value; show($('road'), road()); }
    else if (t.dataset.student) { store.change({ type: 'student', id: t.dataset.student, status: t.value }); show($('people'), people()); toast('Student marked ' + t.value.toLowerCase()); }
  });

  document.addEventListener('submit', async function (e) {
    e.preventDefault();
    var f = e.target, kind = f.dataset.form, id = f.dataset.id, v = {}, c = byId(id);
    new FormData(f).forEach(function (x, k) { v[k] = typeof x === 'string' ? x.trim() : x; });
    if (kind === 'login') {
      var b = f.querySelector('button'); b.disabled = true; b.textContent = 'Signing in'; $('login-error').textContent = '';
      try { await store.login(v.passcode); draw(); go(); }
      catch (err) { b.disabled = false; b.textContent = 'Sign in'; $('login-error').textContent = ERRORS[err.code] || 'Could not reach Google. Check your internet and the address in config.js.'; $('passcode').select(); }
      return;
    }
    if (kind === 'log') {
      var fields = {};
      ['Status', 'Next step', 'Next date'].forEach(function (k) { if (v[k] !== String(c[k] || '')) fields[k] = v[k]; });
      if (v.kind !== 'Note') fields['Last contacted'] = store.today();
      if (v.kind === 'Note' && !v.note && !Object.keys(fields).length) { toast('Write a note first.'); f.elements.note.focus(); return; }
      store.change({ type: 'college', id: id, fields: fields, log: { kind: v.kind, note: v.note } });
      draw(); redrawSheet(f); toast('Update saved');
    } else if (kind === 'numbers') {
      ['Students promised', 'Passes sold'].forEach(function (k) { v[k] = v[k] === '' ? '' : Number(v[k]); });
      store.change({ type: 'college', id: id, fields: v }); draw(); redrawSheet(f); toast('Numbers saved');
    } else if (kind === 'edit') {
      var diff = {}; v['Distance km'] = Number(v['Distance km']);
      Object.keys(v).forEach(function (k) { if (String(v[k]) !== String(c[k] === undefined || c[k] === null ? '' : c[k])) diff[k] = v[k]; });
      if (Object.keys(diff).length) store.change({ type: 'college', id: id, fields: diff });
      draw(); redrawSheet(f); toast('Details saved');
    } else if (kind === 'add') {
      v['Distance km'] = Number(v['Distance km']); v.State = 'Andhra Pradesh';
      var nid = store.newId(); store.change({ type: 'add', id: nid, fields: v }); closeSheet(); draw(); location.hash = 'college-' + nid; toast('College added');
    }
  });

  addEventListener('hashchange', go);
  store.on(function (what) {
    if (what === 'sync') drawSync();
    if (what === 'data' && !typing() && !$('sheet').open) draw();
    if (what === 'data' && openId && !$('sheet').contains(document.activeElement && document.activeElement.closest('input,textarea,select'))) redrawSheet();
    if (what === 'signed_out') draw();
    if (what === 'rejected') toast('One change was not accepted by the Sheet, so the saved version is shown.');
  });
  store.start(); draw(); go();
})();
