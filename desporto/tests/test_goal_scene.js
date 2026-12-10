'use strict';
// 0.6.0: sending match events as scenes. The hub is negotiated through GET api; a scene refusal
// (400) or an old hub must still deliver the ordinary banner. POST dismiss removes the scene.
var https = require('https'), http = require('http');
var sent = [], dismissed = [], answers = [], features = ['image2', 'highlight', 'sourceTime', 'scene', 'show', 'dismiss'];
function emitter() {
    var h = {};
    return { on: function (e, f) { (h[e] = h[e] || []).push(f); return this; }, emit: function (e, a) { (h[e] || []).forEach(function (f) { f(a); }); },
        setEncoding: function () {}, resume: function () {}, destroy: function () {}, statusCode: 200 };
}
function apiBody() {
    return { name: 'notification-center', version: '0.31.3', features: features,
        enums: { level: ['info', 'ok', 'warn', 'alert'], mode: ['banner', 'full', 'overlay', 'glass', 'panel'],
            sound: ['chime', 'soft', 'reward', 'success', 'alert'] }, limits: {}, fields: {} };
}
https.get = http.get = function (opt, cb) {
    var r = emitter();
    if (/notification-center\/api\/api/.test(opt.path)) { r.statusCode = 200; }
    else { r.statusCode = 500; }
    cb(r);
    setImmediate(function () { r.emit('data', r.statusCode === 200 ? JSON.stringify(apiBody()) : 'error'); r.emit('end'); });
    return emitter();
};
http.request = function (opt, cb) {
    var rq = emitter(), text = '';
    rq.write = function (t) { text += t; };
    rq.end = function () {
        var body = JSON.parse(text), r = emitter();
        if (/notification-center\/api\/dismiss/.test(opt.path)) { dismissed.push(body); r.statusCode = 200; cb(r); }
        else {
            sent.push(body);
            var a = answers.shift() || { code: 200, body: { ok: true, status: 'shown', effective: { mode: 'scene' } } };
            r.statusCode = a.code; cb(r);
            setImmediate(function () { r.emit('data', JSON.stringify(a.body)); r.emit('end'); });
        }
        setImmediate(function () { if (/dismiss/.test(opt.path)) { r.emit('end'); } });
    };
    return rq;
};
var realNow = Date.now, realClear = clearTimeout, now = 1000000, timers = [], seq = 0;
Date.now = function () { return now; };
global.setTimeout = function (f, ms) { var t = { f: f, at: now + (ms || 0), off: false, id: seq++ }; timers.push(t); return t; };
global.clearTimeout = function (t) { if (t && t.f) { t.off = true; return; } realClear(t); };
function advance(ms) {
    now += ms;
    var guard = 0;
    while (guard++ < 100) {
        var due = [], left = [], i;
        for (i = 0; i < timers.length; i++) {
            if (!timers[i].off && timers[i].at <= now) { due.push(timers[i]); } else { left.push(timers[i]); }
        }
        timers = left;
        if (!due.length) { break; }
        due.sort(function (a, b) { return a.at - b.at || a.id - b.id; });
        for (i = 0; i < due.length; i++) { if (!due[i].off) { due[i].off = true; due[i].f(); } }
    }
}
function pause() {
    advance(50);
    return new Promise(function (resolve) {
        var left = 60;
        (function turn() { if (left-- > 0) { setImmediate(turn); } else { resolve(); } })();
    });
}
var factory = require('../index.js');
var configStore = {
    modules: { sport: false, weather: false, news: false }, civ: { enabled: false }, lang: 'en',
    football: { provider: 'espn', goalLayout: 'corner', clubs: [{ id: '2250', name: 'Sporting', league: 'por.1', comps: [] }],
        alerts: { goal: true }, goalSeconds: 0, otherSeconds: 0, sound: '', mode: '', volume: 0, alertDelay: 0 }
};
function make() { return factory({ config: { get: function () { return configStore; }, set: function (s) { configStore = s; } } }); }
function route(shard, sub, method, body) {
    return new Promise(function (resolve) {
        var res = { writeHead: function () {}, end: function (p) { resolve(p ? JSON.parse(p) : null); } };
        var req = { method: method || 'GET', on: function (e, f) {
            if (e === 'data') { this._d = f; }
            if (e === 'end') { var self = this; setImmediate(function () { self._d(JSON.stringify(body || {})); f(); }); }
        }, destroy: function () {} };
        shard.route(req, res, sub);
    });
}
function goal(shard) { return route(shard, 'test', 'POST', { kind: 'goal', club: '2250' }); }
function assert(ok, msg) { if (!ok) { throw new Error('FAILED: ' + msg); } console.log('ok - ' + msg); }
function texts(scene) { return scene.els.filter(function (e) { return e.t === 'text'; }).map(function (e) { return e.v; }); }

