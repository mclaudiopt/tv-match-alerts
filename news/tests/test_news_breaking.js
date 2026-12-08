'use strict';
// Breaking news (news.breaking). A headline is breaking when it carries a strong word (a) or when
// the same story also appears in another feed within 20 minutes (b). Each breaking story is sent
// once, at most three break per hour (the rest go out as normal news), and only word-based breaking
// counts with a single feed. The scene draws a red "ULTIMA HORA"/"BREAKING" label instead of the
// source name (or to the left of the age when the feed has a logo).
var assert = require('assert');
var https = require('https'), http = require('http');
var relevance = require('../relevance');
var news = require('../newsscene');
var scenes = require('../../shared/scenes');
var logos = require('../logos');
var factory = require('../index.js');

// ---- 1) the pure helpers ----------------------------------------------------------------------
assert.strictEqual(relevance.strongWord('Sismo de magnitude 5'), 'sismo', 'sismo is strong');
assert.strictEqual(relevance.strongWord('Terramoto no Chile'), 'terramoto', 'terramoto is strong');
assert.strictEqual(relevance.strongWord('Morreu o ator'), 'morreu', 'morreu is strong');
assert.strictEqual(relevance.strongWord('Homem morre em acidente'), 'morre ', 'morre (present) is strong');
assert.strictEqual(relevance.strongWord('\u00DAltima hora: resultado'), 'ultima hora', 'ultima hora is strong');
assert.strictEqual(relevance.strongWord('Estado de emerg\u00EAncia decretado'), 'estado de emergencia', 'estado de emergencia is strong');
assert.strictEqual(relevance.strongWord('Inc\u00EAndio de grande dimens\u00E3o'), 'incendio de grande', 'incendio de grande is strong');
assert.strictEqual(relevance.strongWord('Uma not\u00EDcia normal'), '', 'a normal headline has no strong word');

var toks = relevance.tokens('Governo anuncia novas medidas para as fam\u00EDlias');
assert.deepStrictEqual(toks, ['governo', 'anuncia', 'novas', 'medidas', 'familias'], 'tokens drop stopwords and short words');
assert.strictEqual(relevance.similar(
    ['governo', 'anuncia', 'novas', 'medidas', 'familias'],
    ['governo', 'anuncia', 'pacote', 'medidas', 'familias']), true, '4 shared words are similar');
assert.strictEqual(relevance.similar(['sismo', 'lisboa'], ['atentado', 'paris']), false, 'no shared words are not similar');

var now = Date.now();
assert.strictEqual(relevance.isBreaking({ feedId: 'a', title: 'Sismo em Lisboa' }, [], now).reason, 'word', 'a strong word is breaking');
assert.strictEqual(relevance.isBreaking({ feedId: 'a', title: 'Not\u00EDcia normal' }, [], now).breaking, false, 'a normal headline is not breaking');
var recent = [{ feedId: 'b', tokens: ['governo', 'anuncia', 'medidas', 'familias'], at: now }];
assert.strictEqual(relevance.isBreaking({ feedId: 'a', title: 'Governo anuncia novas medidas' }, recent, now).reason, 'confirm', 'the same story in another feed is breaking');
assert.strictEqual(relevance.isBreaking({ feedId: 'a', title: 'Governo anuncia novas medidas' },
    [{ feedId: 'a', tokens: ['governo', 'anuncia', 'medidas', 'familias'], at: now }], now).breaking, false, 'the same feed never confirms');
assert.strictEqual(relevance.isBreaking({ feedId: 'a', title: 'Governo anuncia novas medidas' },
    [{ feedId: 'b', tokens: ['governo', 'anuncia', 'medidas', 'familias'], at: now - 30 * 60000 }], now).breaking, false, 'a match older than 20 minutes is not breaking');

// ---- 2) the scene label -----------------------------------------------------------------------
function redBox(sc) { return sc.els.filter(function (e) { return e.t === 'box' && e.c === 'e0283c'; }); }
function labelText(sc, s) { return sc.els.filter(function (e) { return e.t === 'text' && e.v === s; }); }

