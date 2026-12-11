'use strict';
// =============================================================================
// shared/scenes.js - the base scene builder (part of the shared library).
//
// WHAT THIS IS
//   A strict, dependency-free validator + builder for the Notification Center
//   scene format (version 1). It turns a plain "match view" object (two sides,
//   a centre text, a label and its colour) into a validated notify fragment:
//   { ok:true, body:{scene,lane,replace,ttl,image,image2,image3}, bytes, elements }
//   or { ok:false, error }. The hub only checks and draws; this file owns the
//   size/colour/element limits so a bad scene is caught before it is sent.
//
//   It holds no state and sends nothing, so it is safe to copy into any Shard
//   that wants to draw a scene. It stores no logos or trademarks: the crests
//   are runtime image URLs the caller provides.
//
// HOW TO COPY IT INTO ANOTHER SHARD
//   1. Copy this file into your Shard (e.g. shared/scenes.js).
//   2. Build a "view" (see build() below) from your own event and call:
//        var s = scenes.build(view, { layout: 'corner' | 'bottom', hold: 12, key: 'my-key' });
//      Use s.body inside the notify payload you send through shared/core.js.
//
// This file is the single source of truth for the scene builder; the Shard
// keeps a tiny compatibility shim at scenes.js so old require('./scenes')
// calls keep resolving (see the shim's own comment).
// =============================================================================
//
// The Shard owns the subject (what a goal is, the words, the colours, the
// event clock and the layout); the Notification Center only checks and draws
// the scene. Input is a "match view" (see build()); output is the scene part
// of a notify body. ES5, no dependencies.
var LIMITS = { bytes: 4096, elements: 40, images: 3, animated: 12, text: 64, w: 1920, h: 1080 };
var ANCHORS = ['tl', 'tr', 'bl', 'br', 'bc', 'tc', 'cc'];
var SRCS = ['image', 'image2', 'image3'];
var COLOR = {
    cell: '0c1226', white: 'ffffff', paper: 'f2f4f8', foot: 'd9dee8', line: '4a78c8',
    accent: 'c8102e', home: '283652', away: '4a78c8'
};
var HOLD_DEFAULT = 12;   // the scene stays HOLD seconds; the event line goes at HOLD-2 seconds

