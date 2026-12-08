'use strict';
// (A) The Emergency tab no longer offers "Breaking news (RSS)" or "Keywords". An old config that
// still carries civ.news / civ.keywords migrates without error and the fields are ignored: they
// never reach the running config, and saving them again stores nothing. IPMA/ANEPC stay intact.
var factory = require('../index.js');
function shardWith(store, onSet) {
  return factory({ config: {
    get: function () { return store; },
    set: function (s) { store = s; if (onSet) { onSet(s); } }
  } });
}
function state(shard) {
  return new Promise(function (resolve) {
    var res = { writeHead: function () {}, end: function (p) { resolve(JSON.parse(p)); } };
    shard.route({ method: 'GET' }, res, 'state');
  });
}
function post(shard, sub, body) {
  return new Promise(function (resolve) {
    var res = { writeHead: function () {}, end: function (p) { resolve(p ? JSON.parse(p) : null); } };
    var req = { method: 'POST', on: function (e, f) {
      if (e === 'data') { this._d = f; }
      if (e === 'end') { var self = this; setImmediate(function () { self._d(JSON.stringify(body)); f(); }); }
    }, destroy: function () {} };
    shard.route(req, res, sub);
  });
}
function assert(ok, msg) { if (!ok) { throw new Error('FAILED: ' + msg); } console.log('ok - ' + msg); }

(async function () {
  // 1. An old saved civ block with news/keywords still loads, but those fields are dropped.
  var store = { modules: { sport: false, weather: false, news: false }, lang: 'pt',
    civ: { enabled: true, district: 'LRA', levels: { yellow: false, orange: true, red: true },
      anepc: true, news: true, keywords: 'inc\u00EAndio,INEM', interval: 10 } };
  var s = await state(shardWith(store));
  assert(s.config.civ.news === undefined, 'old civ.news is ignored (not carried into config)');
  assert(s.config.civ.keywords === undefined, 'old civ.keywords is ignored');
  assert(s.config.civ.anepc === true, 'ANEPC is still read');
  assert(s.config.civ.enabled === true, 'civil protection stays on');

  // 2. A fresh install has no news/keywords either.
  var fresh = await state(shardWith({}));
  assert(fresh.config.civ.news === undefined && fresh.config.civ.keywords === undefined,
    'a fresh civ config has no news/keywords fields');

  // 3. Saving news/keywords again is accepted (no error) and stores nothing.
  var saved = null, store2 = { modules: { sport: false, weather: false, news: false }, lang: 'en' };
  var shard2 = shardWith(store2, function (s) { saved = s; });
  var r = await post(shard2, 'config', { civ: { enabled: true, news: true, keywords: 'x' } });
  assert(r && !r.error, 'saving news/keywords is accepted without error');
  assert(saved && saved.civ && saved.civ.news === undefined && saved.civ.keywords === undefined,
    'news/keywords are not stored');

  console.log('ALL GOOD');
  process.exit(0);
})().catch(function (e) { console.error(e.stack); process.exit(1); });
