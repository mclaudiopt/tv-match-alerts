'use strict';
// tools/check-shared.js - the shared library is one source of truth (shared/) copied into every
// Shard at build time. This checks that the copies sitting in each Shard's build staging are
// byte-identical to shared/: run by build.ps1 before packing and by the tests. Fails when a
// shared/*.js or shared/*.css file is missing from a staging folder or has drifted from the source.
//
// Usage:
//   node tools/check-shared.js                 # both Shards
//   node tools/check-shared.js desporto news   # a subset
//
// As a module it exposes checkShard(name[, stageDir]) so tests can point at a temporary staging.
var fs = require('fs'), path = require('path'), crypto = require('crypto');
var root = path.join(__dirname, '..');
var SHARDS = { desporto: path.join('build', 'stage-desporto'), news: path.join('build', 'stage-news') };

// Every shared/*.js and shared/*.css is part of the library the build copies into the staging.
function sharedFiles() {
    return fs.readdirSync(path.join(root, 'shared')).filter(function (f) {
        return /\.(js|css)$/.test(f);
    }).sort();
}
function sha256(file) {
    return crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
}
// Checks one staging folder (defaults to the Shard's build/stage-*). Returns {ok, files, problems}.
function checkShard(name, stageDir) {
    var dir = stageDir || path.join(root, SHARDS[name]);
    var files = sharedFiles(), problems = [], i, rel, src, dst;
    for (i = 0; i < files.length; i++) {
        rel = path.join('shared', files[i]);
        src = path.join(root, 'shared', files[i]);
        dst = path.join(dir, rel);
        if (!fs.existsSync(dst)) { problems.push(rel + ': missing in ' + dir); continue; }
        if (sha256(src) !== sha256(dst)) { problems.push(rel + ': differs from shared/' + files[i]); }
    }
    return { ok: !problems.length, files: files.length, dir: dir, problems: problems };
}

module.exports = { sharedFiles: sharedFiles, checkShard: checkShard, SHARDS: SHARDS, root: root };

if (require.main === module) {
    var names = process.argv.slice(2);
    if (!names.length) { names = Object.keys(SHARDS); }
    var bad = 0, i, r, j;
    for (i = 0; i < names.length; i++) {
        if (!SHARDS[names[i]]) { console.error('unknown Shard ' + names[i] + ' (expected desporto or news)'); process.exit(2); }
        r = checkShard(names[i]);
        if (r.ok) { console.log('OK ' + names[i] + ' (' + r.files + ' shared files match)'); }
        else {
            bad++;
            console.log('FAIL ' + names[i]);
            for (j = 0; j < r.problems.length; j++) { console.log('  ' + r.problems[j]); }
        }
    }
    console.log(bad ? 'check-shared failed' : 'check-shared OK');
    process.exit(bad ? 1 : 0);
}
