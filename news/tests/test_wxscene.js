'use strict';
// Weather square: one block at a time, all the same size; the first slides in, the last slides out; limits of the hub respected.
var assert = require('assert');
var wx = require('../wxscene');
var scenes = require('../../shared/scenes');

function sample() {
    var t = [], hi = [], lo = [], rn = [], wc = [], ht = [], hv = [], hc = [], i;
    for (i = 0; i < 5; i++) { t.push('2026-12-0' + (6 + i)); hi.push(20 + i); lo.push(12 + i); rn.push(i * 20); wc.push([0, 2, 61, 95, 71][i]); }
    for (i = 0; i < 120; i++) { ht.push('2026-12-06T' + ('0' + (i % 24)).slice(-2) + ':00'); hv.push(15 + i % 7); hc.push([0, 2, 61, 95, 71, 3, 45][i % 7]); }
    return { current: { time: '2026-12-06T14:00', temperature_2m: 19.4, apparent_temperature: 17.2, wind_speed_10m: 14.4, weather_code: 2 },
        daily: { time: t, temperature_2m_max: hi, temperature_2m_min: lo, precipitation_probability_max: rn, weather_code: wc },
        hourly: { time: ht, temperature_2m: hv, weather_code: hc } };
}
var v = wx.viewOpenMeteo(sample(), 'Lisboa', 'pt', 'Algumas nuvens');
assert.strictEqual(v.now.temp, 19);
assert.strictEqual(v.now.feels, 17);
assert.strictEqual(v.hours[0].label, '15h', 'hours start after the current hour');
assert.strictEqual(v.tomorrow.label, 'Seg', '2026-12-07 is a Monday');

function animated(sc) { return sc.els.filter(function (e) { return e.anim; }).length; }
var r = wx.build(v, { key: 'lisbon', hold: 9 });
assert(r.ok, r.error);
assert.strictEqual(r.count, 4, 'now, tomorrow, hours, days');
assert(r.step > 8.5 && r.step < 9, 'the next block is sent just before the last one ends');
r.list.forEach(function (it, i) {
    var sc = it.body.scene;
    assert(scenes.validate(sc).ok, it.kind + ' passes the strict checker');
    assert.strictEqual(sc.area.w, 340); assert.strictEqual(sc.area.h, 340, 'same size');
    assert.strictEqual(sc.area.anchor, 'tr'); assert.strictEqual(it.lane, i % 2 ? 'bar' : 'corner', 'blocks take turns between two lanes');
    assert.strictEqual(sc.hold, 9);
    assert.strictEqual(it.body.replace, 'wx-lisbon-' + (i + 1));
    assert(it.body.ttl >= 9 * 4);
    assert.strictEqual(animated(sc), sc.els.length, 'every element of every block slides'); assert(animated(sc) <= 12);
    assert(sc.els.every(function (e) { return e.anim.out === true && e.anim.from === 'r' && e.until === 8.9; }), 'in and out through the right');
    assert(sc.els.some(function (e) { return e.v === 'Lisboa'; }), 'the place is on top of every block');
    assert(sc.els.some(function (e) { return e.v === ['Agora', 'Amanh\u00E3', 'Horas', 'Pr\u00F3ximos dias'][i]; }), 'every block has its title');
});
// one block only: slides in and out
var one = wx.build(v, { show: { tomorrow: false, hours: false, days: false } });
assert(one.ok && one.count === 1);
assert(one.list[0].body.scene.els.every(function (e) { return e.anim.out === true; }));
assert(!wx.build(v, { show: { now: false, tomorrow: false, hours: false, days: false } }).ok, 'nothing selected is refused');
// every icon kind
['clear', 'partly', 'cloud', 'fog', 'rain', 'snow', 'storm'].forEach(function (k) {
    var w = JSON.parse(JSON.stringify(v)); w.now.kind = k; w.hours.forEach(function (h) { h.kind = k; });
    assert(wx.build(w, {}).ok, k);
});
assert.strictEqual(wx.kindOm(0), 'clear'); assert.strictEqual(wx.kindOm(63), 'rain'); assert.strictEqual(wx.kindOm(96), 'storm'); assert.strictEqual(wx.kindOm(73), 'snow');
assert.strictEqual(wx.kindIpma(1), 'clear'); assert.strictEqual(wx.kindIpma(6), 'rain'); assert.strictEqual(wx.kindIpma(19), 'storm');
// IPMA: daily rows only, no hours block, no wind
var rows = [], i;
for (i = 0; i < 5; i++) { rows.push({ forecastDate: '2026-12-0' + (6 + i), tMax: '2' + i, tMin: '1' + i, precipitaProb: '40', idWeatherType: 2 }); }
var ir = wx.build(wx.viewIpma(rows, 'Faro', 'en', 'Partly cloudy'), {});
assert(ir.ok, ir.error); assert.strictEqual(ir.count, 3, 'now, tomorrow, days');
// long texts are cut, not refused
var lv = JSON.parse(JSON.stringify(v)); lv.place = new Array(70).join('Z'); lv.now.state = new Array(90).join('x');
assert(wx.build(lv, {}).ok);
// the whole bars, one scene each
['horizontal', 'vertical'].forEach(function (layout) {
    var b = wx.build(v, { layout: layout, key: 'lisbon' });
    assert(b.ok, layout + ': ' + b.error); assert.strictEqual(b.count, 1);
    var it = b.list[0];
    assert(it.bytes <= scenes.LIMITS.bytes && it.elements <= scenes.LIMITS.elements);
    assert.strictEqual(it.lane, layout === 'vertical' ? 'corner' : 'bar');
    assert.strictEqual(it.body.scene.area.anchor, layout === 'vertical' ? 'tr' : 'bc');
    assert(it.body.scene.els.some(function (e) { return String(e.v).indexOf('Lisboa') >= 0; }), 'place on top');
});
console.log('ALL GOOD');
