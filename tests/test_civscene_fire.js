'use strict';
// The fire occurrence (the Fogos.pt source, head 'Fogos.pt') is now drawn exactly like a red warning:
// the plain red plate (COL.red), the normal height, the normal cards and the same slide in/out
// animation. There are no flames and no taller area any more. The IPMA yellow/orange/red and the
// other warn notices keep the old look.
var civscene = require('../civscene');
function assert(ok, msg) { if (!ok) { throw new Error('FAILED: ' + msg); } console.log('ok - ' + msg); }
var LONG = 'Incendio - Monte Ficticio - Leiria Pousos Barreira e Cortes de Leiria em resolucao com muito fumo e meios no terreno';
var TXT = 'Concelho de Teste - em resolucao.', WHERE = 'Fogos.pt - Leiria';

var fire = civscene.build({ level: 'warn', head: 'Fogos.pt', title: LONG, text: TXT, where: WHERE }, { hold: 10, key: 'test-fire' });
assert(fire.ok, 'fire scene builds (' + (fire.error || '') + ')');
assert(fire.body && fire.body.lane === 'corner', 'fire scene is a corner scene');
assert(fire.elements <= 40 && fire.bytes <= 4096, 'fire scene within limits (' + fire.elements + ' elements, ' + fire.bytes + ' bytes)');
var fels = fire.body.scene.els;
assert(fire.body.scene.area.h === 330, 'fire scene has the normal height, no room for flames (' + fire.body.scene.area.h + ')');
assert(fels[0].c === '8f1a22' && fels[0].c2 === 'c93c3c', 'fire plate is the red palette, like a red warning');
assert(!fels.some(function (e) { return e.anim && e.anim.t === 'bounce'; }), 'the fire scene has no flame animation');
var animated = fels.filter(function (e) { return e.anim; }).length;
assert(animated === fels.length && animated <= 12, 'every element slides, within the animated limit (' + animated + ')');
assert(fels.every(function (e) { return e.anim && e.anim.t === 'slide' && e.anim.from === 'r' && e.anim.out === true; }), 'every element slides in and out like the other warnings');
var texts = fels.filter(function (e) { return e.t === 'text'; });
assert(texts.some(function (e) { return /Incendio/.test(e.v); }), 'the headline text is still present');
assert(texts.some(function (e) { return e.c === 'ffffff'; }), 'title text stays white for contrast');
assert(texts.some(function (e) { return e.c === 'e8eef8'; }), 'the secondary text uses the normal dim colour');

// A fire occurrence is exactly the scene a red warning would produce (same head, only the level differs).
var asRed = civscene.build({ level: 'red', head: 'Fogos.pt', title: LONG, text: TXT, where: WHERE }, { hold: 10, key: 'test-fire' });
assert(JSON.stringify(fire.body.scene) === JSON.stringify(asRed.body.scene), 'the fire scene is exactly a red warning scene');

// A non-fire warn (Alerta Portugal / ANEPC) keeps the blue plate and no flames.
var warn = civscene.build({ level: 'warn', head: 'Alerta Portugal', title: LONG, text: 'Em vigilancia', where: 'Alerta Portugal - Leiria' }, { hold: 10, key: 'x' });
assert(warn.ok && warn.body.scene.els[0].c === '1f3f9a', 'a non-fire warn keeps the blue plate');
assert(warn.body.scene.area.h === 330 && warn.elements === 9, 'a non-fire warn has no flames (' + warn.elements + ' elements)');
// The IPMA yellow/orange/red stay as they were.
['red', 'orange', 'yellow'].forEach(function (lv) {
    var col = { red: '8f1a22', orange: '9a4608', yellow: '7d6200' }[lv];
    var r = civscene.build({ level: lv, head: 'Alerta Portugal', title: LONG, text: 'x', where: 'IPMA' }, { hold: 10, key: 'x' });
    assert(r.ok && r.body.scene.els[0].c === col, lv + ' keeps its plate colour');
    assert(r.body.scene.area.h === 330 && r.elements <= 12, lv + ' stays as it was (no flames)');
});
console.log('ALL GOOD');