var rn = news.build({ title: 'Sismo de magnitude 5', source: 'Publico (PT)', at: Date.now(), breaking: true }, { hold: 10, key: 'publico', lang: 'pt' });
assert(rn.ok, rn.error);
assert(scenes.validate(rn.body.scene).ok, 'a breaking scene without a logo passes the checker');
assert.strictEqual(redBox(rn.body.scene).length, 1, 'one red label box');
assert.strictEqual(labelText(rn.body.scene, 'ULTIMA HORA').length, 1, 'the PT label reads ULTIMA HORA');
assert(!rn.body.scene.els.some(function (e) { return e.t === 'text' && e.v === 'Publico (PT)'; }), 'the label replaces the source name');
assert(rn.bytes <= scenes.LIMITS.bytes && rn.elements <= scenes.LIMITS.elements, 'within the limits without a logo');

var rl = news.build({ title: 'Sismo de magnitude 5', source: 'RTP Noticias (PT)', at: Date.now(), logo: logos.logoUrl('rtp'), logoRatio: logos.logoRatio('rtp'), breaking: true }, { hold: 10, key: 'rtp', lang: 'pt' });
assert(rl.ok, rl.error);
assert(scenes.validate(rl.body.scene).ok, 'a breaking scene with a logo passes the checker');
assert.strictEqual(redBox(rl.body.scene).length, 1, 'the red label is drawn with a logo too');
assert.strictEqual(labelText(rl.body.scene, 'ULTIMA HORA').length, 1, 'the label is next to the logo line');
assert.strictEqual(rl.body.scene.els.filter(function (e) { return e.t === 'img'; }).length, 1, 'the logo is still drawn');
assert(rl.bytes <= scenes.LIMITS.bytes && rl.elements <= scenes.LIMITS.elements, 'within the limits with a logo');

var re = news.build({ title: 'Breaking story', source: 'BBC World (EN)', at: Date.now(), breaking: true }, { hold: 10, key: 'bbc', lang: 'en' });
assert.strictEqual(labelText(re.body.scene, 'BREAKING').length, 1, 'the EN label reads BREAKING');

// Without breaking the scene is exactly the old one (no label, no extra elements).
var rplain = news.build({ title: 'Uma manchete', source: 'Publico (PT)', at: Date.now() }, { hold: 10, key: 'publico', lang: 'pt' });
assert.strictEqual(redBox(rplain.body.scene).length, 0, 'no label without breaking');

// ---- 3) sending ------------------------------------------------------------------------------
function emitter() {
    var h = {};
    return { on: function (e, f) { (h[e] = h[e] || []).push(f); return this; },
        emit: function (e, a) { (h[e] || []).forEach(function (f) { f(a); }); },
        setEncoding: function () {}, resume: function () {}, destroy: function () {}, statusCode: 200 };
}
function respond(cb, code, text) {
    var r = emitter(); r.statusCode = code;
    setImmediate(function () { r.emit('data', text); r.emit('end'); });
    cb(r); return r;
}
function rss(titles) {
    var items = titles.map(function (t, i) {
        return '<item><title>' + t + '</title><link>https://x.test/' + encodeURIComponent(t) + i + '</link><pubDate>' + new Date().toUTCString() + '</pubDate></item>';
    }).join('');
    return '<?xml version="1.0"?><rss><channel>' + items + '</channel></rss>';
}
var FEEDS = {};     // host -> xml (single-batch scenarios)
var BATCHES = {};   // host -> array of xml (multi-poll scenarios)
https.get = function (opt, cb) {
    var xml = '';
    if (BATCHES[opt.host]) { xml = BATCHES[opt.host].shift() || ''; }
    else { xml = FEEDS[opt.host] || ''; }
    return respond(cb, xml ? 200 : 500, xml);
};
http.get = function (opt, cb) {
    if (opt.host === '127.0.0.1' && /notification-center/.test(opt.path)) {
        return respond(cb, 200, JSON.stringify({ enums: { sound: ['soft'], mode: ['banner', 'full', 'overlay', 'glass'] } }));
    }
    return respond(cb, 500, '');
};
var sent = [];
http.request = function (opt, cb) {
    var rq = emitter(), body = '';
    rq.write = function (d) { body += d; };
    rq.end = function () { sent.push(JSON.parse(body)); if (cb) { cb(emitter()); } };
    return rq;
};
var afterReplies = require('./after_replies');
function wait(ms) { return afterReplies(ms || 900); }
function post(sh, sub, body) {
    return new Promise(function (resolve) {
        var res = { writeHead: function () {}, end: function (p) { resolve(p ? JSON.parse(p) : null); } };
        var req = { method: 'POST', on: function (e, f) {
            if (e === 'data') { this._d = f; }
            if (e === 'end') { var self = this; setImmediate(function () { self._d(JSON.stringify(body)); f(); }); }
        }, destroy: function () {} };
        sh.route(req, res, sub);
    });
}
function makeShard(feeds) {
    var st = { modules: { weather: false, news: true }, lang: 'pt',
        news: { feeds: feeds, interval: 60, count: 3, seconds: 8, sound: false, mode: 'banner', volume: 50 },
        civ: { enabled: false } };
    return factory({ config: { get: function () { return st; }, set: function (s) { st = s; } } });
}
async function pollOnce(sh, manual) {
    sent = [];
    await post(sh, 'poll', { module: 'news', manual: !!manual }); await wait(manual ? 900 : 4200);
    return sent;
}

