const test = require('node:test');
const assert = require('node:assert');
const C = require('../js/core.js');

function base() {
  return C.cleanState({ shop: { name: 'Ali Lube Center', phone: '0300 1234567', kind: 'both' } });
}
function veh(o) { return C.cleanVehicle(Object.assign({ owner: 'Bilal', reg: 'lea-1234', model: 'Corolla 2016', type: 'car' }, o)); }
const fast = () => veh({ id: 'f', services: [{ date: '2026-12-01', km: 63000, oil: 'Shell Helix 10W-40', litres: '3.5', amount: 6500 }, { date: '2026-11-01', km: 60000, amount: 6000 }] });
const slow = () => veh({ id: 's', reg: 'KHI 777', services: [{ date: '2026-09-01', km: 40000 }, { date: '2026-11-01', km: 42440 }] });

test('helpers: numbers, litres, phone, reg, dates', () => {
  assert.strictEqual(C.num('63,000'), 63000);
  assert.strictEqual(C.dec1('3,5'), 3.5);
  assert.ok(isNaN(C.dec1('abc')));
  assert.strictEqual(C.normalizePhone('0321-7654321'), '923217654321');
  assert.strictEqual(C.cleanReg(' lea-1234 '), 'LEA-1234');
  assert.strictEqual(C.regKey('LEA - 1234'), 'LEA1234');
  assert.strictEqual(C.kmText(47440), '47,440 km');
  assert.strictEqual(C.whenText('2027-01-20', '2027-01-18'), '2 din baad');
  assert.strictEqual(C.whenText('2027-01-15', '2027-01-18'), '3 din pehle');
});

test('shop cleaning and validation', () => {
  const s = C.cleanShop({ name: ' Ali ', carKm: '7,000', bikeDays: 'x' });
  assert.strictEqual(s.name, 'Ali');
  assert.strictEqual(s.carKm, 7000);
  assert.strictEqual(s.bikeDays, 45);
  assert.deepStrictEqual(C.intervalFor(s, 'bike'), { km: 1000, days: 45 });
  const v = C.validateShop({ name: '', phone: '12', carKm: '100', carDays: 120, bikeKm: 1000, bikeDays: 45 });
  assert.deepStrictEqual(Object.keys(v.errors).sort(), ['carKm', 'name', 'phone']);
});

test('vehicle cleaning sorts services, paid defaults to amount', () => {
  const v = fast();
  assert.deepStrictEqual(v.services.map(s => s.km), [60000, 63000]);
  assert.strictEqual(v.reg, 'LEA-1234');
  assert.strictEqual(v.services[1].paid, 6500);
  const p = C.cleanService({ date: '2026-12-01', km: 1, amount: 5000, paid: '2000' });
  assert.strictEqual(p.paid, 2000);
  assert.strictEqual(C.cleanService({ date: '2026-12-01', km: 1, amount: 5000, paid: 9000 }).paid, 5000);
});

test('vehicle validation: name, reg or model, duplicate plate', () => {
  const st = base(); st.vehicles.push(fast());
  assert.deepStrictEqual(Object.keys(C.validateVehicle(st, { owner: '', reg: '', model: '' }).errors).sort(), ['owner', 'reg']);
  assert.match(C.validateVehicle(st, { owner: 'X', reg: 'LEA 1234' }).errors.reg, /pehle se/);
  assert.strictEqual(C.validateVehicle(st, { id: 'f', owner: 'X', reg: 'LEA-1234' }).ok, true);
  assert.strictEqual(C.validateVehicle(st, { owner: 'X', model: 'CD 70', phone: '' }).ok, true);
});

test('service validation: km must fit between visits', () => {
  const v = fast();
  assert.match(C.validateService(v, { date: '2026-12-20', km: '62000' }).errors.km, /Pichli dafa \(1 Dec 2026\) 63,000 km/);
  assert.match(C.validateService(v, { date: '2026-11-15', km: '64000' }).errors.km, /1 Dec 2026 ko 63,000 km/);
  assert.strictEqual(C.validateService(v, { date: '2026-12-20', km: '64,500', litres: '4', amount: '7000' }).ok, true);
  assert.ok(C.validateService(v, { date: '2026-12-20', km: '64500', nextKm: '64000' }).errors.nextKm);
  assert.ok(C.validateService(v, { date: '', km: '' }).errors.date);
  // editing the last one to a lower reading is allowed if it still fits
  assert.strictEqual(C.validateService(v, { date: '2026-12-01', km: '62000' }, v.services[1].id).ok, true);
});

