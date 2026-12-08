'use strict';
// tools/build-ui.js - build one Shard's panel from its ui.src.html + the shared core.
//
// Each Shard keeps a ui.src.html that holds only its own markup and script, with two
// one-line markers:
//   {{PANEL_CORE_CSS}}  inside the <style> block
//   {{PANEL_CORE_JS}}   at the start of the <script> IIFE
// This script replaces them with shared/panel-core.css and shared/panel-core.js and
// writes the final ui.html, so the two panels share one design system and one set of
// common helpers without any dependency between the Shards on the TV.
//
// Usage:
//   node tools/build-ui.js desporto
//   node tools/build-ui.js news
var fs = require('fs'), path = require('path');
var root = path.join(__dirname, '..');
var shard = process.argv[2];
if (shard !== 'desporto' && shard !== 'news') {
    console.error('usage: node tools/build-ui.js <desporto|news>');
    process.exit(2);
}
var srcPath = path.join(root, shard, 'ui.src.html');
var outPath = path.join(root, shard, 'ui.html');
var css = fs.readFileSync(path.join(root, 'shared', 'panel-core.css'), 'utf8');
var js = fs.readFileSync(path.join(root, 'shared', 'panel-core.js'), 'utf8');
var src = fs.readFileSync(srcPath, 'utf8');
var out = src.replace('{{PANEL_CORE_CSS}}', css).replace('{{PANEL_CORE_JS}}', js);
if (/\{\{PANEL_CORE_(CSS|JS)\}\}/.test(out)) {
    console.error('unresolved marker left in ' + outPath);
    process.exit(1);
}
fs.writeFileSync(outPath, out, 'utf8');
console.log('built ' + path.join(shard, 'ui.html') + ' (' + Buffer.byteLength(out, 'utf8') + ' bytes)');
