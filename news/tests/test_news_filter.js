'use strict';
// The news filter (news.filter + news.ignore). Accents and case are folded on both sides, the entry
// is matched as a substring (never a regex), an ignored headline is not announced, and the switch
// off announces it again. The config defaults and the applyConfig validation are covered too.
var assert = require('assert');
var https = require('https'), http = require('http');
var relevance = require('../relevance');
var factory = require('../index.js');

function deepEq(a, b) { return JSON.stringify(a) === JSON.stringify(b); }

// ---- 1) folding and the substring match -------------------------------------------------------
function assertFolded(inp, out) { assert.strictEqual(relevance.foldText(inp), out, 'foldText(' + JSON.stringify(inp) + ')'); }
assertFolded('  OPINI\u00C3O  ', 'opiniao');
assertFolded('Cr\u00F3nica Editorial', 'cronica editorial');
assertFolded('Not\u00EDcias das 8h', 'noticias das 8h');
assertFolded('', '');

var ignore = ['resumo', 'opiniao', 'as noticias das'];
assert.strictEqual(relevance.ignored('Resumo do dia', ignore), true, 'a headline with "resumo" is ignored');
assert.strictEqual(relevance.ignored('OPINI\u00C3O: o editor escreve', ignore), true, 'case and accents are folded');
assert.strictEqual(relevance.ignored('As Not\u00EDcias das 8h em resumo', ignore), true, 'folded substring matches');
assert.strictEqual(relevance.ignored('Uma manchete normal', ignore), false, 'an unrelated headline is not ignored');
assert.strictEqual(relevance.ignored('Resumo', []), false, 'an empty list ignores nothing');
assert.strictEqual(relevance.ignored('', ignore), false, 'an empty title ignores nothing');
assert.strictEqual(relevance.ignored('Resumo', ['']), false, 'an empty entry ignores nothing');

// ---- helpers ----------------------------------------------------------------------------------
function makeShard(st) { return factory({ config: { get: function () { return st; }, set: function (s) { st = s; } } }); }
function getState(sh) {
    var out = null;
    sh.route({ method: 'GET', on: function () {} }, { writeHead: function () {}, end: function (p) { out = JSON.parse(p); } }, 'state');
    return out;
}
function postConfig(sh, body) {
    return new Promise(function (resolve) {
        var res = { status: 0, writeHead: function (code) { this.status = code; }, end: function (p) { resolve({ status: this.status, body: p ? JSON.parse(p) : null }); } };
        var req = { method: 'POST', on: function (e, f) {
            if (e === 'data') { this._d = f; }
            if (e === 'end') { var self = this; setImmediate(function () { self._d(JSON.stringify(body)); f(); }); }
        }, destroy: function () {} };
        sh.route(req, res, 'config');
    });
}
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
var afterReplies = require('./after_replies');
function wait(ms) { return afterReplies(ms || 900); }

(async function () {
    // ---- 2) config defaults and validation ----------------------------------------------------
    var store1 = { modules: { weather: false, news: true }, lang: 'en',
        news: { feeds: ['gnewspt'], interval: 30, seconds: 0, count: 1, sound: '', mode: '', volume: 0 },
        civ: { enabled: false } };
    var sh1 = makeShard(store1);
    var st = getState(sh1);
    assert.strictEqual(st.config.news.filter, true, 'the filter is on by default');
    assert.strictEqual(st.config.news.breaking, true, 'breaking is on by default');
    assert.deepStrictEqual(st.config.news.ignore,
        ['as noticias das', 'noticias das', 'resumo', 'opiniao', 'comentario', 'editorial', 'cronica', 'podcast', 'horoscopo', 'agenda'],
        'the default ignore list has the ten folded entries');

    var bad = await postConfig(sh1, { news: { ignore: 'not-a-list' } });
    assert(bad.status === 400 && bad.body && bad.body.error, 'a non-list ignore is refused');
    var ok = await postConfig(sh1, { news: { ignore: ['  Resumo  ', 'OPINIAO', '', 'Resumo'] } });
    assert(ok.status === 200 && ok.body && deepEq(ok.body.config.news.ignore, ['Resumo', 'OPINIAO']), 'entries are trimmed and deduped');
    var long = await postConfig(sh1, { news: { ignore: [new Array(50).join('x')] } });
    assert(long.status === 200 && long.body.config.news.ignore.length === 1 && long.body.config.news.ignore[0].length === 40, 'an entry is capped at 40 characters');
    var many = await postConfig(sh1, { news: { ignore: (function () { var a = [], i; for (i = 0; i < 40; i++) { a.push('palavra' + i); } return a; })() } });
    assert(many.status === 200 && many.body.config.news.ignore.length === 30, 'the list is capped at 30 entries');

    var keep = await postConfig(sh1, { news: { filter: 'yes', breaking: 0 } });
    assert(keep.body.config.news.filter === true && keep.body.config.news.breaking === true, 'non-boolean filter/breaking are ignored');
    var off = await postConfig(sh1, { news: { filter: false, breaking: false } });
    assert(off.body.config.news.filter === false && off.body.config.news.breaking === false, 'the booleans are stored');

    // ---- 3) filter on/off over a feed ---------------------------------------------------------
    var TITLE = 'Resumo do dia em tres pontos';
    function xml() {
        return '<?xml version="1.0"?><rss><channel><item><title>' + TITLE + '</title>' +
            '<link>https://publico.pt/resumo-1</link><pubDate>' + new Date().toUTCString() + '</pubDate></item></channel></rss>';
    }
    https.get = function (opt, cb) { return respond(cb, opt.host === 'feeds.feedburner.com' ? 200 : 500, opt.host === 'feeds.feedburner.com' ? xml() : ''); };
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
    function makeFeedStore(filter) {
        return { modules: { weather: false, news: true }, lang: 'pt',
            news: { feeds: ['publico'], interval: 60, count: 3, seconds: 8, sound: false, mode: 'banner', volume: 50, filter: filter },
            civ: { enabled: false } };
    }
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
    async function poll(filter) {
        var st = makeFeedStore(filter);
        var sh = factory({ config: { get: function () { return st; }, set: function (s) { st = s; } } });
        sh.start(); await wait(120);
        sent = [];
        await post(sh, 'poll', { module: 'news', manual: true }); await wait(900);
        sh.stop();
        return sent;
    }

    var on = await poll(true);
    assert(on.length === 1, 'with the filter on the manual poll still shows one banner (the fallback)');
    assert(on[0].message.indexOf('Resumo do dia') < 0, 'the ignored headline is not announced');
    assert(on[0].message.indexOf('Teste') >= 0, 'the manual fallback test headline is shown instead');

    var offSent = await poll(false);
    assert(offSent.length === 1, 'with the filter off the manual poll shows one banner');
    assert(offSent[0].message.indexOf('Resumo do dia') >= 0, 'the headline is announced when the filter is off');
    assert(offSent[0].level === 'info' && !offSent[0].priority, 'a normal headline stays info, not high priority');

    console.log('\nALL GOOD');
    process.exit(0);
})().catch(function (e) { console.error(e.stack || e.message); process.exit(1); });
