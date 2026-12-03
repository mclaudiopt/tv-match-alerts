'use strict';
// 0.5.57, point 4: a fresh install has civil protection OFF; an installation that already saved
// its `civ` block keeps exactly what it had, including the old implicit "on" without the field.
var factory = require('../index.js');
function shardWith(store) {
  return factory({ config: { get: function () { return store; }, set: function () {} } });
}
function state(shard) {
  return new Promise(function (resolve) {
    var res = { writeHead: function () {}, end: function (p) { resolve(JSON.parse(p)); } };
    shard.route({ method: 'GET' }, res, 'state');
  });
}
function assert(ok, msg) { if (!ok) { throw new Error('FAILED: ' + msg); } console.log('ok - ' + msg); }

(async function () {
  var fresh = await state(shardWith({}));
  assert(fresh.config.civ.enabled === false, 'a fresh install has civil protection off');

  var keptOn = await state(shardWith({ civ: { enabled: true, district: 'LRA' } }));
  assert(keptOn.config.civ.enabled === true, 'an existing installation with it on keeps it on');

  var keptOff = await state(shardWith({ civ: { enabled: false, district: 'LRA' } }));
  assert(keptOff.config.civ.enabled === false, 'an existing installation with it off keeps it off');

  var legacy = await state(shardWith({ civ: { district: 'LRA' } }));
  assert(legacy.config.civ.enabled === true, 'an old saved civ block without the field keeps the old implicit on');

  console.log('ALL GOOD');
  process.exit(0);
})().catch(function (e) { console.log(e.message); process.exit(1); });
