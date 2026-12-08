'use strict';
// Desporto (Shard A): page title is "Desporto" and the module switch is the football "Sport".
var fs = require('fs'), path = require('path'), assert = require('assert');
var html = fs.readFileSync(path.join(__dirname, '..', 'ui.html'), 'utf8');

// 1. The page title is Desporto (both the <title> tag and the translated h1).
assert.ok(html.indexOf('<title>Desporto</title>') >= 0, 'page title is Desporto');
assert.ok(html.indexOf('title:"Desporto"') >= 0, 'en/pt title is Desporto');
assert.ok(html.indexOf('title:"News"') < 0, 'no News title remains in Desporto');

// 2. The module switch is "Sport" / "Desporto".
assert.ok(html.indexOf('sport:"Sport"') >= 0, 'en sport label');
assert.ok(html.indexOf('sport:"Desporto"') >= 0, 'pt sport label');

// 3. The Football tab label is "Football" / "Futebol".
assert.ok(html.indexOf('tabFootball:"Football"') >= 0, 'en football tab label');
assert.ok(html.indexOf('tabFootball:"Futebol"') >= 0, 'pt football tab label');

// 4. Settings tab: the General card spans the full width (uses the .full class).
var setup = html.slice(html.indexOf('id="tab-setup"'), html.indexOf('id="tab-sport"'));
assert.ok(/class="card wide full"/.test(setup), 'Settings card uses the full-width .full class');

console.log('ALL GOOD');