test('km per day and next due: km first vs days first', () => {
  const shop = base().shop;
  const f = fast();
  assert.strictEqual(C.kmPerDay(f), 100);
  const nf = C.nextDue(shop, f);
  assert.deepStrictEqual([nf.nextKm, nf.byKm, nf.byDays, nf.date, nf.reason], [68000, '2027-01-20', '2027-03-31', '2027-01-20', 'km']);
  const s = slow();
  assert.strictEqual(C.kmPerDay(s), 40);
  const ns = C.nextDue(shop, s);
  assert.deepStrictEqual([ns.nextKm, ns.byKm, ns.byDays, ns.date, ns.reason], [47440, '2027-03-06', '2027-03-01', '2027-03-01', 'days']);
  const one = veh({ services: [{ date: '2026-12-01', km: 10000 }] });
  assert.strictEqual(C.kmPerDay(one), 35);
  const bike = veh({ type: 'bike', services: [{ date: '2026-12-01', km: 10000, nextKm: 10800 }] });
  const nb = C.nextDue(shop, bike);
  assert.deepStrictEqual([nb.nextKm, nb.byKm, nb.byDays], [10800, '2027-01-02', '2027-01-15']);   // custom next km, 25 km/day
  assert.strictEqual(C.estKm(f, '2026-12-11'), 64000);
  assert.strictEqual(C.nextDue(shop, veh({})), null);
});

test('status and remind list with reminders and snooze', () => {
  const st = base();
  const f = fast(), s = slow(), n = veh({ id: 'n', reg: 'X1' });
  st.vehicles.push(f, s, n);
  assert.strictEqual(C.status(st.shop, f, '2027-01-10').code, 'ok');
  assert.strictEqual(C.status(st.shop, f, '2027-01-18').code, 'soon');
  assert.strictEqual(C.status(st.shop, f, '2027-01-25').code, 'due');
  assert.strictEqual(C.status(st.shop, n, '2027-01-25').code, 'none');
  let r = C.remindList(st, '2027-03-02');
  assert.deepStrictEqual(r.todo.map(x => x.v.id), ['f', 's']);        // f overdue first
  f.reminds.push('2027-03-02');
  s.snooze = '2027-03-05';
  r = C.remindList(st, '2027-03-02');
  assert.deepStrictEqual(r.todo.map(x => x.v.id), []);
  assert.deepStrictEqual(r.sent.map(x => x.v.id), ['f']);
  assert.deepStrictEqual(C.remindList(st, '2027-03-06').todo.map(x => x.v.id), ['s']);  // snooze over
  // an old reminder (before the last visit) does not count for the new cycle
  const old = veh({ id: 'o', reg: 'O1', services: [{ date: '2026-12-01', km: 1000 }], reminds: ['2026-11-20'] });
  assert.strictEqual(C.status(st.shop, old, '2027-04-10').reminded, false);
  assert.deepStrictEqual(C.upcoming(st, '2027-01-01', 30).map(x => x.v.id), ['f']);
});

test('udhaar: per vehicle, settle oldest first, list', () => {
  const st = base();
  const v = veh({ id: 'u', services: [{ date: '2026-10-01', km: 100, amount: 5000, paid: 3000 }, { date: '2026-12-01', km: 3000, amount: 6000, paid: 0 }] });
  st.vehicles.push(v, fast());
  assert.strictEqual(C.vehicleDue(v), 8000);
  assert.strictEqual(C.settle(v, 2500), 2500);
  assert.deepStrictEqual(v.services.map(s => s.paid), [5000, 500]);
  assert.strictEqual(C.settle(v, 99999), 5500);
  assert.strictEqual(C.vehicleDue(v), 0);
  assert.deepStrictEqual(C.udhaarList(st).map(x => x.id), []);
});

test('month summary counts came-back-after-reminder visits', () => {
  const st = base();
  const v = veh({ id: 'a', services: [{ date: '2026-09-01', km: 10000, amount: 5000 }, { date: '2026-12-10', km: 15000, litres: 4, amount: 6000, paid: 4000 }],
    reminds: ['2026-12-05'] });
  const w = veh({ id: 'b', reg: 'B1', type: 'bike', services: [{ date: '2026-12-15', km: 500, litres: 0.7, amount: 1200 }] });
  st.vehicles.push(v, w);
  assert.strictEqual(C.cameBack(v, v.services[1]), true);
  assert.strictEqual(C.cameBack(v, v.services[0]), false);
  assert.deepStrictEqual(C.monthSummary(st, '2026-12'), { services: 2, revenue: 7200, collected: 5200, udhaar: 2000, litres: 4.7, back: 1, reminders: 1, newVehicles: 1 });
});

