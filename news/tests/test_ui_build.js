'use strict';
// News (Shard B): the generated ui.html must have no unresolved {{PANEL_CORE_*}} markers
// and its embedded <script> must parse under node --check (ES5, no runtime).
var fs = require('fs'), path = require('path'), assert = require('assert'), os = require('os'), cp = require('child_process');
var html = fs.readFileSync(path.join(__dirname, '..', 'ui.html'), 'utf8');

// 1. No markers left to substitute.
assert.ok(html.indexOf('{{') < 0, 'no unresolved {{...}} markers remain in the generated ui.html');
assert.ok(html.indexOf('PANEL_CORE') < 0, 'no PANEL_CORE marker text remains');

// 2. The embedded script parses (node --check) once extracted to a temp file.
var m = html.match(/<script>([\s\S]*)<\/script>/);
assert.ok(m, 'exactly one <script> block present');
var js = m[1];
assert.ok(js.indexOf('function fill()') >= 0, 'shard-specific fill present in the script');
assert.ok(js.indexOf('renderFeeds') >= 0, 'news renderer present in the script');
assert.ok(js.indexOf('renderPlaces') >= 0, 'weather renderer present in the script');
var tmp = path.join(os.tmpdir(), 'news-ui-check-' + process.pid + '.js');
fs.writeFileSync(tmp, js, 'utf8');
var res = cp.spawnSync(process.execPath, ['--check', tmp], { encoding: 'utf8' });
try { fs.unlinkSync(tmp); } catch (e) {}
assert.strictEqual(res.status, 0, 'embedded JS passes node --check: ' + (res.stderr || res.stdout || ''));

console.log('ALL GOOD');
