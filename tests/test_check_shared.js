'use strict';
// Regression for tools/check-shared.js: every shared/*.js and shared/*.css copied into a Shard's
// build staging must be byte-identical to the single source in shared/. The check must pass on a
// clean copy and fail (with the offending file named) as soon as one copy is missing or edited.
var fs = require('fs'), path = require('path'), os = require('os'), assert = require('assert');
var check = require('../tools/check-shared.js');

function copyShared(dstRoot) {
  fs.mkdirSync(path.join(dstRoot, 'shared'), { recursive: true });
  check.sharedFiles().forEach(function (f) {
    fs.copyFileSync(path.join(check.root, 'shared', f), path.join(dstRoot, 'shared', f));
  });
}

var tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'check-shared-'));
try {
  copyShared(tmp);

  var ok = check.checkShard('desporto', tmp);
  assert.strictEqual(ok.ok, true, 'a clean copy passes: ' + ok.problems.join('; '));
  assert.strictEqual(ok.files, check.sharedFiles().length, 'every shared file is checked');
  assert.ok(ok.files >= 4, 'core, scenes and the two panel fragments are checked');
  console.log('ok - a clean staging copy passes');

  fs.appendFileSync(path.join(tmp, 'shared', 'core.js'), '\n// drift\n');
  var bad = check.checkShard('desporto', tmp);
  assert.strictEqual(bad.ok, false, 'a diverging copy fails');
  assert.ok(bad.problems.join(' ').indexOf('core.js') >= 0, 'the diverging file is named');
  console.log('ok - a diverging shared copy fails and is named');

  fs.copyFileSync(path.join(check.root, 'shared', 'core.js'), path.join(tmp, 'shared', 'core.js'));
  fs.unlinkSync(path.join(tmp, 'shared', 'scenes.js'));
  var missing = check.checkShard('desporto', tmp);
  assert.strictEqual(missing.ok, false, 'a missing copy fails');
  assert.ok(missing.problems.join(' ').indexOf('scenes.js') >= 0, 'the missing file is named');
  console.log('ok - a missing shared copy fails and is named');

  console.log('ALL GOOD');
  process.exit(0);
} catch (e) {
  console.error(e.stack || e.message);
  process.exit(1);
} finally {
  try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) { /* ignore */ }
}
