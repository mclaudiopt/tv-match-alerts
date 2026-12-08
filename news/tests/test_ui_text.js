'use strict';
// News (Shard B): page title is "News", the Emergency label is "Emergency"/"Proteção Civil",
// and the headline text-size selector is kept.
var fs = require('fs'), path = require('path'), assert = require('assert');
var html = fs.readFileSync(path.join(__dirname, '..', 'ui.html'), 'utf8');

// 1. The page title is News (both the <title> tag and the translated h1).
assert.ok(html.indexOf('<title>News</title>') >= 0, 'page title is News');
assert.ok(html.indexOf('title:"News"') >= 0, 'en/pt title is News');
assert.ok(html.indexOf('title:"Desporto"') < 0, 'no Desporto title remains in News');

// 2. English Emergency label; the Portuguese label stays "Proteção Civil" (ASCII-escaped).
assert.ok(html.indexOf('tabCiv:"Emergency"') >= 0, 'en.tabCiv is "Emergency"');
assert.ok(html.indexOf('tabCiv:"Civil protection"') < 0, 'no English "Civil protection" tab label remains');
assert.ok(html.indexOf('tabCiv:"Prote\\u00E7\\u00E3o Civil"') >= 0, 'pt.tabCiv still "Proteção Civil"');

// 3. Static English fallback text on the tab button is "Emergency".
assert.ok(html.indexOf('>Civil protection<') < 0, 'no "Civil protection" fallback text remains');
assert.ok(html.indexOf('data-t="tabCiv">Emergency<') >= 0, 'tab button fallback text is "Emergency"');

// 4. The news headline text-size selector is kept.
assert.ok(html.indexOf('newsTextSize:"Headline text"') >= 0, 'en headline text-size label');
assert.ok(html.indexOf('newsTextSize:"Tamanho da manchete"') >= 0, 'pt headline text-size label');

// 5. Settings tab: the General card spans the full width (uses the .full class).
var setup = html.slice(html.indexOf('id="tab-setup"'), html.indexOf('id="tab-news"'));
assert.ok(/class="card wide full"/.test(setup), 'Settings card uses the full-width .full class');

console.log('ALL GOOD');