test('search by plate, phone, name', () => {
  const st = base();
  st.vehicles.push(veh({ id: 'a', phone: '03001112223' }), veh({ id: 'b', owner: 'Sana', reg: 'RIK-55', model: 'Honda 125', type: 'bike' }));
  assert.deepStrictEqual(C.search(st, 'lea1234').map(v => v.id), ['a']);
  assert.deepStrictEqual(C.search(st, '0300 111').map(v => v.id), ['a']);
  assert.deepStrictEqual(C.search(st, 'honda').map(v => v.id), ['b']);
  assert.strictEqual(C.search(st, '').length, 2);
});

test('messages: service card, reminder, udhaar', () => {
  const shop = base().shop;
  const f = fast(); f.services[1].items = ['Oil filter']; f.services[1].paid = 5000;
  const t = C.serviceText(shop, f, 'https://x/#c=abc');
  assert.match(t, /\*Ali Lube Center\*: oil change ho gaya/);
  assert.match(t, /Gaari: Corolla 2016 · LEA-1234/);
  assert.match(t, /Meter: 63,000 km\nOil: Shell Helix 10W-40, 3.5 litre\nSaath mein: Oil filter/);
  assert.match(t, /Bill: Rs 6,500 \(baqi Rs 1,500\)/);
  assert.match(t, /\*Agla oil change: 68,000 km par, ya 31 Mar 2027 tak\*/);
  assert.match(t, /https:\/\/x\/#c=abc/);
  assert.match(C.reminderText(shop, f, '2027-01-17'), /oil change agle 3 din mein due hai\.\n\nPichla oil change: 1 Dec 2026, 63,000 km\nAgla: 68,000 km par\n/);
  assert.match(C.reminderText(shop, slow(), '2027-03-05'), /due ho chuka hai\.\n\nPichla oil change: 1 Nov 2026, 42,440 km\nAgla: 47,440 km par ya 1 Mar 2027 tak/);
  assert.match(C.udhaarText(shop, f), /baqi hisaab Rs 1,500/);
});

test('service card link round trip and junk rejection', () => {
  const shop = base().shop;
  const f = fast(); f.owner = 'Bilal Ahmed'; f.services[1].items = ['Oil filter', 'Air filter'];
  const link = C.cardLink(shop, f);
  const c = C.decodeCard(C.parseHash(link.slice(link.indexOf('#'))));
  assert.strictEqual(c.shop, 'Ali Lube Center');
  assert.strictEqual(c.owner, 'Bilal');
  assert.strictEqual(c.reg, 'LEA-1234');
  assert.strictEqual(c.nextKm, 68000);
  assert.strictEqual(c.nextDate, '2027-03-31');
  assert.strictEqual(c.services.length, 2);
  assert.deepStrictEqual(c.services[1].items, ['Oil filter', 'Air filter']);
  assert.strictEqual(C.decodeCard('nope'), null);
  assert.strictEqual(C.parseHash('#b=abc'), null);
});

test('state cleaning, backup, csv', () => {
  const st = base();
  st.vehicles.push(veh({ id: 'a', owner: '=HYPERLINK()', services: [{ date: '2026-12-01', km: 5000, oil: 'Zic', amount: 4000, paid: 1000, items: ['Oil filter', 'Air filter'] }] }));
  const raw = JSON.parse(C.backupText(st));
  raw.vehicles.push({ id: 'a', owner: 'dup' }, { owner: '' });
  const back = C.parseBackup(JSON.stringify(raw));
  assert.strictEqual(back.vehicles.length, 1);
  assert.strictEqual(C.parseBackup('{"app":"bayana","vehicles":[]}'), null);
  const lines = C.csv(back).split('\n');
  assert.strictEqual(lines[0], 'Date,Owner,Phone,Vehicle,Reg,Type,Km,Oil,Litres,Items,Amount,Paid,Due');
  assert.strictEqual(lines[1], "2026-12-01,'=HYPERLINK(),,Corolla 2016,LEA-1234,car,5000,Zic,,Oil filter + Air filter,4000,1000,3000");
});
