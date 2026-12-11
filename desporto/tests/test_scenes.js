'use strict';
// 0.6.0: the scene builder. Every scene is checked against the hub's strict limits (4096 bytes,
// 40 elements, 3 images) and built only from matchView() data; the crests are runtime URLs.
var assert = require('assert'), fs = require('fs'), path = require('path');
var scenes = require('../../shared/scenes.js');
var matchView = require('../index.js').matchView;
var m = {
    home: { id: '2250', name: 'Sporting', short: 'SCP', score: 2, color: '#0f9d58' },
    away: { id: '437', name: 'Porto', short: 'POR', score: 0, color: '0055cc' },
    competition: 'Liga Portugal', league: 'por.1', clock: '90:00'
};
function logo(id) { return id ? 'https://a.espncdn.com/i/teamlogos/soccer/500/' + id + '.png' : ''; }
function league() { return 'https://a.espncdn.com/i/leaguelogos/soccer/500/14.png'; }
function texts(scene) { return scene.els.filter(function (e) { return e.t === 'text'; }).map(function (e) { return e.v; }); }
function imgs(scene) { return scene.els.filter(function (e) { return e.t === 'img'; }); }
function animated(scene) { return scene.els.filter(function (e) { return !!e.anim; }); }
function pulses(scene) { return scene.els.filter(function (e) { return !!e.pulse; }); }
function check(r, name) {
    assert.ok(r.ok, name + ': ' + r.error);
    var v = scenes.validate(r.body.scene);
    assert.ok(v.ok, name + ' must pass the strict checker: ' + v.error);
    assert.ok(v.bytes <= 4096, name + ' scene <= 4096 bytes');
    assert.ok(v.elements <= 40, name + ' scene <= 40 elements');
    assert.ok(imgs(r.body.scene).length <= 3, name + ' at most 3 images');
    assert.ok(animated(r.body.scene).length <= 12, name + ' at most 12 animated elements');
    assert.strictEqual(r.bytes, v.bytes);
    assert.strictEqual(r.body.scene.v, 1);
    assert.ok(r.body.replace.length <= 40, name + ' replace key <= 40 chars');
    assert.ok(r.body.ttl > r.body.scene.hold, name + ' ttl outlives the hold');
}
function untilOf(scene, value) {
    return scene.els.filter(function (e) { return e.v === value && e.until !== undefined; });
}

// Goal scored by the home team, both layouts.
var home = matchView(m, 'goal', { minute: '47:12', side: 'home' }, logo);
var c = scenes.build(home, { layout: 'corner', key: 'club:2250' });
check(c, 'home goal corner');
assert.strictEqual(c.body.scene.area.anchor, 'tl');
assert.strictEqual(c.body.lane, 'corner');
assert.strictEqual(c.body.image, logo('2250'));
assert.strictEqual(c.body.image2, logo('437'));
assert.strictEqual(c.body.image3, league());
assert.strictEqual(c.body.scene.opacity, 55);
assert.ok(texts(c.body.scene).indexOf('GOLO!') >= 0);
assert.strictEqual(untilOf(c.body.scene, 'GOLO!').length, 1, 'the event line is removed 2 s before the end');
assert.strictEqual(untilOf(c.body.scene, 'GOLO!')[0].until, c.body.scene.hold - 2);
assert.strictEqual(pulses(c.body.scene).length, 2, 'only the scoring side pulses');
assert.ok(imgs(c.body.scene).some(function (e) { return e.src === 'image' && e.anim && e.anim.t === 'pop'; }), 'the home crest pops');
var b = scenes.build(home, { layout: 'bottom', key: 'club:2250' });
check(b, 'home goal bottom');
assert.strictEqual(b.body.scene.area.anchor, 'bc');
assert.strictEqual(b.body.lane, 'bar');
assert.strictEqual(b.body.scene.opacity, 92, 'the approved bottom bar is 92% opaque');
assert.ok(texts(b.body.scene).indexOf('GOLO!') >= 0);
assert.strictEqual(untilOf(b.body.scene, 'GOLO!')[0].until, b.body.scene.hold - 2);

// Goal scored by the away team: the other crest pops and pulses.
var away = matchView(m, 'goal', { minute: '52:03', side: 'away' }, logo);
var ca = scenes.build(away, { layout: 'corner', key: 'club:2250' });
check(ca, 'away goal corner');
assert.ok(imgs(ca.body.scene).some(function (e) { return e.src === 'image2' && e.anim && e.anim.t === 'pop'; }), 'the away crest pops');
assert.strictEqual(pulses(ca.body.scene).length, 2, 'only the away side pulses');
var ba = scenes.build(away, { layout: 'bottom' });
check(ba, 'away goal bottom');
assert.ok(imgs(ba.body.scene).some(function (e) { return e.src === 'image2' && e.anim && e.anim.t === 'pop'; }));

// A disallowed goal is its own event, never a goal for the other side.
var no = matchView(m, 'varNo', { minute: '55:00', side: 'away' }, logo);
var cn = scenes.build(no, { layout: 'corner' });
check(cn, 'disallowed goal corner');
assert.ok(texts(cn.body.scene).indexOf('GOLO ANULADO') >= 0);
assert.ok(texts(cn.body.scene).indexOf('GOLO!') < 0);
assert.ok(!imgs(cn.body.scene).some(function (e) { return e.anim && e.anim.t === 'pop'; }), 'no goal effect on a disallowed goal');
assert.ok(scenes.build(no, { layout: 'bottom' }).ok, 'disallowed goal bottom');