(async function () {
    // (a) a strong word is breaking.
    FEEDS = { 'feeds.feedburner.com': rss(['Sismo de magnitude 5 sentido em Lisboa']) };
    BATCHES = {};
    var sh1 = makeShard(['publico']); sh1.start(); await wait(120);
    var w = await pollOnce(sh1, true);
    assert(w.length === 1 && w[0].level === 'alert' && w[0].priority === 'high', 'a strong word is sent alert/high');
    sh1.stop();

    // (b) two feeds with the same story: breaking once.
    FEEDS = {
        'feeds.feedburner.com': rss(['Governo anuncia novas medidas para apoiar as familias portuguesas']),
        'www.rtp.pt': rss(['Governo anuncia pacote de medidas para apoiar as familias'])
    };
    var sh2 = makeShard(['publico', 'rtp']); sh2.start(); await wait(120);
    var c = await pollOnce(sh2, true);
    assert(c.length === 1, 'two similar feeds produce one breaking banner, not two');
    assert(c[0].level === 'alert' && c[0].priority === 'high', 'the confirmed story is alert/high');
    sh2.stop();

    // A single feed with no strong word is never breaking.
    FEEDS = { 'feeds.feedburner.com': rss(['Governo anuncia novas medidas de apoio']) };
    var sh3 = makeShard(['publico']); sh3.start(); await wait(120);
    var s = await pollOnce(sh3, true);
    assert(s.length === 1 && s[0].level === 'info' && !s[0].priority, 'a normal single-feed headline is not breaking');
    sh3.stop();

    // At most three breaking per hour: four breaking stories -> three high, one normal.
    FEEDS = {};
    BATCHES = {
        'feeds.feedburner.com': [rss(['Noticia normal um', 'Noticia normal dois']), rss(['Sismo de magnitude 5', 'Explosao em fabrica'])],
        'www.rtp.pt': [rss(['Outra noticia normal', 'Mais uma noticia']), rss(['Atentado no centro', 'Tiroteio numa escola'])]
    };
    var sh4 = makeShard(['publico', 'rtp']); sh4.start(); await wait(120);
    await pollOnce(sh4, false);   // baseline
    var l = await pollOnce(sh4, false);
    assert(l.filter(function (n) { return n.priority === 'high'; }).length === 3, 'three of four breaking stories are high priority');
    assert(l.filter(function (n) { return !n.priority; }).length === 1, 'the fourth breaking story goes out as normal news');
    sh4.stop();

    console.log('\nALL GOOD');
    process.exit(0);
})().catch(function (e) { console.error(e.stack || e.message); process.exit(1); });
