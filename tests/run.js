'use strict';
// Single runner for the Shard's mocked tests: node tests/run.js
// A test passes only when it exits 0 and prints ALL GOOD (so a script with no
// assertions cannot pass silently).
var fs = require('fs'), path = require('path'), cp = require('child_process');
var dir = __dirname;
var files = fs.readdirSync(dir).filter(function (f) { return /^test_.*\.js$/.test(f); }).sort();
// The time limit counts only time the PC was awake. spawnSync's `timeout` is wall-clock: when
// the PC suspended in the middle of a run, the limit had "expired" on wake-up and the test was
// killed without printing any error. A tick that arrives very late means the PC was suspended.
// The tests also measure real time with Date.now(), so a failure of an interrupted test says
// nothing about the code: only in that case it runs again. Any other failure is final.
var LIMIT = 120000, TICK = 1000, SUSPEND_GAP = 10000, SLEEP_RERUNS = 5;
var failed = 0;

function run(f, done) {
  var child = cp.spawn(process.execPath, [path.join(dir, f)]);
  var stdout = '', stderr = '', awake = 0, asleep = 0, why = '', last = Date.now();
  function tick() {
    var now = Date.now(), d = now - last;
    last = now;
    if (d > SUSPEND_GAP) { asleep += d; } else { awake += d; }
    if (awake > LIMIT && !why) { why = 'time limit of ' + LIMIT / 1000 + ' s reached'; child.kill(); }
  }
  var timer = setInterval(tick, TICK);
  child.stdout.setEncoding('utf8');
  child.stderr.setEncoding('utf8');
  child.stdout.on('data', function (d) { stdout += d; });
  child.stderr.on('data', function (d) { stderr += d; });
  child.on('error', function (e) { why = e.message; });
  child.on('close', function (status, signal) {
    tick();
    clearInterval(timer);
    var out = stdout + stderr;
    var ok = status === 0 && /(^|\n)ALL GOOD\s*$/.test(out.trim());
    var lines = out.split(/\r?\n/).filter(function (l) { return l.trim(); });
    done({ ok: ok, asleep: asleep, last: lines.length ? lines[lines.length - 1].trim() : '(no output)',
      why: why || (signal ? 'killed by ' + signal : 'exit code ' + status) });
  });
}

function next(i, reruns) {
  if (i >= files.length) {
    console.log('\n' + (files.length - failed) + '/' + files.length + ' passed');
    process.exitCode = failed ? 1 : 0;
    return;
  }
  var f = files[i];
  run(f, function (r) {
    if (!r.ok && r.asleep && reruns < SLEEP_RERUNS) {
      console.log('SLEEP ' + f + ' :: PC suspended ' + Math.round(r.asleep / 1000) + ' s during the test, running it again');
      return next(i, reruns + 1);
    }
    if (!r.ok) { failed++; }
    console.log((r.ok ? 'PASS ' : 'FAIL ') + f + ' :: ' + r.last);
    if (!r.ok) { console.log('  ' + r.why); }
    next(i + 1, 0);
  });
}
next(0, 0);