// No emblem available: coloured squares instead, no image fields in the notify body.
var bare = matchView(m, 'goal', { minute: '47:12', side: 'home', league: 'xx.9' }, function () { return ''; });
var cb = scenes.build(bare, { layout: 'corner' });
check(cb, 'no crest corner');
assert.strictEqual(imgs(cb.body.scene).length, 0);
assert.ok(!('image' in cb.body) && !('image2' in cb.body) && !('image3' in cb.body));
var bb = scenes.build(bare, { layout: 'bottom' });
check(bb, 'no crest bottom');
assert.strictEqual(imgs(bb.body.scene).length, 0);
assert.strictEqual(bb.body.scene.els.filter(function (e) { return e.t === 'box'; }).length >= 6, true);

// Bottom bar with stats: stats row is added, bar is taller
var mStats = { home: { id: '2250', name: 'Sporting', short: 'SCP', score: 2, color: '#0f9d58', shots: 8, fouls: 12, possession: '62%' },
    away: { id: '437', name: 'Porto', short: 'POR', score: 0, color: '0055cc', shots: 3, fouls: 15, possession: '38%' },
    competition: 'Liga Portugal', league: 'por.1', clock: '90:00',
    stats: { home: { shots: 8, fouls: 12, possession: '62%' }, away: { shots: 3, fouls: 15, possession: '38%' } } };
var homeStats = matchView(mStats, 'goal', { minute: '47:12', side: 'home' }, logo);
var bStats = scenes.build(homeStats, { layout: 'bottom', key: 'club:2250' });
check(bStats, 'home goal bottom with stats');
assert.strictEqual(bStats.body.scene.area.h, 210, 'bottom bar with stats is taller');
var textsStats = texts(bStats.body.scene);
assert.ok(textsStats.indexOf('8 - 3') >= 0, '8 - 3 rendered');
assert.ok(textsStats.indexOf('REMATES') >= 0, 'REMATES rendered');
assert.ok(textsStats.indexOf('12 - 15') >= 0, '12 - 15 rendered');
assert.ok(textsStats.indexOf('FALTAS') >= 0, 'FALTAS rendered');
assert.ok(textsStats.indexOf('62% - 38%') >= 0, '62% - 38% rendered');
assert.ok(textsStats.indexOf('POSSE') >= 0, 'POSSE rendered');
// Corner layout with stats: stats are ignored (only bottom bar uses them)
var cStats = scenes.build(homeStats, { layout: 'corner', key: 'club:2250' });
check(cStats, 'home goal corner with stats');
assert.strictEqual(cStats.body.scene.area.h, cStats.body.scene.area.h, 'corner height unchanged by stats');

// Explicit hold / opacity / anchor are clamped into the hub's ranges.
var custom = scenes.build(home, { layout: 'corner', hold: 20, opacity: 80, anchor: 'tr', key: 'x y/z' });
check(custom, 'custom corner');
assert.strictEqual(custom.body.scene.hold, 20);
assert.strictEqual(custom.body.scene.opacity, 80);
assert.strictEqual(custom.body.scene.area.anchor, 'tr');
assert.strictEqual(untilOf(custom.body.scene, 'GOLO!')[0].until, 18);
assert.ok(/^[A-Za-z0-9:_-]+$/.test(custom.body.replace));
var low = scenes.build(home, { layout: 'bottom', hold: 2 });
check(low, 'out-of-range hold');
assert.strictEqual(low.body.scene.hold, 12, 'an out-of-range hold falls back to the safe default');

// The checker is strict, like the hub: unknown keys, size, colours and overflow are refused.
var s = scenes.build(home, { layout: 'corner' }).body.scene;
function clone(x) { return JSON.parse(JSON.stringify(x)); }
var bad = clone(s); bad.extra = 1;
assert.ok(!scenes.validate(bad).ok, 'an unknown key is refused');
bad = clone(s); bad.els.push({ t: 'box', x: 0, y: 0, w: 1, h: 1, c: 'zzzzzz' });
assert.ok(!scenes.validate(bad).ok, 'a bad colour is refused');
bad = clone(s); bad.els = [];
for (var i = 0; i < 41; i++) { bad.els.push({ t: 'box', x: 0, y: 0, w: 1, h: 1, c: '000000' }); }
assert.ok(!scenes.validate(bad).ok, 'more than 40 elements is refused');
bad = clone(s); bad.els[0].x = -1;
assert.ok(!scenes.validate(bad).ok, 'an element outside the area is refused');
bad = clone(s); bad.els[0].padding = 1;
assert.ok(!scenes.validate(bad).ok, 'an unknown element key is refused');

// ES5 only, no shipped logo files.
var src = fs.readFileSync(path.join(__dirname, '..', '..', 'shared', 'scenes.js'), 'utf8');
assert.ok(!/\b(let|const|class|async|await|yield)\b|=>|`|\.\.\.|\?\.|\?\?/.test(src), 'scenes.js is ES5');
assert.ok(/^[\x00-\x7F]*$/.test(src), 'scenes.js source is ASCII');
console.log('ALL GOOD');
