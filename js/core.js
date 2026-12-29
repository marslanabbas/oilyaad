/* OilYaad core: pure logic, no DOM. Used by the page and by node tests.
   A vehicle has services (oil changes). The next oil change is due at a km or after some days,
   whichever comes first. The km date is estimated from the vehicle's own km per day. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.OilYaadCore = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var LIVE_URL = 'https://marslanabbas.github.io/oilyaad/';
  var DAYS = ['Itwaar', 'Peer', 'Mangal', 'Budh', 'Jumeraat', 'Juma', 'Hafta'];
  var MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  var ITEMS = ['Oil filter', 'Air filter', 'AC filter', 'Fuel filter', 'Gear oil', 'Brake oil', 'Coolant', 'Spark plugs'];
  var DEFAULT_KPD = { car: 35, bike: 25 };       // km per day when there is no history yet
  var SOON_DAYS = 3;

  /* ---------- small helpers ---------- */
  function str(v, max) {
    return String(v == null ? '' : v).replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
  }
  function num(v) {
    if (typeof v === 'string') v = v.replace(/,/g, '').trim();
    if (v === '' || v == null) return 0;
    var n = Number(v);
    return isFinite(n) && n >= 0 ? Math.round(n) : NaN;
  }
  function dec1(v) {                    // litres: one decimal
    if (typeof v === 'string') v = v.replace(/,/g, '.').trim();
    if (v === '' || v == null) return 0;
    var n = Number(v);
    return isFinite(n) && n >= 0 && n < 100 ? Math.round(n * 10) / 10 : NaN;
  }
  function money(n) { var r = Math.round(n || 0); return (r < 0 ? '-Rs ' : 'Rs ') + Math.abs(r).toLocaleString('en-US'); }
  function kmText(n) { return Math.round(n || 0).toLocaleString('en-US') + ' km'; }
  function normalizePhone(s) {
    var d = String(s == null ? '' : s).replace(/\D/g, '');
    if (d.indexOf('0092') === 0) d = d.slice(2);
    if (d.length === 11 && d.indexOf('03') === 0) d = '92' + d.slice(1);
    else if (d.length === 10 && d.charAt(0) === '3') d = '92' + d;
    return /^923\d{9}$/.test(d) ? d : null;
  }
  function prettyPhone(p92) { return p92 ? '0' + p92.slice(2, 5) + ' ' + p92.slice(5) : ''; }
  function waLink(phone92, text) { return 'https://wa.me/' + (phone92 || '') + '?text=' + encodeURIComponent(text); }
  function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
  function cleanReg(s) { return str(s, 16).toUpperCase(); }
  function regKey(s) { return String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, ''); }

  /* ---------- dates ---------- */
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function dateKey(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function parseDate(k) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(k || ''));
    if (!m) return null;
    var d = new Date(+m[1], +m[2] - 1, +m[3]);
    return dateKey(d) === k ? d : null;
  }
  function addDays(k, n) { var d = parseDate(k); d.setDate(d.getDate() + n); return dateKey(d); }
  function daysBetween(a, b) { return Math.round((parseDate(b) - parseDate(a)) / 86400000); }
  function ymOf(k) { return k.slice(0, 7); }
  function addMonths(ym, n) { var d = new Date(+ym.slice(0, 4), +ym.slice(5, 7) - 1 + n, 1); return d.getFullYear() + '-' + pad(d.getMonth() + 1); }
  function monthLabel(ym) { return MONTHS[+ym.slice(5, 7) - 1] + ' ' + ym.slice(0, 4); }
  function shortDate(k) { var d = parseDate(k); return d.getDate() + ' ' + MONTHS[d.getMonth()].slice(0, 3) + ' ' + d.getFullYear(); }
  function longDate(k) { var d = parseDate(k); return DAYS[d.getDay()] + ', ' + d.getDate() + ' ' + MONTHS[d.getMonth()] + ' ' + d.getFullYear(); }
  function whenText(k, today) {
    var n = daysBetween(today, k);
    if (n === 0) return 'aaj';
    if (n === 1) return 'kal';
    if (n === -1) return '1 din pehle';
    return n > 0 ? n + ' din baad' : -n + ' din pehle';
  }

  /* ---------- shop ---------- */
  function cleanShop(o) {
    o = o || {};
    function iv(v, def, lo, hi) { var n = num(v); return isNaN(n) || n < lo || n > hi ? def : n; }
    var kind = ['car', 'bike', 'both'].indexOf(o.kind) >= 0 ? o.kind : 'both';
    return { name: str(o.name, 50), phone: normalizePhone(o.phone) || '', kind: kind,
      carKm: iv(o.carKm, 5000, 500, 30000), carDays: iv(o.carDays, 120, 7, 730),
      bikeKm: iv(o.bikeKm, 1000, 200, 10000), bikeDays: iv(o.bikeDays, 45, 7, 365) };
  }
  function validateShop(o) {
    var e = {};
    if (!str(o.name, 50)) e.name = 'Dukaan ka naam likhein.';
    if (str(o.phone, 30) && !normalizePhone(o.phone)) e.phone = 'Number 03XX XXXXXXX jaisa likhein.';
    [['carKm', 500, 30000], ['carDays', 7, 730], ['bikeKm', 200, 10000], ['bikeDays', 7, 365]].forEach(function (r) {
      var n = num(o[r[0]]); if (isNaN(n) || n < r[1] || n > r[2]) e[r[0]] = r[1] + ' se ' + r[2] + ' ke beech likhein.';
    });
    return { ok: !Object.keys(e).length, errors: e };
  }
  function intervalFor(shop, type) { return type === 'bike' ? { km: shop.bikeKm, days: shop.bikeDays } : { km: shop.carKm, days: shop.carDays }; }

  /* ---------- vehicles and services ---------- */
  function cleanService(s) {
    s = s || {};
    var km = num(s.km), amt = num(s.amount), paid = s.paid === '' || s.paid == null ? NaN : num(s.paid), lt = dec1(s.litres);
    var nk = num(s.nextKm);
    amt = isNaN(amt) ? 0 : amt;
    paid = isNaN(paid) ? amt : Math.min(paid, amt);
    var seen = {};
    return {
      id: str(s.id, 30) || uid(),
      date: parseDate(s.date) ? s.date : '',
      km: isNaN(km) ? 0 : km,
      oil: str(s.oil, 40), litres: isNaN(lt) ? 0 : lt,
      items: (Array.isArray(s.items) ? s.items : []).map(function (x) { return str(x, 20); }).filter(function (x) { if (!x || seen[x]) return false; seen[x] = 1; return true; }).slice(0, 10),
      amount: amt, paid: paid,
      nextKm: isNaN(nk) ? 0 : nk,
      note: str(s.note, 120)
    };
  }
  function sortServices(list) { return list.slice().sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : a.km - b.km; }); }
  function cleanVehicle(v) {
    v = v || {};
    var seenR = {};
    return {
      id: str(v.id, 30) || uid(),
      owner: str(v.owner, 50), phone: normalizePhone(v.phone) || '',
      reg: cleanReg(v.reg), model: str(v.model, 40),
      type: v.type === 'bike' ? 'bike' : 'car',
      note: str(v.note, 120),
      services: sortServices((Array.isArray(v.services) ? v.services : []).map(cleanService).filter(function (s) { return s.date; })),
      reminds: (Array.isArray(v.reminds) ? v.reminds : []).filter(function (d) { if (!parseDate(d) || seenR[d]) return false; seenR[d] = 1; return true; }).sort(),
      snooze: parseDate(v.snooze) ? v.snooze : ''
    };
  }
  function validateVehicle(state, v) {
    var e = {};
    if (!str(v.owner, 50)) e.owner = 'Gaari wale ka naam likhein.';
    if (!str(v.reg, 16) && !str(v.model, 40)) e.reg = 'Number plate ya gaari ka model likhein.';
    if (str(v.phone, 30) && !normalizePhone(v.phone)) e.phone = 'Number 03XX XXXXXXX jaisa likhein, ya khali chhor dein.';
    var k = regKey(v.reg);
    if (k && state.vehicles.some(function (o) { return o.id !== v.id && regKey(o.reg) === k; })) e.reg = 'Yeh number plate pehle se list mein hai.';
    return { ok: !Object.keys(e).length, errors: e };
  }
  function lastService(v) { return v.services.length ? v.services[v.services.length - 1] : null; }
  function validateService(v, s, editId) {
    var e = {};
    if (!parseDate(s.date)) e.date = 'Tareekh chunein.';
    var km = num(s.km);
    if (isNaN(km) || km <= 0) e.km = 'Meter ki reading (km) likhein.';
    else if (km > 2000000) e.km = 'Reading bohat zyada hai.';
    if (isNaN(dec1(s.litres))) e.litres = 'Litre number mein likhein (jaise 3.5).';
    if (isNaN(num(s.amount))) e.amount = 'Raqam Rs mein likhein.';
    if (s.paid !== '' && s.paid != null && isNaN(num(s.paid))) e.paid = 'Raqam Rs mein likhein.';
    if (s.nextKm !== '' && s.nextKm != null) { var nk = num(s.nextKm); if (isNaN(nk) || (!e.km && nk && nk <= km)) e.nextKm = 'Agla km abhi wale se zyada ho.'; }
    if (!e.km && !e.date) {
      var others = v.services.filter(function (o) { return o.id !== editId; });
      var before = others.filter(function (o) { return o.date <= s.date; }).pop();
      var after = others.filter(function (o) { return o.date > s.date; })[0];
      if (before && km < before.km) e.km = 'Pichli dafa (' + shortDate(before.date) + ') ' + kmText(before.km) + ' thi. Reading check karein.';
      else if (after && km > after.km) e.km = shortDate(after.date) + ' ko ' + kmText(after.km) + ' thi. Reading check karein.';
    }
    return { ok: !Object.keys(e).length, errors: e };
  }
  /* km per day from the last two visits; default if there is no usable history. */
  function kmPerDay(v) {
    var s = v.services;
    for (var i = s.length - 1; i > 0; i--) {
      var a = s[i - 1], b = s[i], d = daysBetween(a.date, b.date), k = b.km - a.km;
      if (d >= 7 && k > 0) return Math.min(400, Math.max(3, Math.round(k / d)));
    }
    return DEFAULT_KPD[v.type];
  }
  function estKm(v, date) {
    var s = lastService(v); if (!s) return 0;
    return s.km + Math.max(0, daysBetween(s.date, date)) * kmPerDay(v);
  }
  function nextDue(shop, v) {
    var s = lastService(v); if (!s) return null;
    var iv = intervalFor(shop, v.type), kpd = kmPerDay(v);
    var nextKm = s.nextKm > s.km ? s.nextKm : s.km + iv.km;
    var byDays = addDays(s.date, iv.days);
    var byKm = addDays(s.date, Math.max(1, Math.ceil((nextKm - s.km) / kpd)));
    return { nextKm: nextKm, byDays: byDays, byKm: byKm, date: byKm < byDays ? byKm : byDays, reason: byKm < byDays ? 'km' : 'days', kpd: kpd, last: s };
  }
  /* none: no service yet; ok; soon: due within SOON_DAYS; due: due today or earlier. */
  function status(shop, v, today) {
    var n = nextDue(shop, v);
    if (!n) return { code: 'none', due: null, reminded: false };
    var d = daysBetween(today, n.date);
    var reminded = v.reminds.some(function (r) { return r >= n.last.date; });
    return { code: d <= 0 ? 'due' : d <= SOON_DAYS ? 'soon' : 'ok', due: n, days: d, reminded: reminded, lastRemind: v.reminds[v.reminds.length - 1] || '' };
  }
  function sortByDue(list) { return list.sort(function (a, b) { return a.st.due.date < b.st.due.date ? -1 : a.st.due.date > b.st.due.date ? 1 : 0; }); }
  /* Today's work: due/soon vehicles not yet reminded this cycle and not snoozed; plus ones already reminded. */
  function remindList(state, today) {
    var todo = [], sent = [];
    state.vehicles.forEach(function (v) {
      var st = status(state.shop, v, today);
      if (st.code !== 'due' && st.code !== 'soon') return;
      if (st.reminded) sent.push({ v: v, st: st });
      else if (!(v.snooze && v.snooze > today)) todo.push({ v: v, st: st });
    });
    return { todo: sortByDue(todo), sent: sortByDue(sent) };
  }
  function upcoming(state, today, days) {
    return sortByDue(state.vehicles.map(function (v) { return { v: v, st: status(state.shop, v, today) }; })
      .filter(function (x) { return x.st.code === 'ok' && x.st.days <= days; }));
  }
  function vehicleDue(v) { return v.services.reduce(function (t, s) { return t + Math.max(0, s.amount - s.paid); }, 0); }
  /* Pay off udhaar, oldest service first. Returns the amount actually applied. */
  function settle(v, amt) {
    var left = amt;
    v.services.forEach(function (s) { var d = s.amount - s.paid; if (left > 0 && d > 0) { var x = Math.min(d, left); s.paid += x; left -= x; } });
    return amt - left;
  }
  function udhaarList(state) {
    return state.vehicles.filter(function (v) { return vehicleDue(v) > 0; }).sort(function (a, b) { return vehicleDue(b) - vehicleDue(a); });
  }
  /* A visit counts as "came back after a reminder" if a reminder was sent after the previous visit and on/before this one. */
  function cameBack(v, s) {
    var i = v.services.indexOf(s); if (i < 1) return false;
    var prev = v.services[i - 1];
    return v.reminds.some(function (r) { return r >= prev.date && r <= s.date; });
  }
  function monthSummary(state, ym) {
    var t = { services: 0, revenue: 0, collected: 0, udhaar: 0, litres: 0, back: 0, reminders: 0, newVehicles: 0 };
    state.vehicles.forEach(function (v) {
      v.services.forEach(function (s, i) {
        if (ymOf(s.date) !== ym) return;
        t.services++; t.revenue += s.amount; t.collected += s.paid; t.udhaar += s.amount - s.paid; t.litres += s.litres;
        if (i === 0) t.newVehicles++;
        if (cameBack(v, s)) t.back++;
      });
      v.reminds.forEach(function (r) { if (ymOf(r) === ym) t.reminders++; });
    });
    t.litres = Math.round(t.litres * 10) / 10;
    return t;
  }
  function search(state, q) {
    q = String(q || '').trim().toLowerCase(); if (!q) return state.vehicles.slice();
    var rk = regKey(q), dg = q.replace(/\D/g, '');
    return state.vehicles.filter(function (v) {
      return (rk.length >= 2 && regKey(v.reg).indexOf(rk) >= 0) || (dg.length >= 4 && (v.phone.indexOf(dg.replace(/^0/, '')) >= 0)) ||
        (v.owner + ' ' + v.model + ' ' + v.note).toLowerCase().indexOf(q) >= 0;
    });
  }

  /* ---------- messages (Roman Urdu) ---------- */
  function vehName(v) { return [v.model, v.reg].filter(Boolean).join(' · ') || (v.type === 'bike' ? 'bike' : 'gaari'); }
  function serviceLines(s) {
    var L = ['Meter: ' + kmText(s.km)];
    if (s.oil || s.litres) L.push('Oil: ' + [s.oil, s.litres ? s.litres + ' litre' : ''].filter(Boolean).join(', '));
    if (s.items.length) L.push('Saath mein: ' + s.items.join(', '));
    return L;
  }
  function serviceText(shop, v, link) {
    var s = lastService(v), n = nextDue(shop, v);
    var L = ['Assalam o Alaikum' + (v.owner ? ' ' + v.owner : '') + ',', '', '*' + shop.name + '*: oil change ho gaya ✔', '',
      (v.type === 'bike' ? 'Bike: ' : 'Gaari: ') + vehName(v), 'Tareekh: ' + longDate(s.date)];
    L = L.concat(serviceLines(s));
    if (s.amount) L.push('Bill: ' + money(s.amount) + (s.amount > s.paid ? ' (baqi ' + money(s.amount - s.paid) + ')' : ''));
    L.push('', '*Agla oil change: ' + kmText(n.nextKm) + ' par, ya ' + shortDate(n.byDays) + ' tak* (jo pehle aaye)');
    if (link) L.push('', 'Aap ka service card:', link);
    L.push('', 'Shukriya!');
    return L.join('\n');
  }
  function reminderText(shop, v, today) {
    var n = nextDue(shop, v), d = daysBetween(today, n.date);
    var when = d > 1 ? 'agle ' + d + ' din mein' : d === 1 ? 'kal tak' : d === 0 ? 'aaj' : '';
    var L = ['Assalam o Alaikum' + (v.owner ? ' ' + v.owner : '') + ',', '',
      '*' + shop.name + '* ki taraf se yaad-dihani: aap ki ' + (v.type === 'bike' ? 'bike' : 'gaari') + ' (' + vehName(v) + ') ka oil change ' +
      (when ? when + ' due hai.' : 'due ho chuka hai.'), '',
      'Pichla oil change: ' + shortDate(n.last.date) + ', ' + kmText(n.last.km),
      'Agla: ' + kmText(n.nextKm) + ' par' + (n.reason === 'days' ? ' ya ' + shortDate(n.byDays) + ' tak' : ''),
      '', 'Waqt par oil badalne se engine lamba chalta hai. Jab sahulat ho tashreef layein. Shukriya!'];
    return L.join('\n');
  }
  function udhaarText(shop, v) {
    return 'Assalam o Alaikum' + (v.owner ? ' ' + v.owner : '') + ',\n\n' + shop.name + ' par aap ki ' + vehName(v) + ' ka baqi hisaab ' + money(vehicleDue(v)) +
      ' hai. Jab sahulat ho ada kar dein.\n\nShukriya!';
  }

  /* ---------- service card link (base64url JSON in the hash) ---------- */
  function b64urlEncode(text) {
    var bytes = unescape(encodeURIComponent(text));
    var b = typeof btoa === 'function' ? btoa(bytes) : Buffer.from(bytes, 'binary').toString('base64');
    return b.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  function b64urlDecode(code) {
    var b = code.replace(/-/g, '+').replace(/_/g, '/');
    while (b.length % 4) b += '=';
    var bytes = typeof atob === 'function' ? atob(b) : Buffer.from(b, 'base64').toString('binary');
    return decodeURIComponent(escape(bytes));
  }
  function encodeCard(shop, v) {
    var n = nextDue(shop, v);
    var o = { v: 1, s: shop.name, p: shop.phone, o: v.owner.split(' ')[0], r: v.reg, m: v.model, t: v.type === 'bike' ? 'b' : 'c',
      n: n ? [n.nextKm, n.byDays] : null,
      h: v.services.slice(-6).map(function (s) { return [s.date, s.km, s.oil, s.litres, s.items.join('|')]; }) };
    return b64urlEncode(JSON.stringify(o));
  }
  function decodeCard(code) {
    try {
      var o = JSON.parse(b64urlDecode(String(code || '')));
      if (!o || o.v !== 1 || !Array.isArray(o.h) || !o.h.length) return null;
      var hist = o.h.slice(0, 6).map(function (x) {
        return Array.isArray(x) ? cleanService({ date: x[0], km: x[1], oil: x[2], litres: x[3], items: String(x[4] || '').split('|') }) : null;
      }).filter(function (s) { return s && s.date && s.km; });
      if (!hist.length) return null;
      var nk = o.n && num(o.n[0]), nd = o.n && parseDate(o.n[1]) ? o.n[1] : '';
      return { shop: str(o.s, 50), phone: normalizePhone(o.p) || '', owner: str(o.o, 30), reg: cleanReg(o.r), model: str(o.m, 40), type: o.t === 'b' ? 'bike' : 'car',
        nextKm: nk && !isNaN(nk) ? nk : 0, nextDate: nd, services: sortServices(hist) };
    } catch (e) { return null; }
  }
  function cardLink(shop, v, base) { return (base || LIVE_URL) + '#c=' + encodeCard(shop, v); }
  function parseHash(hash) { var m = /^#c=([A-Za-z0-9_-]+)$/.exec(String(hash || '')); return m ? m[1] : null; }

  /* ---------- state, backup, csv ---------- */
  function cleanState(o) {
    o = o || {};
    var seen = {};
    var vehicles = (Array.isArray(o.vehicles) ? o.vehicles : []).slice(0, 5000).map(cleanVehicle).filter(function (v) {
      if (!v.owner || seen[v.id]) return false; seen[v.id] = 1; return true;
    });
    return { shop: cleanShop(o.shop), vehicles: vehicles };
  }
  function backupText(state, now) { return JSON.stringify({ app: 'oilyaad', version: 1, saved: (now || new Date()).toISOString(), shop: state.shop, vehicles: state.vehicles }); }
  function parseBackup(text) {
    try { var o = JSON.parse(text); if (!o || o.app !== 'oilyaad' || !Array.isArray(o.vehicles)) return null; return cleanState(o); } catch (e) { return null; }
  }
  function cell(v) {
    var s = String(v == null ? '' : v);
    if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
    return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }
  function csv(state) {
    var rows = [['Date', 'Owner', 'Phone', 'Vehicle', 'Reg', 'Type', 'Km', 'Oil', 'Litres', 'Items', 'Amount', 'Paid', 'Due']];
    var all = [];
    state.vehicles.forEach(function (v) { v.services.forEach(function (s) { all.push([v, s]); }); });
    all.sort(function (a, b) { return a[1].date < b[1].date ? -1 : a[1].date > b[1].date ? 1 : 0; });
    all.forEach(function (x) {
      var v = x[0], s = x[1];
      rows.push([s.date, v.owner, prettyPhone(v.phone), v.model, v.reg, v.type, s.km, s.oil, s.litres || '', s.items.join(' + '), s.amount, s.paid, s.amount - s.paid]);
    });
    return rows.map(function (r) { return r.map(cell).join(','); }).join('\n');
  }

  return {
    LIVE_URL: LIVE_URL, DAYS: DAYS, MONTHS: MONTHS, ITEMS: ITEMS, DEFAULT_KPD: DEFAULT_KPD, SOON_DAYS: SOON_DAYS,
    str: str, num: num, dec1: dec1, money: money, kmText: kmText, normalizePhone: normalizePhone, prettyPhone: prettyPhone, waLink: waLink, uid: uid, cleanReg: cleanReg, regKey: regKey,
    dateKey: dateKey, parseDate: parseDate, addDays: addDays, daysBetween: daysBetween, ymOf: ymOf, addMonths: addMonths, monthLabel: monthLabel, shortDate: shortDate, longDate: longDate, whenText: whenText,
    cleanShop: cleanShop, validateShop: validateShop, intervalFor: intervalFor,
    cleanService: cleanService, cleanVehicle: cleanVehicle, validateVehicle: validateVehicle, validateService: validateService, lastService: lastService, sortServices: sortServices,
    kmPerDay: kmPerDay, estKm: estKm, nextDue: nextDue, status: status, remindList: remindList, upcoming: upcoming,
    vehicleDue: vehicleDue, settle: settle, udhaarList: udhaarList, cameBack: cameBack, monthSummary: monthSummary, search: search,
    vehName: vehName, serviceText: serviceText, reminderText: reminderText, udhaarText: udhaarText,
    encodeCard: encodeCard, decodeCard: decodeCard, cardLink: cardLink, parseHash: parseHash,
    cleanState: cleanState, backupText: backupText, parseBackup: parseBackup, csv: csv
  };
});
