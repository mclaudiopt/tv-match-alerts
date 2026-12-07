'use strict';
// 2026-12-06: two small panel adjustments, verified here against the shipped ui.html only.
//  - English translation: the "Proteção civil" label (tab + module switch) becomes "Emergency";
//    the Portuguese label stays "Proteção Civil".
//  - Settings tab: the cards/blocks span the full available width (no max-width limit).
var fs = require('fs'), path = require('path'), assert = require('assert');
var html = fs.readFileSync(path.join(__dirname, '..', 'ui.html'), 'utf8');

// 1. English label is "Emergency".
assert.ok(html.indexOf('tabCiv:"Emergency"') >= 0, 'en.tabCiv is "Emergency"');
assert.ok(html.indexOf('tabCiv:"Civil protection"') < 0, 'no English "Civil protection" tab label remains');

// 2. Portuguese label stays "Proteção Civil" (stored escaped in the ASCII source).
assert.ok(html.indexOf('tabCiv:"Prote\\u00E7\\u00E3o Civil"') >= 0, 'pt.tabCiv still "Proteção Civil"');

// 3. Static English fallback text (tab button and module switch) is "Emergency".
assert.ok(html.indexOf('>Civil protection<') < 0, 'no "Civil protection" fallback text remains');
assert.ok(html.indexOf('data-t="tabCiv">Emergency<') >= 0, 'tab button fallback text is "Emergency"');

// 4. Settings tab: the General card spans the full width (uses the .full class).
var setup = html.slice(html.indexOf('id="tab-setup"'), html.indexOf('id="tab-sport"'));
assert.ok(/class="card wide full"/.test(setup), 'Settings card uses the full-width .full class');

console.log('ALL GOOD');