function isInt(v, lo, hi) { return typeof v === 'number' && v % 1 === 0 && v >= lo && v <= hi; }
function isNum(v, lo, hi) { return typeof v === 'number' && v === v && v >= lo && v <= hi; }
function isHex(v) { return typeof v === 'string' && /^[0-9a-fA-F]{6}$/.test(v); }
function isObj(v) { return v !== null && typeof v === 'object' && !Array.isArray(v); }
function only(o, keys) {
    var k;
    for (k in o) { if (Object.prototype.hasOwnProperty.call(o, k) && keys.indexOf(k) < 0) { return k; } }
    return '';
}
function text(v, n, dflt) {
    var s = String(v === undefined || v === null ? '' : v).replace(/[\x00-\x1f\x7f]/g, ' ').replace(/\s+/g, ' ').trim();
    return s ? s.slice(0, n) : (dflt || '-');
}
function url(v) { var s = String(v === undefined || v === null ? '' : v); return /^https?:\/\//.test(s) && s.length <= 290 ? s : ''; }
function colour(v, dflt) { var s = String(v === undefined || v === null ? '' : v).replace(/^#/, '').toLowerCase(); return /^[0-9a-f]{6}$/.test(s) ? s : dflt; }
function keyOf(v) { return 'm-' + (text(v, 38, 'match').replace(/[^A-Za-z0-9:_-]/g, '') || 'match'); }
function bright(c) {
    var n = parseInt(c, 16);
    return 0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255) > 150;
}
function scaler(size) { var k = size === 's' ? 0.8 : (size === 'l' ? 1.3 : 1); return function (v) { return Math.round(v * k); }; }
// Undefined properties are absent: the hub refuses unknown or invalid keys, it does not correct them.
function add(els, el) {
    if (el.pulse === undefined) { delete el.pulse; }
    if (el.until === undefined) { delete el.until; }
    if (el.anim === undefined) { delete el.anim; }
    els.push(el);
}
function crest(els, have, src, c, x, y, s, anim) {
    if (have) { add(els, { t: 'img', x: x, y: y, w: s, h: s, src: src, anim: anim }); }
    else { add(els, { t: 'box', x: x, y: y, w: s, h: s, c: c }); }
}
function pulse(ev, side, n) { return ev && ev.side === side ? { c: ev.colour, p: 2, n: n } : undefined; }

// The view of the event, made only from matchView(): all values are clamped to the hub's limits.
function sceneData(view) {
    view = view || {};
    var l = view.left || {}, r = view.right || {}, comp = view.competition || {};
    var scorer = view.highlight === 'left' ? 'home' : (view.highlight === 'right' ? 'away' : '');
    return {
        home: text(l.short || l.name, 4), away: text(r.short || r.name, 4),
        homeName: text(l.name, 20), awayName: text(r.name, 20),
        homeScore: text(l.value, 3, '0'), awayScore: text(r.value, 3, '0'),
        homeColour: colour(l.color, COLOR.home), awayColour: colour(r.color, COLOR.away),
        images: { image: url(l.logo), image2: url(r.logo), image3: url(comp.logo) },
        clock: text(view.center, 8, '0\''),
        // Match statistics from the provider (shots, fouls, possession) - only for bottom bar
        stats: {
            home: { shots: l.shots, fouls: l.fouls, possession: l.possession },
            away: { shots: r.shots, fouls: r.fouls, possession: r.possession }
        },
        // Only a goal (ours or against) gets the approved goal effects; a disallowed goal or a
        // card is still written on the scene, but without the crest pop and score bounce.
        ev: view.label ? { label: text(view.label, 32), colour: colour(view.labelColor, '1b6dd8'), side: scorer,
            fx: view.kind === 'goal' || view.kind === 'against' } : null
    };
}
function timing(o) {
    var hold = isInt(o.hold, 3, 3600) ? o.hold : HOLD_DEFAULT;
    var until = hold > 2 ? hold - 2 : undefined;             // the event line lives until 2 s before the end
    return { hold: hold, until: until, n: until ? Math.min(8, until) : 8 };
}
var POP = { t: 'pop', at: 0.15, d: 0.7, n: 2, amp: 1.25, lift: 4 };
var BOUNCE = { t: 'bounce', at: 0.3, d: 0.5, n: 2, amp: 14 };
function slide(dist, until) {
    var a = { t: 'slide', from: 'l', d: 0.35, dist: dist };
    if (until && until >= 0.7 + 0.15) { a.out = true; }
    return a;
}

// Type size for a name in a box: the normal size while it fits, then smaller down to min (about 0.56 of the size per character).
function nameSize(name, width, size, min) {
    var len = String(name || '').length || 1, fit = Math.floor((width - 8) / (0.56 * len));
    return Math.max(min, Math.min(size, fit));
}

// Scoreboard in a corner, shown for an event: two rows, fixed event clock, club crests, event line.
function corner(m, o, tm, ev) {
    var u = scaler(o.size), anchor = o.anchor, boxW = u(430), rowH = u(92), footH = u(52), eventH = u(56);
    var strip = u(14), logoW = u(96), scoreW = u(96), nameW = boxW - strip - logoW - scoreW;
    var above = anchor.charAt(0) === 'b', off = ev && above ? eventH : 0;
    var h = 2 * rowH + footH + (ev ? eventH : 0), els = [], i, ry, side;
    var footY = off + 2 * rowH, evY = above ? 0 : footY + footH;
    // Full club names, as in the bottom bar; a long one gets a smaller type so it still fits (the hub cuts what does not).
    var names = [m.homeName || m.home, m.awayName || m.away], scores = [m.homeScore, m.awayScore];
    var cols = [m.homeColour, m.awayColour], srcs = ['image', 'image2'];
    var have = [m.images.image, m.images.image2];
    for (i = 0; i < 2; i += 1) {
        ry = off + i * rowH; side = i === 0 ? 'home' : 'away';
        add(els, { t: 'box', x: 0, y: ry, w: strip, h: rowH, c: cols[i], pulse: pulse(ev, side, tm.n) });
        add(els, { t: 'box', x: strip, y: ry, w: logoW, h: rowH, c: COLOR.white });
        add(els, { t: 'box', x: strip + logoW, y: ry, w: nameW, h: rowH, c: COLOR.cell, pulse: pulse(ev, side, tm.n) });
        crest(els, have[i], srcs[i], cols[i], strip + u(6), ry + u(4), u(84),
            ev && ev.fx && ev.side === side ? { t: 'pop', at: 0.15, d: 0.8, n: 3, amp: 1.35, lift: u(6) } : undefined);
        add(els, { t: 'text', x: strip + logoW, y: ry, w: nameW, h: rowH, c: COLOR.white, s: nameSize(names[i], nameW, u(40), u(24)), v: names[i] });
    }
    add(els, { t: 'box', x: boxW - scoreW, y: off, w: scoreW, h: 2 * rowH, c: COLOR.paper });
    for (i = 0; i < 2; i += 1) {
        add(els, { t: 'text', x: boxW - scoreW, y: off + i * rowH, w: scoreW, h: rowH, c: COLOR.cell, s: u(48), v: scores[i] });
        if (ev && ev.fx && ev.side === (i === 0 ? 'home' : 'away')) { els[els.length - 1].anim = BOUNCE; }
    }
    add(els, { t: 'box', x: strip, y: off + rowH - 1, w: boxW - strip, h: 3, c: COLOR.line });
    add(els, { t: 'box', x: 0, y: footY, w: boxW, h: footH, c: COLOR.foot });
    if (m.images.image3) { add(els, { t: 'img', x: u(8), y: footY + u(6), w: u(40), h: u(40), src: 'image3' }); }
    add(els, { t: 'text', x: u(56), y: footY, w: boxW - scoreW - u(56), h: footH, c: COLOR.cell, s: u(34), v: m.clock });
    if (ev) {
        add(els, { t: 'box', x: 0, y: evY, w: boxW, h: eventH, c: ev.colour, until: tm.until });
        add(els, { t: 'text', x: u(8), y: evY, w: boxW - u(16), h: eventH, c: bright(ev.colour) ? COLOR.cell : COLOR.white,
            s: u(30), v: ev.label, until: tm.until, anim: ev.fx ? slide(u(200), tm.until) : undefined });
    }
    return { v: 1, area: { w: boxW, h: h, anchor: anchor }, opacity: o.opacity, hold: tm.hold, els: els };
}

// Bottom bar, the design the user approved on the TV: navy card, event pill and minute on top, crests, names in
// capitals, big score, and up to three match numbers below (only those the provider really gave).
function bar(m, o, tm, ev) {
    var W = 1050, STATS = [['shots', 'REMATES', 36], ['fouls', 'FALTAS', 455], ['possession', 'POSSE', 874]];
    var st = m.stats, row = STATS.filter(function (k) { return given(st.home[k[0]]) && given(st.away[k[0]]); });
    var H = row.length ? 210 : 160;
    var fx = !!(ev && ev.fx && ev.side);
    var els = [{ t: 'box', x: 0, y: 0, w: W, h: H, c: '0b1832', c2: '173560', r: 28 }];
    if (row.length) { els.push({ t: 'box', x: 36, y: 150, w: 978, h: 3, c: '2a4a7a', r: 1 }); }
    if (ev) {
        add(els, { t: 'box', x: 355, y: 12, w: 230, h: 30, c: ev.colour, r: 14, until: tm.until });
        add(els, { t: 'text', x: 359, y: 12, w: 222, h: 30, c: bright(ev.colour) ? COLOR.cell : COLOR.white, s: 20, v: ev.label, until: tm.until });
    }
    add(els, { t: 'text', x: ev ? 595 : 420, y: 12, w: ev ? 120 : 210, h: 30, c: 'b9c8de', s: 24, v: m.clock });
    add(els, { t: 'box', x: 36, y: 53, w: 90, h: 90, c: '3d5a85', r: 28 });
    add(els, { t: 'box', x: 924, y: 53, w: 90, h: 90, c: '3d5a85', r: 28 });
    crest(els, m.images.image, 'image', m.homeColour, 46, 63, 70,
        fx && ev.side === 'home' ? { t: 'pop', at: 0.15, d: 0.8, n: 3, amp: 1.3, lift: 8 } : undefined);
    crest(els, m.images.image2, 'image2', m.awayColour, 934, 63, 70,
        fx && ev.side === 'away' ? { t: 'pop', at: 0.15, d: 0.8, n: 3, amp: 1.3, lift: 8 } : undefined);
    add(els, { t: 'text', x: 140, y: 76, w: 273, h: 45, c: COLOR.white, s: 40, v: String(m.homeName).toUpperCase() });
    add(els, { t: 'text', x: 637, y: 76, w: 273, h: 45, c: COLOR.white, s: 40, v: String(m.awayName).toUpperCase() });
    add(els, { t: 'text', x: 420, y: 48, w: 210, h: 101, c: COLOR.white, s: 77,
        v: m.homeScore + ' : ' + m.awayScore, anim: fx ? BOUNCE : undefined });
    row.forEach(function (k) {
        var unit = k[0] === 'possession' ? '%' : '';
        add(els, { t: 'text', x: k[2], y: 156, w: 140, h: 26, c: COLOR.white, s: 22,
            v: String(st.home[k[0]]).replace('%', '').slice(0, 3) + unit + ' - ' + String(st.away[k[0]]).replace('%', '').slice(0, 3) + unit });
        add(els, { t: 'text', x: k[2], y: 183, w: 140, h: 18, c: 'b9c8de', s: 14, v: k[1] });
    });
    return { v: 1, area: { w: W, h: H, anchor: 'bc' }, opacity: o.opacity, hold: tm.hold, els: els };
}
function given(v) { return v !== undefined && v !== null && v !== ''; }

// Strict checker, same rules as the hub (GET api -> scene). Nothing is corrected or invented.
function animCheck(a, t, e, state) {
    var k, kind = a && a.t;
    if (!isObj(a)) { return 'anim must be an object'; }
    if (kind !== 'pop' && kind !== 'slide' && kind !== 'bounce') { return 'anim.t must be pop, slide or bounce'; }
    if (kind === 'pop' && t === 'text') { return 'pop is not for text'; }
    k = only(a, kind === 'slide' ? ['t', 'd', 'at', 'from', 'dist', 'out'] :
        (kind === 'pop' ? ['t', 'd', 'at', 'n', 'amp', 'lift'] : ['t', 'd', 'at', 'n', 'amp']));
    if (k) { return 'anim.' + k; }
    if (a.lift !== undefined && !isNum(a.lift, 0, 60)) { return 'anim.lift'; }
    if (a.out !== undefined && typeof a.out !== 'boolean') { return 'anim.out'; }
    if (a.d !== undefined && !isNum(a.d, 0.2, 3)) { return 'anim.d'; }
    if (a.at !== undefined && !isNum(a.at, 0, 60)) { return 'anim.at'; }
    if (a.n !== undefined && !isInt(a.n, 1, 5)) { return 'anim.n'; }
    if (a.amp !== undefined && !(kind === 'pop' ? isNum(a.amp, 1.05, 2) : isNum(a.amp, 4, 100))) { return 'anim.amp'; }
    if (a.from !== undefined && ['l', 'r', 't', 'b'].indexOf(a.from) < 0) { return 'anim.from'; }
    if (a.dist !== undefined && !isNum(a.dist, 10, 400)) { return 'anim.dist'; }
    if ((a.d === undefined ? 0.6 : a.d) * (a.n === undefined ? 1 : a.n) > 10) { return 'anim longer than 10 s'; }
    state.animated += 1;
    if (state.animated > LIMITS.animated) { return 'more than ' + LIMITS.animated + ' animated elements'; }
    if (a.out === true && !(typeof e.until === 'number' && e.until >= (a.at === undefined ? 0 : a.at) + 2 * (a.d === undefined ? 0.6 : a.d))) {
        return 'anim.out needs until after the slide in';
    }
    return '';
}
function elementCheck(e, area, state) {
    var k, t;
    if (!isObj(e)) { return 'must be an object'; }
    t = e.t;
    if (t !== 'box' && t !== 'text' && t !== 'img') { return 't must be box, text or img'; }
    k = only(e, t === 'box' ? ['t', 'x', 'y', 'w', 'h', 'c', 'c2', 'r', 'edge', 'until', 'pulse', 'anim'] :
        (t === 'text' ? ['t', 'x', 'y', 'w', 'h', 'c', 's', 'v', 'al', 'until', 'pulse', 'anim'] :
            ['t', 'x', 'y', 'w', 'h', 'src', 'until', 'anim']));
    if (k) { return 'unknown key ' + k; }
    if (!isInt(e.x, 0, LIMITS.w) || !isInt(e.y, 0, LIMITS.h) || !isInt(e.w, 1, LIMITS.w) || !isInt(e.h, 1, LIMITS.h)) { return 'x, y, w, h must be whole pixels'; }
    if (e.x + e.w > area.w || e.y + e.h > area.h) { return 'outside the area'; }
    if (t !== 'img' && !isHex(e.c)) { return 'c must be 6 hex digits'; }
    if (e.c2 !== undefined && !isHex(e.c2)) { return 'c2 must be 6 hex digits'; }
    if (e.edge !== undefined && !isHex(e.edge)) { return 'edge must be 6 hex digits'; }
    if (e.r !== undefined && !isInt(e.r, 0, 60)) { return 'r'; }
    if (e.until !== undefined && !isNum(e.until, 0.5, 3600)) { return 'until'; }
    if (e.anim !== undefined && (k = animCheck(e.anim, t, e, state))) { return k; }
    if (e.pulse !== undefined) {
        if (!isObj(e.pulse)) { return 'pulse must be an object'; }
        if (e.c2 !== undefined || e.r !== undefined || e.edge !== undefined) { return 'pulse is for plain boxes and text'; }
        if ((k = only(e.pulse, ['c', 'p', 'n']))) { return 'unknown key pulse.' + k; }
        if (!isHex(e.pulse.c)) { return 'pulse.c'; }
        if (e.pulse.p !== undefined && !isNum(e.pulse.p, 0.5, 10)) { return 'pulse.p'; }
        if (e.pulse.n !== undefined && !isNum(e.pulse.n, 0.5, 3600)) { return 'pulse.n'; }
    }
    if (t === 'text') {
        if (typeof e.v !== 'string' || e.v.length < 1 || e.v.length > LIMITS.text) { return 'v must be 1-' + LIMITS.text + ' characters'; }
        if (/[\x00-\x1f\x7f]/.test(e.v)) { return 'v has a control character'; }
        if (e.s !== undefined && !isInt(e.s, 8, 120)) { return 's'; }
        if (e.al !== undefined && ['l', 'c', 'r'].indexOf(e.al) < 0) { return 'al'; }
    }
    if (t === 'img') {
        if (SRCS.indexOf(e.src) < 0) { return 'src must be image, image2 or image3'; }
        state.images += 1;
        if (state.images > LIMITS.images) { return 'more than ' + LIMITS.images + ' images'; }
    }
    return '';
}
function validate(scene) {
    var k, i, bytes, area, wide, margin, err, state = { images: 0, animated: 0 };
    if (!isObj(scene)) { return { ok: false, error: 'scene must be an object' }; }
    try { bytes = Buffer.byteLength(JSON.stringify(scene), 'utf8'); } catch (e) { return { ok: false, error: 'not JSON' }; }
    if (bytes > LIMITS.bytes) { return { ok: false, error: 'scene over ' + LIMITS.bytes + ' bytes' }; }
    if ((k = only(scene, ['v', 'area', 'opacity', 'hold', 'els']))) { return { ok: false, error: 'unknown key ' + k }; }
    area = scene.area;
    if (!isObj(area)) { return { ok: false, error: 'scene needs area and els' }; }
    if ((k = only(area, ['w', 'h', 'anchor', 'margin']))) { return { ok: false, error: 'unknown key area.' + k }; }
    if (!isInt(area.w, 1, LIMITS.w) || !isInt(area.h, 1, LIMITS.h)) { return { ok: false, error: 'area.w / area.h' }; }
    if (area.margin !== undefined && !isInt(area.margin, 0, 200)) { return { ok: false, error: 'area.margin' }; }
    if (area.anchor !== undefined && ANCHORS.indexOf(area.anchor) < 0) { return { ok: false, error: 'area.anchor' }; }
    if (scene.v !== undefined && scene.v !== 1) { return { ok: false, error: 'v (format version) must be 1' }; }
    if (scene.opacity !== undefined && !isInt(scene.opacity, 20, 100)) { return { ok: false, error: 'opacity' }; }
    if (scene.hold !== undefined && !isInt(scene.hold, 0, 3600)) { return { ok: false, error: 'hold' }; }
    if (!Array.isArray(scene.els)) { return { ok: false, error: 'scene needs area and els' }; }
    wide = area.anchor === 'bc' || area.anchor === 'tc' || area.anchor === 'cc';
    margin = area.margin === undefined ? 60 : area.margin;
    if ((wide ? area.w : area.w + margin) > LIMITS.w || area.h + (area.anchor === 'cc' ? 0 : margin) > LIMITS.h) {
        return { ok: false, error: 'area outside the screen' };
    }
    if (!scene.els.length) { return { ok: false, error: 'els is empty' }; }
    if (scene.els.length > LIMITS.elements) { return { ok: false, error: 'more than ' + LIMITS.elements + ' elements' }; }
    for (i = 0; i < scene.els.length; i += 1) {
        err = elementCheck(scene.els[i], area, state);
        if (err) { return { ok: false, error: 'els[' + i + ']: ' + err }; }
    }
    return { ok: true, scene: scene, bytes: bytes, elements: scene.els.length };
}

// Builds a validated notify fragment: {ok:true, body:{scene,lane,replace,ttl,image,image2,image3}, bytes, elements}
// or {ok:false,error}. The Shard merges body with message/title/source/category and the sound settings.
function build(view, o) {
    o = o || {};
    var bottom = o.layout === 'bottom';
    var hold = isInt(o.hold, 3, 3600) ? o.hold : HOLD_DEFAULT;
    var tm = timing({ hold: hold });
    var opts = {
        opacity: isInt(o.opacity, 20, 100) ? o.opacity : (bottom ? 92 : 55),
        anchor: bottom ? 'bc' : (ANCHORS.indexOf(o.anchor) >= 0 ? o.anchor : 'tl'),
        size: o.size
    };
    var m = sceneData(view), scene = bottom ? bar(m, opts, tm, m.ev) : corner(m, opts, tm, m.ev);
    var r = validate(scene);
    if (!r.ok) { return { ok: false, error: r.error }; }
    var body = { scene: r.scene, lane: bottom ? 'bar' : 'corner', replace: keyOf(o.key), ttl: hold + 30 };
    if (m.images.image) { body.image = m.images.image; }
    if (m.images.image2) { body.image2 = m.images.image2; }
    if (m.images.image3) { body.image3 = m.images.image3; }
    return { ok: true, body: body, bytes: r.bytes, elements: r.elements, lane: body.lane, hold: hold };
}
module.exports = { build: build, validate: validate, LIMITS: LIMITS };
