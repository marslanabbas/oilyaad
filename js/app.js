/* OilYaad UI. User text always goes in through textContent. */
(function () {
  'use strict';
  var C = window.OilYaadCore;
  var KEY = 'oilyaad.v1', DEMO_KEY = 'oilyaad.demo', BACKUP_KEY = 'oilyaad.lastBackup';
  var ST = { due: ['Due', 'due'], soon: ['Jald due', 'soon'], ok: ['Theek', 'ok'], none: ['Record nahi', 'none'] };

  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function h(tag, a, kids) {
    var el = document.createElement(tag);
    if (a) Object.keys(a).forEach(function (k) {
      var v = a[k]; if (v == null || v === false) return;
      if (k === 'text') el.textContent = v; else if (k === 'class') el.className = v;
      else if (k.slice(0, 2) === 'on') el.addEventListener(k.slice(2), v); else el.setAttribute(k, v === true ? '' : v);
    });
    (kids || []).forEach(function (c) { if (c != null) el.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
    return el;
  }
  var tt; function toast(m) { var t = $('#toast'); t.textContent = m; t.hidden = false; clearTimeout(tt); tt = setTimeout(function () { t.hidden = true; }, 3000); }
  function oldCopy(text) { var ta = h('textarea'); ta.value = text; document.body.appendChild(ta); ta.select(); try { document.execCommand('copy'); } catch (e) {} ta.remove(); }
  function copy(text) {
    if (navigator.clipboard && window.isSecureContext) return navigator.clipboard.writeText(text).catch(function () { oldCopy(text); });
    oldCopy(text); return Promise.resolve();
  }
  function openUrl(u) { var w = window.open(u, '_blank', 'noopener'); if (!w) location.href = u; }
  function sendWa(phone, text) { openUrl(C.waLink(phone, text)); if (!phone) toast('Number nahi hai: WhatsApp mein contact chunein.'); }
  function errs(map, e) { Object.keys(map).forEach(function (k) { $(map[k]).textContent = e[k] || ''; }); }
  function download(name, text, type) {
    var a = h('a', { href: URL.createObjectURL(new Blob([text], { type: type })), download: name });
    document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }
  function plate(v) { return v.reg ? h('span', { class: 'plate' + (v.type === 'bike' ? ' bike' : ''), text: v.reg }) : null; }
  function icon(v) { return v.type === 'bike' ? '🏍️' : '🚗'; }
  function fire(el) { el.dispatchEvent(new Event('input', { bubbles: true })); }

  /* ---------- state ---------- */
  var state, today, view = { tab: 'aaj', filter: 'all', hmonth: null, vid: null };
  function load() { try { state = C.cleanState(JSON.parse(localStorage.getItem(KEY) || 'null')); } catch (e) { state = C.cleanState(null); } }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { toast('Save nahi hua: phone ki storage full ho sakti hai.'); } }
  function isDemo() { return localStorage.getItem(DEMO_KEY) === '1'; }
  function hasSetup() { return !!state.shop.name; }
  function veh(id) { return state.vehicles.filter(function (v) { return v.id === id; })[0]; }
  function refreshToday() { var t = C.dateKey(new Date()); if (t !== today) { today = t; view.hmonth = C.ymOf(t); } }
  function cardUrl(v) { return C.cardLink(state.shop, v, location.origin + location.pathname); }

  /* ---------- routing ---------- */
  function show(id) {
    ['welcome', 'app', 'card', 'badLink'].forEach(function (x) { $('#' + x).hidden = x !== id; });
    var owner = id === 'app';
    $('#top').hidden = !owner; $('#tabs').hidden = !owner;
    $('#demoBar').hidden = !owner || !isDemo();
  }
  function route() {
    $$('dialog[open]').forEach(function (d) { d.close(); });
    var code = C.parseHash(location.hash);
    if (code) return renderCard(code);
    if (location.hash) history.replaceState(null, '', location.pathname + location.search);
    if (!hasSetup()) { show('welcome'); document.title = 'OilYaad — Oil change reminder for lube shops'; return; }
    show('app'); document.title = 'OilYaad — ' + state.shop.name;
    render();
  }

  /* ================= OWNER ================= */
  function render() {
    refreshToday();
    $('#shopName').textContent = state.shop.name + ' · oil change reminder';
    $$('.tab').forEach(function (b) { b.setAttribute('aria-selected', String(b.dataset.tab === view.tab)); });
    ['aaj', 'gaari', 'hisaab'].forEach(function (t) { $('#tab-' + t).hidden = t !== view.tab; });
    if (view.tab === 'aaj') renderAaj(); else if (view.tab === 'gaari') renderGaari(); else renderHisaab();
    if ($('#dlgVeh').open) renderVeh();
  }

  /* one vehicle row; acts = right-side buttons */
  function vRow(v, st, acts, metaExtra) {
    var n = st.due, meta = [];
    if (n) {
      meta.push(h('span', { class: 'tag ' + (st.reminded && st.code !== 'ok' ? 'sent' : ST[st.code][1]), text: st.reminded && st.code !== 'ok' ? 'Reminder gaya' : ST[st.code][0] }));
      meta.push(h('span', { text: C.kmText(n.nextKm) + ' · ' + C.whenText(n.date, today) }));
    } else meta.push(h('span', { class: 'tag none', text: 'Abhi koi oil change nahi' }));
    if (metaExtra) meta.push(h('span', { text: metaExtra }));
    return h('div', { class: 'vrow' + (acts && acts.length > 1 ? ' stack' : ''), role: 'button', tabindex: '0', onclick: function (e) { if (e.target.closest('.btn')) return; openVeh(v.id); }, onkeydown: function (e) { if (e.key === 'Enter' && !e.target.closest('.btn')) openVeh(v.id); } }, [
      h('span', { class: 'ic ' + (n ? st.code : ''), 'aria-hidden': 'true', text: icon(v) }),
      h('div', { class: 'who' }, [h('div', { class: 'nm' }, [plate(v), v.model || v.owner]), h('div', { class: 'meta' }, [v.model ? h('span', { text: v.owner }) : null].concat(meta))]),
      acts ? h('div', { class: 'acts' }, acts) : null
    ]);
  }
  function remindBtn(v) {
    return h('button', { type: 'button', class: 'btn wa sm', 'aria-label': v.owner + ' ko oil change ka reminder bhejein', text: 'Reminder', onclick: function () { sendReminder(v); } });
  }
  function sendReminder(v) {
    sendWa(v.phone, C.reminderText(state.shop, v, today));
    if (v.reminds.indexOf(today) < 0) v.reminds.push(today);
    v.snooze = ''; save(); render();
    toast('Reminder record ho gaya. Customer aaye to "+ Oil change" dabayein.');
  }

  /* ---------- Aaj ---------- */
  function renderAaj() {
    var r = C.remindList(state, today), hero = $('#todayHero'); hero.textContent = '';
    hero.appendChild(h('div', { class: 'lbl', text: 'Aaj ke reminder · ' + C.longDate(today) }));
    hero.appendChild(h('div', { class: 'big', text: String(r.todo.length) }));
    var ms = C.monthSummary(state, C.ymOf(today));
    hero.appendChild(h('div', { class: 'sub', text: r.todo.length ? 'gaariyon ka oil change due hai ya 3 din mein hoga. Reminder bhejein, customer wapas aaye.' :
      state.vehicles.length ? 'Aaj koi naya reminder nahi ✔' : 'Pehla oil change likhein: "+ Oil change" dabayein.' }));
    if (ms.back) hero.appendChild(h('div', { class: 'sub mt1', text: 'Is mahine reminder ke baad ' + ms.back + ' customer wapas aaye 🎉' }));
    renderQuick();
    box('#todoBox', 'Reminder bhejein', r.todo.length ? r.todo.length + ' gaariyan' : '', r.todo.map(function (x) {
      return vRow(x.v, x.st, [h('button', { type: 'button', class: 'btn ghost sm', 'aria-label': x.v.owner + ' ko 3 din baad', text: 'Baad mein', onclick: function () { x.v.snooze = C.addDays(today, 3); save(); render(); toast('3 din baad dobara list mein aayegi.'); } }), remindBtn(x.v)],
        'andaza ab ' + C.kmText(C.estKm(x.v, today)));
    }), state.vehicles.length ? 'Abhi kisi ko reminder nahi bhejna ✔' : null);
    box('#sentBox', 'Reminder bhej diya: intezar', r.sent.length ? String(r.sent.length) : '', r.sent.map(function (x) {
      return vRow(x.v, x.st, [h('button', { type: 'button', class: 'btn sm', text: 'Aa gaya', 'aria-label': x.v.owner + ' aa gaya: oil change likhein', onclick: function () { openSvc(x.v.id); } })], 'bheja ' + C.whenText(x.st.lastRemind, today));
    }));
    var up = C.upcoming(state, today, 10);
    box('#soonBox', 'Agle 10 din', up.length ? String(up.length) : '', up.map(function (x) { return vRow(x.v, x.st, null); }));
  }
  function box(sel, title, right, rows, emptyText) {
    var b = $(sel); b.textContent = '';
    if (!rows.length && !emptyText) return;
    b.appendChild(h('div', { class: 'sec-h' }, [h('span', { text: title }), h('span', { text: right })]));
    if (!rows.length) { b.appendChild(h('div', { class: 'card empty' }, [h('b', { text: emptyText })])); return; }
    b.appendChild(h('div', { class: 'list' }, rows));
  }
  function renderQuick() {
    var q = $('#quickSearch').value.trim(), out = $('#quickResults'); out.textContent = '';
    if (!q) return;
    var res = C.search(state, q).slice(0, 6);
    var rows = res.map(function (v) { return vRow(v, C.status(state.shop, v, today), [h('button', { type: 'button', class: 'btn sm', text: '+ Oil', 'aria-label': v.owner + ' ka oil change likhein', onclick: function () { openSvc(v.id); } })]); });
    rows.push(h('div', { class: 'vrow', role: 'button', tabindex: '0', onclick: function () { openSvc(null, q); }, onkeydown: function (e) { if (e.key === 'Enter') openSvc(null, q); } }, [
      h('span', { class: 'ic', 'aria-hidden': 'true', text: '➕' }), h('div', { class: 'who' }, [h('div', { class: 'nm', text: 'Nayi gaari: "' + q + '"' }), h('div', { class: 'meta', text: 'List mein nahi? Naya oil change likhein' })])]));
    out.appendChild(h('div', { class: 'list' }, rows));
  }

  /* ---------- Gaariyan ---------- */
  var FILTERS = [['all', 'Sab'], ['due', 'Due'], ['soon', 'Jald'], ['bike', 'Bikes'], ['udhaar', 'Udhaar']];
  function filtered(f, list) {
    return list.filter(function (v) {
      if (f === 'all') return true;
      if (f === 'bike') return v.type === 'bike';
      if (f === 'udhaar') return C.vehicleDue(v) > 0;
      var c = C.status(state.shop, v, today).code;
      return f === 'due' ? c === 'due' : c === 'soon';
    });
  }
  function renderGaari() {
    var base = C.search(state, $('#vehSearch').value), fb = $('#filters'); fb.textContent = '';
    FILTERS.forEach(function (f) {
      fb.appendChild(h('button', { type: 'button', 'aria-pressed': String(view.filter === f[0]), onclick: function () { view.filter = f[0]; renderGaari(); } }, [f[1], h('span', { class: 'n', text: String(filtered(f[0], base).length) })]));
    });
    var rows = filtered(view.filter, base).map(function (v) { return { v: v, st: C.status(state.shop, v, today) }; });
    rows.sort(function (a, b) {
      var A = a.st.due ? a.st.due.date : '9', B = b.st.due ? b.st.due.date : '9';
      return A < B ? -1 : A > B ? 1 : 0;
    });
    var list = $('#vehList'); list.textContent = '';
    if (!rows.length) {
      list.appendChild(h('div', { class: 'card empty' }, [h('b', { text: state.vehicles.length ? 'Yahan koi gaari nahi' : 'Abhi koi gaari nahi' }),
        h('p', { class: 'small', text: state.vehicles.length ? 'Doosra filter ya naam dhoondein.' : '"Aaj" tab mein "+ Oil change" se shuru karein.' })]));
      return;
    }
    list.appendChild(h('div', { class: 'list' }, rows.map(function (x) {
      var d = C.vehicleDue(x.v);
      return vRow(x.v, x.st, null, d ? 'udhaar ' + C.money(d) : null);
    })));
  }

  /* ---------- Hisaab ---------- */
  function renderHisaab() {
    var ym = view.hmonth, s = C.monthSummary(state, ym);
    $('#hTitle').textContent = C.monthLabel(ym);
    var st = $('#hStats'); st.textContent = '';
    [['Oil change', String(s.services), ''], ['Kamai', C.money(s.revenue), ''], ['Udhaar', C.money(s.udhaar), 'red']].forEach(function (x) {
      st.appendChild(h('div', { class: 'stat ' + x[2] }, [h('div', { class: 'l', text: x[0] }), h('div', { class: 'v', text: x[1] })]));
    });
    var b = $('#hBack'); b.textContent = '';
    b.appendChild(h('b', { text: String(s.back) }));
    b.appendChild(h('span', { text: 'customer reminder ke baad wapas aaye (' + s.reminders + ' reminder bheje)' }));
    $('#hNote').textContent = 'Naye customer: ' + s.newVehicles + ' · oil: ' + s.litres + ' litre · wasool: ' + C.money(s.collected) + '. "Wapas aaye" = pichle oil change ke baad reminder gaya aur phir gaari aayi.';
    var ul = C.udhaarList(state), list = $('#dueList'); list.textContent = '';
    $('#hDueTot').textContent = C.money(ul.reduce(function (t, v) { return t + C.vehicleDue(v); }, 0));
    if (!ul.length) { list.appendChild(h('div', { class: 'card empty' }, [h('b', { text: 'Kisi ka udhaar nahi ✔' })])); return; }
    list.appendChild(h('div', { class: 'list' }, ul.map(function (v) {
      return vRow(v, C.status(state.shop, v, today), [
        h('button', { type: 'button', class: 'btn ghost sm', text: 'Wasool', 'aria-label': v.owner + ' se udhaar wasool', onclick: function () { openPay(v.id); } }),
        h('button', { type: 'button', class: 'btn wa sm', text: 'Yaad', 'aria-label': v.owner + ' ko udhaar WhatsApp par yaad dilayein', onclick: function () { sendWa(v.phone, C.udhaarText(state.shop, v)); } })
      ], 'udhaar ' + C.money(C.vehicleDue(v)));
    })));
  }

  /* ---------- vehicle detail ---------- */
  function openVeh(id) { view.vid = id; renderVeh(); if (!$('#dlgVeh').open) $('#dlgVeh').showModal(); }
  function renderVeh() {
    var v = veh(view.vid); if (!v) { $('#dlgVeh').close(); return; }
    var head = $('#vehT'); head.textContent = '';
    head.appendChild(h('span', { 'aria-hidden': 'true', text: icon(v) })); if (v.reg) head.appendChild(plate(v));
    head.appendChild(h('span', { text: v.model || v.owner }));
    $('#vMeta').textContent = [v.owner, v.phone ? C.prettyPhone(v.phone) : 'WhatsApp number nahi', v.note].filter(Boolean).join(' · ');
    var st = C.status(state.shop, v, today), dueBox = $('#vDue'); dueBox.textContent = '';
    if (st.due) {
      var n = st.due;
      dueBox.appendChild(h('div', { class: 'duecard ' + st.code }, [
        h('div', { class: 'l', text: 'Agla oil change · ' + ST[st.code][0] + (st.reminded ? ' · reminder gaya' : '') }),
        h('div', { class: 'big', text: C.kmText(n.nextKm) }),
        h('div', { class: 's', text: 'Andaza: ' + C.shortDate(n.date) + ' (' + C.whenText(n.date, today) + ') · ' + (n.reason === 'km' ? 'km pehle poore honge' : C.intervalFor(state.shop, v.type).days + ' din wali hadd') }),
        h('div', { class: 's', text: 'Aaj andaza ' + C.kmText(C.estKm(v, today)) + ' · roz ~' + n.kpd + ' km' + (v.services.length < 2 ? ' (andaza, doosre visit ke baad pakka)' : '') })
      ]));
    }
    var acts = $('#vActs'); acts.textContent = '';
    if (st.due) acts.appendChild(h('button', { type: 'button', class: 'btn wa sm', text: 'Reminder bhejein', onclick: function () { sendReminder(v); } }));
    var d = C.vehicleDue(v);
    if (d) {
      acts.appendChild(h('button', { type: 'button', class: 'btn ghost sm', text: 'Udhaar ' + C.money(d) + ' wasool', onclick: function () { openPay(v.id); } }));
      acts.appendChild(h('button', { type: 'button', class: 'btn ghost sm', text: 'Udhaar yaad', onclick: function () { sendWa(v.phone, C.udhaarText(state.shop, v)); } }));
    }
    $('#vCount').textContent = v.services.length + ' dafa' + (v.reminds.length ? ' · ' + v.reminds.length + ' reminder' : '');
    var hist = $('#vHist'); hist.textContent = '';
    if (!v.services.length) hist.appendChild(h('p', { class: 'small', text: 'Abhi koi oil change record nahi.' }));
    v.services.slice().reverse().forEach(function (s) {
      var dt = C.parseDate(s.date);
      hist.appendChild(h('div', { class: 'hist' }, [
        h('div', { class: 'd' }, [h('b', { text: String(dt.getDate()) }), h('span', { text: C.MONTHS[dt.getMonth()].slice(0, 3) + ' ' + String(dt.getFullYear()).slice(2) })]),
        h('div', { class: 'b' }, [h('div', { class: 'k', text: C.kmText(s.km) + (C.cameBack(v, s) ? ' · reminder se aaye ✔' : '') }),
          h('div', { class: 'x', text: [s.oil, s.litres ? s.litres + ' L' : '', s.items.join(', '), s.note].filter(Boolean).join(' · ') || '—' })]),
        h('div', { class: 'r' }, [h('div', { class: 'num', text: s.amount ? C.money(s.amount) : '' }), s.amount > s.paid ? h('div', { class: 'due', text: 'baqi ' + C.money(s.amount - s.paid) }) : null,
          h('button', { type: 'button', class: 'linkish', text: 'Badlein', onclick: function () { openSvc(v.id, null, s.id); } })])
      ]));
    });
    var more = $('#vMore'); more.textContent = '';
    if (v.services.length) more.appendChild(h('button', { type: 'button', class: 'btn ghost sm', text: 'Copy card link', onclick: function () { copy(cardUrl(v)).then(function () { toast('Service card ka link copy ho gaya.'); }); } }));
    more.appendChild(h('button', { type: 'button', class: 'btn danger sm', text: 'Gaari mita dein', onclick: function () {
      if (!confirm(v.owner + ' ki gaari aur us ki sari history hamesha ke liye mita dein? Yeh wapas nahi aayegi.')) return;
      state.vehicles = state.vehicles.filter(function (x) { return x.id !== v.id; }); save(); $('#dlgVeh').close(); render(); toast('Gaari mita di.');
    } }));
    $('#vCard').disabled = !v.services.length;
  }

  /* ---------- add / edit vehicle ---------- */
  var vehEditId = null, vehErr = { owner: '#eVOwner', reg: '#eVReg', phone: '#eVPhone' };
  function defaultType() { return state.shop.kind === 'bike' ? 'bike' : 'car'; }
  function openVehEdit(id) {
    vehEditId = id; var v = id ? veh(id) : null;
    $('#vehEditT').textContent = v ? 'Gaari badlein' : 'Nayi gaari';
    $$('input[name=vtype]').forEach(function (r) { r.checked = r.value === (v ? v.type : defaultType()); });
    $('#vReg').value = v ? v.reg : ''; $('#vModel').value = v ? v.model : ''; $('#vOwner').value = v ? v.owner : '';
    $('#vPhone').value = v && v.phone ? C.prettyPhone(v.phone) : ''; $('#vNote').value = v ? v.note : '';
    errs(vehErr, {}); $('#dlgVehEdit').showModal();
  }
  function saveVehEdit(ev) {
    ev.preventDefault();
    var old = vehEditId ? veh(vehEditId) : null;
    var raw = { id: old ? old.id : '', owner: $('#vOwner').value, reg: $('#vReg').value, model: $('#vModel').value, phone: $('#vPhone').value, note: $('#vNote').value, type: $('input[name=vtype]:checked').value };
    var r = C.validateVehicle(state, raw); errs(vehErr, r.errors);
    if (!r.ok) { $({ owner: '#vOwner', reg: '#vReg', phone: '#vPhone' }[Object.keys(r.errors)[0]]).focus(); return; }
    var v = C.cleanVehicle(Object.assign({}, old || {}, raw, { services: old ? old.services : [], reminds: old ? old.reminds : [], snooze: old ? old.snooze : '' }));
    if (old) state.vehicles[state.vehicles.indexOf(old)] = v; else state.vehicles.push(v);
    save(); $('#dlgVehEdit').close(); render(); toast(old ? 'Gaari save ho gayi.' : 'Gaari add ho gayi.'); openVeh(v.id);
  }

  /* ---------- add / edit oil change ---------- */
  var svc = { vid: null, sid: null }, items = [];
  var svcErr = { date: '#eODate', km: '#eOKm', litres: '#eOLitres', amount: '#eOAmount', paid: '#eOPaid', nextKm: '#eONextKm' };
  var newErr = { owner: '#eNOwner', reg: '#eNReg', phone: '#eNPhone' };
  function recentOils() {
    var count = {};
    state.vehicles.forEach(function (v) { v.services.forEach(function (s) { if (s.oil) count[s.oil] = (count[s.oil] || 0) + 1; }); });
    return Object.keys(count).sort(function (a, b) { return count[b] - count[a]; }).slice(0, 6);
  }
  function openSvc(vid, guess, sid) {
    $$('dialog[open]').forEach(function (d) { if (d.id !== 'dlgSvc') d.close(); });
    svc = { vid: vid, sid: sid || null };
    var v = vid ? veh(vid) : null, s = v && sid ? v.services.filter(function (x) { return x.id === sid; })[0] : null;
    $('#svcT').textContent = s ? 'Oil change badlein' : 'Naya oil change';
    var pk = $('#svcPicked'); pk.textContent = ''; pk.hidden = !v; $('#svcNew').hidden = !!v;
    if (v) {
      pk.appendChild(h('div', {}, [h('div', { class: 'nm' }, [h('span', { 'aria-hidden': 'true', text: icon(v) + ' ' }), plate(v), ' ' + (v.model || '')]), h('div', { class: 'small', text: v.owner })]));
    } else {
      $$('input[name=ntype]').forEach(function (r) { r.checked = r.value === defaultType(); });
      var g = String(guess || ''), looksPlate = /\d/.test(g) && !/^0?3\d{2}/.test(g.replace(/\D/g, '').slice(0, 3)) && g.length <= 16;
      $('#nReg').value = looksPlate ? C.cleanReg(g) : ''; $('#nOwner').value = !looksPlate && !/\d/.test(g) ? g : ''; $('#nModel').value = '';
      $('#nPhone').value = /^[\d\s+-]{10,}$/.test(g) ? g : '';
      errs(newErr, {});
    }
    var last = v && !s ? C.lastService(v) : null;
    $('#oDate').value = s ? s.date : today;
    $('#oKm').value = s ? s.km : '';
    $('#oOil').value = s ? s.oil : (last ? last.oil : '');
    $('#oLitres').value = s && s.litres ? s.litres : (last && last.litres ? last.litres : '');
    $('#oNextKm').value = s && s.nextKm ? s.nextKm : '';
    items = s ? s.items.slice() : [];
    $('#oAmount').value = s && s.amount ? s.amount : (last && last.amount ? last.amount : '');
    $('#oPaid').value = s && s.paid !== s.amount ? s.paid : '';
    $('#oNote').value = s ? s.note : '';
    $('#sendWrap').hidden = !!s; $('#oSend').checked = true;
    var oc = $('#oilChips'); oc.textContent = '';
    recentOils().forEach(function (o) { oc.appendChild(h('button', { type: 'button', 'aria-pressed': 'false', text: o, onclick: function () { $('#oOil').value = o; } })); });
    drawItems(); errs(svcErr, {}); kmHint();
    $('#dlgSvc').showModal();
    setTimeout(function () { (v ? $('#oKm') : ($('#nReg').value ? $('#nOwner') : $('#nReg'))).focus(); }, 60);
  }
  function drawItems() {
    var box = $('#oItems'); box.textContent = '';
    C.ITEMS.forEach(function (it) {
      box.appendChild(h('button', { type: 'button', 'aria-pressed': String(items.indexOf(it) >= 0), text: it, onclick: function () {
        var i = items.indexOf(it); if (i >= 0) items.splice(i, 1); else items.push(it); this.setAttribute('aria-pressed', String(i < 0));
      } }));
    });
  }
  function svcType() { var v = svc.vid ? veh(svc.vid) : null; return v ? v.type : $('input[name=ntype]:checked').value; }
  function kmHint() {
    var v = svc.vid ? veh(svc.vid) : null, hint = $('#kmHint'); hint.textContent = '';
    var km = C.num($('#oKm').value), iv = C.intervalFor(state.shop, svcType());
    $('#oNextKm').placeholder = km > 0 ? String(km + iv.km) : '+' + iv.km;
    if (!v) return;
    var prev = v.services.filter(function (x) { return x.id !== svc.sid && x.date <= ($('#oDate').value || today); }).pop();
    if (!prev) return;
    hint.appendChild(document.createTextNode('Pichli dafa '));
    hint.appendChild(h('b', { text: C.kmText(prev.km) }));
    if (!svc.sid) hint.appendChild(document.createTextNode(' · aaj andaza ' + C.kmText(C.estKm(v, $('#oDate').value || today))));
    if (km > prev.km) hint.appendChild(document.createTextNode(' · chali ' + C.kmText(km - prev.km)));
  }
  function svcRaw() {
    return { date: $('#oDate').value, km: $('#oKm').value, oil: $('#oOil').value, litres: $('#oLitres').value, items: items.slice(),
      amount: $('#oAmount').value, paid: $('#oPaid').value, nextKm: $('#oNextKm').value, note: $('#oNote').value };
  }
  function saveSvc(ev) {
    ev.preventDefault();
    var v = svc.vid ? veh(svc.vid) : null, raw = svcRaw(), e1 = {}, nraw = null;
    if (!v) {
      nraw = { owner: $('#nOwner').value, reg: $('#nReg').value, model: $('#nModel').value, phone: $('#nPhone').value, type: $('input[name=ntype]:checked').value };
      e1 = C.validateVehicle(state, nraw).errors;
    }
    errs(newErr, e1);
    var r = C.validateService(v || { services: [] }, raw, svc.sid); errs(svcErr, r.errors);
    var firstErr = Object.keys(e1)[0] ? { owner: '#nOwner', reg: '#nReg', phone: '#nPhone' }[Object.keys(e1)[0]] : Object.keys(r.errors)[0] ? { date: '#oDate', km: '#oKm', litres: '#oLitres', amount: '#oAmount', paid: '#oPaid', nextKm: '#oNextKm' }[Object.keys(r.errors)[0]] : null;
    if (firstErr) { $(firstErr).focus(); return; }
    if (!v) { v = C.cleanVehicle(nraw); state.vehicles.push(v); }
    var s = C.cleanService(Object.assign({}, raw, { id: svc.sid || '' }));
    if (svc.sid) v.services = v.services.map(function (x) { return x.id === svc.sid ? s : x; });
    else v.services.push(s);
    v.services = C.sortServices(v.services);
    v.snooze = '';
    save(); $('#dlgSvc').close(); $('#quickSearch').value = '';
    var send = !svc.sid && $('#oSend').checked;
    render();
    var n = C.nextDue(state.shop, v);
    toast(svc.sid ? 'Oil change save ho gaya.' : 'Save! Agla oil change ' + C.kmText(n.nextKm) + ' par.');
    if (send) sendWa(v.phone, C.serviceText(state.shop, v, cardUrl(v)));
    openVeh(v.id);
  }

  /* ---------- udhaar payment ---------- */
  var payId = null;
  function openPay(id) {
    payId = id; var v = veh(id), d = C.vehicleDue(v);
    $('#payInfo').textContent = v.owner + ' · ' + C.vehName(v) + ': udhaar ' + C.money(d);
    $('#pAmt').value = d; errs({ amt: '#ePAmt' }, {});
    $('#dlgPay').showModal(); setTimeout(function () { $('#pAmt').select(); }, 50);
  }
  function savePay(ev) {
    ev.preventDefault();
    var a = C.num($('#pAmt').value), v = veh(payId);
    if (isNaN(a) || a <= 0) { errs({ amt: '#ePAmt' }, { amt: 'Raqam Rs mein likhein.' }); return; }
    var used = C.settle(v, a); save(); $('#dlgPay').close(); render();
    toast(C.money(used) + ' wasool.' + (used < a ? ' (' + C.money(a - used) + ' zyada tha, record nahi hua)' : '') + (C.vehicleDue(v) ? ' Baqi ' + C.money(C.vehicleDue(v)) : ' Hisaab saaf ✔'));
  }

  /* ---------- settings ---------- */
  var firstSetup = false, setErr = { name: '#eSName', phone: '#eSPhone', carKm: '#eSCarKm', carDays: '#eSCarDays', bikeKm: '#eSBikeKm', bikeDays: '#eSBikeDays' };
  function openSettings(kind) {
    firstSetup = !hasSetup();
    var s = state.shop;
    $$('input[name=kind]').forEach(function (r) { r.checked = r.value === (firstSetup ? kind || 'both' : s.kind); });
    $('#sName').value = s.name; $('#sPhone').value = s.phone ? C.prettyPhone(s.phone) : '';
    $('#sCarKm').value = s.carKm; $('#sCarDays').value = s.carDays; $('#sBikeKm').value = s.bikeKm; $('#sBikeDays').value = s.bikeDays;
    $('#setT').textContent = firstSetup ? 'Apni dukaan banayein' : 'Dukaan ki settings';
    $('#setMore').hidden = firstSetup;
    var lb = localStorage.getItem(BACKUP_KEY);
    $('#backupInfo').textContent = 'Data sirf is phone ke browser mein hai. Hafte mein ek baar backup download kar lein. ' + (lb ? 'Aakhri backup: ' + C.shortDate(lb) + '.' : 'Abhi tak koi backup nahi liya.');
    errs(setErr, {}); kindUi();
    $('#dlgSet').showModal();
  }
  function kindUi() { var k = $('input[name=kind]:checked').value; $('#carIv').hidden = k === 'bike'; $('#bikeIv').hidden = k === 'car'; }
  function saveSettings(ev) {
    ev.preventDefault();
    var raw = { name: $('#sName').value, phone: $('#sPhone').value, kind: $('input[name=kind]:checked').value,
      carKm: $('#sCarKm').value, carDays: $('#sCarDays').value, bikeKm: $('#sBikeKm').value, bikeDays: $('#sBikeDays').value };
    var r = C.validateShop(raw); errs(setErr, r.errors);
    if (!r.ok) { $({ name: '#sName', phone: '#sPhone', carKm: '#sCarKm', carDays: '#sCarDays', bikeKm: '#sBikeKm', bikeDays: '#sBikeDays' }[Object.keys(r.errors)[0]]).focus(); return; }
    state.shop = C.cleanShop(raw); save(); $('#dlgSet').close();
    route(); toast(firstSetup ? 'Dukaan ban gayi! Ab pehla oil change likhein.' : 'Settings save ho gayin.');
  }

  /* ---------- demo ---------- */
  function demoState() {
    var s = C.cleanState({ shop: { name: 'Ali Lube & Service', kind: 'both', phone: '' } });
    function d(n) { return C.addDays(today, n); }
    // owner, reg, model, type, km/day, due in (days), last km, oil, litres, price, items, reminded days ago, udhaar on last
    var list = [
      ['Bilal Ahmed', 'LEA-16-4521', 'Corolla 2016', 'car', 60, -2, 84200, 'Shell Helix HX7 10W-40', 4, 7800, ['Oil filter'], null, 0],
      ['Usman Tariq', 'LEC-19-882', 'Honda City 2019', 'car', 45, 0, 51600, 'Total Quartz 5W-30', 3.5, 8200, ['Oil filter', 'Air filter'], null, 0],
      ['Sana Malik', 'LED-21-3107', 'Suzuki Alto 2021', 'car', 30, 2, 28950, 'Zic X7 5W-30', 3, 5200, ['Oil filter'], null, 0],
      ['Kamran Shah', 'RIK-125', 'Honda CG 125', 'bike', 40, 1, 19800, 'Havoline Super 20W-50', 1, 1350, [], null, 0],
      ['Imran Butt', 'LXR-7741', 'Suzuki Cultus 2018', 'car', 50, -5, 96400, 'PSO Deo 20W-50', 3.5, 5600, ['Oil filter'], 4, 0],
      ['Faisal Iqbal', 'LEB-3345', 'Honda CD 70', 'bike', 35, -1, 41200, 'Shell Advance 20W-50', 0.7, 950, [], 1, 0],
      ['Hamza Raza', 'LEF-22-118', 'Toyota Yaris 2022', 'car', 40, 18, 36700, 'Toyota Genuine 0W-20', 3.7, 9400, ['Oil filter', 'AC filter'], null, 0],
      ['Ayesha Noor', 'LEE-20-6710', 'Suzuki Wagon R 2020', 'car', 35, 9, 47300, 'Zic X7 5W-30', 3, 5400, ['Oil filter'], null, 2400],
      ['Zain Ali', 'LEC-17-2290', 'Honda Civic 2017', 'car', 70, 6, 128500, 'Mobil 1 5W-30', 4, 12500, ['Oil filter', 'Air filter'], null, 0],
      ['Rashid Mehmood', 'LZP-904', 'Yamaha YBR 125', 'bike', 30, 25, 22100, 'Havoline Super 20W-50', 1, 1400, [], null, 600],
      ['Nadeem Akhtar', 'LEA-15-7766', 'Suzuki Mehran 2015', 'car', 25, 40, 112000, 'PSO Deo 20W-50', 3, 4300, [], null, 0]
    ];
    list.forEach(function (x, i) {
      var iv = C.intervalFor(s.shop, x[3]), kpd = x[4];
      var cyc = Math.min(Math.ceil(iv.km / kpd), iv.days);
      var last = x[5] - cyc, gap = Math.round(iv.km / kpd) + 6, prevKm = x[6] - kpd * gap;
      var svcs = [
        { date: d(last - gap * 2), km: prevKm - kpd * gap, oil: x[7], litres: x[8], amount: Math.round(x[9] * 0.92 / 50) * 50, items: x[10] },
        { date: d(last - gap), km: prevKm, oil: x[7], litres: x[8], amount: Math.round(x[9] * 0.96 / 50) * 50, items: [] },
        { date: d(last), km: x[6], oil: x[7], litres: x[8], amount: x[9], paid: x[9] - x[12], items: x[10] }
      ];
      var v = C.cleanVehicle({ id: 'd' + i, owner: x[0], reg: x[1], model: x[2], type: x[3], services: svcs, reminds: x[11] != null ? [d(-x[11])] : [] });
      s.vehicles.push(v);
    });
    // two customers who came back this month after a reminder
    [['Tahir Hussain', 'LEB-18-5523', 'Honda City 2018', 'car', 55, 87300, 'Total Quartz 5W-30', 3.5, 8000, -3, -7],
     ['Naveed Anjum', 'LEH-441', 'Suzuki GS 150', 'bike', 30, 15600, 'Shell Advance 20W-50', 1.1, 1500, -1, -4]].forEach(function (x, i) {
      var iv = C.intervalFor(s.shop, x[3]), gap = Math.min(Math.round(iv.km / x[4]) + 2, iv.days);
      s.vehicles.push(C.cleanVehicle({ id: 'r' + i, owner: x[0], reg: x[1], model: x[2], type: x[3], reminds: [d(x[10])], services: [
        { date: d(x[9] - gap), km: x[5] - x[4] * gap, oil: x[6], litres: x[7], amount: x[8] },
        { date: d(x[9]), km: x[5], oil: x[6], litres: x[7], amount: x[8], items: x[3] === 'car' ? ['Oil filter'] : [] }] }));
    });
    return s;
  }

  /* ================= CUSTOMER SERVICE CARD ================= */
  function renderCard(code) {
    var c = C.decodeCard(code);
    if (!c) { show('badLink'); return; }
    show('card'); refreshToday();
    document.title = (c.reg || c.model) + ' · service card · ' + c.shop;
    $('#cShop').textContent = c.shop; $('#cShop2').textContent = c.shop;
    $('#cIc').textContent = c.type === 'bike' ? '🏍️' : '🚗';
    var pl = $('#cPlate'); pl.textContent = '';
    if (c.reg) pl.appendChild(h('span', { class: 'plate' + (c.type === 'bike' ? ' bike' : ''), text: c.reg }));
    $('#cModel').textContent = [c.model, c.owner].filter(Boolean).join(' · ');
    var nx = $('#cNext'); nx.textContent = '';
    nx.appendChild(h('div', { class: 'l', text: 'Agla oil change' }));
    if (c.nextKm) nx.appendChild(h('div', { class: 'km', text: C.kmText(c.nextKm) }));
    if (c.nextDate) nx.appendChild(h('div', { class: 'dt', text: 'ya ' + C.longDate(c.nextDate) + ' tak (jo pehle aaye)' + (c.nextDate < today ? ' · waqt guzar gaya' : '') }));
    var hist = $('#cHist'); hist.textContent = '';
    c.services.slice().reverse().forEach(function (s) {
      var dt = C.parseDate(s.date);
      hist.appendChild(h('div', { class: 'hist' }, [
        h('div', { class: 'd' }, [h('b', { text: String(dt.getDate()) }), h('span', { text: C.MONTHS[dt.getMonth()].slice(0, 3) + ' ' + String(dt.getFullYear()).slice(2) })]),
        h('div', { class: 'b' }, [h('div', { class: 'k', text: C.kmText(s.km) }), h('div', { class: 'x', text: [s.oil, s.litres ? s.litres + ' L' : '', s.items.join(', ')].filter(Boolean).join(' · ') || 'Oil change' })])
      ]));
    });
    var acts = $('#cActs'); acts.textContent = '';
    if (c.phone) acts.appendChild(h('button', { type: 'button', class: 'btn wa full', text: c.shop + ' ko WhatsApp karein', onclick: function () {
      openUrl(C.waLink(c.phone, 'Assalam o Alaikum! ' + [c.model, c.reg].filter(Boolean).join(' ') + ' ke oil change ke liye kab aa sakta hoon?'));
    } }));
  }

  /* ================= wiring ================= */
  function init() {
    load(); refreshToday();
    $$('[data-close]').forEach(function (b) { b.addEventListener('click', function () { b.closest('dialog').close(); }); });
    $('#startCar').addEventListener('click', function () { openSettings('car'); });
    $('#startBike').addEventListener('click', function () { openSettings('bike'); });
    $('#startBoth').addEventListener('click', function () { openSettings('both'); });
    $('#tryDemo').addEventListener('click', function () { state = demoState(); save(); localStorage.setItem(DEMO_KEY, '1'); route(); toast('Example dukaan khul gayi. Har cheez tap kar ke dekhein.'); });
    $('#clearDemo').addEventListener('click', function () {
      if (!confirm('Example data mita kar apni dukaan shuru karein?')) return;
      localStorage.removeItem(DEMO_KEY); state = C.cleanState(null); save(); view.tab = 'aaj'; route();
    });
    $('#openSettings').addEventListener('click', function () { openSettings(); });
    $('#setForm').addEventListener('submit', saveSettings);
    $$('input[name=kind]').forEach(function (r) { r.addEventListener('change', kindUi); });
    $$('.tab').forEach(function (b) { b.addEventListener('click', function () { view.tab = b.dataset.tab; render(); window.scrollTo(0, 0); }); });
    $('#quickSearch').addEventListener('input', renderQuick);
    $('#addSvc').addEventListener('click', function () { openSvc(null, $('#quickSearch').value.trim()); });
    $('#vehSearch').addEventListener('input', renderGaari);
    $('#addVeh').addEventListener('click', function () { openVehEdit(null); });
    $('#vehForm').addEventListener('submit', saveVehEdit);
    $('#svcForm').addEventListener('submit', saveSvc);
    ['#oKm', '#oDate'].forEach(function (s) { $(s).addEventListener('input', kmHint); $(s).addEventListener('change', kmHint); });
    $$('input[name=ntype]').forEach(function (r) { r.addEventListener('change', kmHint); });
    $('#vEdit').addEventListener('click', function () { var id = view.vid; $('#dlgVeh').close(); openVehEdit(id); });
    $('#vSvc').addEventListener('click', function () { openSvc(view.vid); });
    $('#vCard').addEventListener('click', function () { var v = veh(view.vid); sendWa(v.phone, C.serviceText(state.shop, v, cardUrl(v))); });
    $('#payForm').addEventListener('submit', savePay);
    $('#hPrev').addEventListener('click', function () { view.hmonth = C.addMonths(view.hmonth, -1); renderHisaab(); });
    $('#hNext').addEventListener('click', function () { view.hmonth = C.addMonths(view.hmonth, 1); renderHisaab(); });
    $('#csvBtn').addEventListener('click', function () { download('oilyaad-' + today + '.csv', '\ufeff' + C.csv(state), 'text/csv'); });
    $('#doBackup').addEventListener('click', function () {
      download('oilyaad-backup-' + today + '.json', C.backupText(state), 'application/json');
      localStorage.setItem(BACKUP_KEY, today); toast('Backup download ho gaya. Is file ko WhatsApp par khud ko bhej kar rakh lein.');
    });
    $('#restoreFile').addEventListener('change', function () {
      var f = this.files[0]; if (!f) return; var input = this;
      f.text().then(function (t) {
        var s = C.parseBackup(t); input.value = '';
        if (!s) { toast('Yeh OilYaad ki backup file nahi hai.'); return; }
        if (!confirm('Backup mein ' + s.vehicles.length + ' gaariyan hain. Abhi wala data is se badal jayega. Theek hai?')) return;
        state = s; save(); localStorage.removeItem(DEMO_KEY); route(); toast('Backup wapas lag gaya.');
      });
    });
    $('#wipe').addEventListener('click', function () {
      if (!confirm('Sari gaariyan aur history is phone se mit jayengi. Pehle backup le liya? Mita dein?')) return;
      localStorage.removeItem(KEY); localStorage.removeItem(DEMO_KEY); load(); view.tab = 'aaj'; route();
    });
    window.addEventListener('hashchange', route);
    document.addEventListener('visibilitychange', function () { if (!document.hidden && !$('#app').hidden) render(); });
    route();
  }
  init();
})();