(async function () {
    // Corner scene: notify carries scene + lane + replace + the crest URLs, and the plain fields stay.
    var s1 = make(); s1.start(); await pause();
    await goal(s1); await pause();
    assert(sent.length === 1 && !!sent[0].scene, 'a goal sends a scene when the hub offers it');
    assert(sent[0].lane === 'corner' && sent[0].scene.area.anchor === 'tl', 'the corner scene goes to the corner lane');
    assert(/^m-/.test(sent[0].replace) && sent[0].replace.length <= 40, 'the scene has a short replace key');
    assert(sent[0].image === 'https://a.espncdn.com/i/teamlogos/soccer/500/2250.png', 'the home crest is a runtime URL');
    assert(sent[0].image3 === 'https://a.espncdn.com/i/leaguelogos/soccer/500/14.png', 'the competition emblem comes from the league slug');
    assert(sent[0].message && sent[0].category === 'goal' && sent[0].source === 'tv-alerts', 'the normal fields are still sent');
    assert(sent[0].mode === undefined, 'look comes from the scene, not from mode');
    assert(texts(sent[0].scene).indexOf('GOLO!') >= 0, 'the Shard writes the event text');
    advance(13000); await pause();
    assert(dismissed.length === 1 && dismissed[0].source === 'tv-alerts' && dismissed[0].replace === sent[0].replace,
        'POST dismiss removes the scene after hold + 1 s');
    s1.stop();

    // Bottom bar: same event, other lane and the approved opaque look.
    configStore.football.goalLayout = 'bottom';
    var s2 = make(); s2.start(); sent = []; dismissed = []; await pause();
    await goal(s2); await pause();
    assert(sent.length === 1 && sent[0].lane === 'bar' && sent[0].scene.area.anchor === 'bc', 'bottom layout uses the bar lane');
    assert(sent[0].scene.opacity === 92, 'bottom bar keeps the approved opacity');
    s2.stop();

    // A hub that refuses the scene gets the normal banner instead: the alert is never lost.
    answers = [{ code: 400, body: { error: 'scene refused: bad element' } }];
    configStore.football.goalLayout = 'corner';
    var s3 = make(); s3.start(); sent = []; dismissed = []; await pause();
    await goal(s3); await pause();
    assert(sent.length >= 1 && !!sent[0].scene, 'the scene is attempted first');
    advance(1100); await pause();
    var fallback = sent.filter(function (x) { return !x.scene; });
    assert(fallback.length === 1, 'a refused scene is followed by a normal notification');
    assert(fallback[0].lane === undefined && fallback[0].replace === undefined, 'the fallback has no scene or lane');
    assert(fallback[0].message === sent[0].message && fallback[0].category === 'goal', 'the fallback keeps the message and category');
    assert(dismissed.length === 0, 'a refused scene is not dismissed');
    s3.stop();

    // An old hub never sees a scene, even when the Shard has a layout saved.
    features = ['image2', 'highlight'];
    var s4 = make(); s4.start(); sent = []; dismissed = []; await pause();
    await goal(s4); await pause();
    assert(sent.length === 1 && !sent[0].scene && !sent[0].image3, 'an old hub receives today\'s plain banner');
    s4.stop();

    // stop() cancels a pending dismissal.
    features = ['image2', 'highlight', 'scene', 'show', 'dismiss'];
    var s5 = make(); s5.start(); sent = []; dismissed = []; await pause();
    await goal(s5); await pause();
    s5.stop();
    advance(20000); await pause();
    assert(dismissed.length === 0, 'stop() cancels a scene dismissal timer');

    // Mode 'ticker' chosen: the goal goes out as a ticker, never as its own scene.
    var plainBody = apiBody;
    apiBody = function () { var b = plainBody(); b.enums.mode.push('ticker'); return b; };
    configStore.football.mode = 'ticker';
    ['corner', 'bottom'].forEach(function () {});
    var s6 = make(); s6.start(); sent = []; await pause();
    await goal(s6); await pause();
    assert(sent.length === 1 && sent[0].mode === 'ticker' && !sent[0].scene && !sent[0].lane, 'ticker mode: the goal is a ticker, without scene');
    s6.stop();

    console.log('ALL GOOD');
    Date.now = realNow;
    process.exit(0);
})().catch(function (e) { console.log(e.message); Date.now = realNow; process.exit(1); });
