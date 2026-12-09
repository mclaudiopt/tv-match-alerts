'use strict';
// stripTags in shared/core.js: the CDATA wrapper must never reach the TV. The CM feed sends it
// escaped (&lt;![CDATA[ ... ]]&gt;), so it only shows up after the entities are decoded.
var assert = require('assert');
var core = require('../../shared/core')({});
var T = 'O meu compromisso é manter o Boavista vivo';

assert.strictEqual(core.stripTags('<![CDATA[' + T + ']]>'), T, 'plain CDATA is removed');
assert.strictEqual(core.stripTags('<![CDATA[ ' + T + ' ]]>'), T, 'plain CDATA with spaces is trimmed');
assert.strictEqual(core.stripTags('&lt;![CDATA[' + T + ']]&gt;'), T, 'escaped CDATA is removed');
assert.strictEqual(core.stripTags('&lt;![CDATA[ ' + T + ' ]]&gt;'), T, 'escaped CDATA with spaces is trimmed');
assert.strictEqual(core.stripTags('  &lt;![CDATA[ ' + T + ' ]]&gt;  '), T, 'outer spaces too');
assert.strictEqual(core.stripTags('&lt;![CDATA[<b>' + T + '</b>]]&gt;'), T, 'a tag inside the escaped CDATA goes too');
assert.strictEqual(core.stripTags(T), T, 'text without CDATA is unchanged');
assert.strictEqual(core.stripTags('Tom &amp; Jerry &#039;ok&#039;'), "Tom & Jerry 'ok'", 'entities still decode');
assert.strictEqual(core.stripTags('<p>Olá</p>'), 'Olá', 'ordinary tags still go');
assert.ok(core.stripTags('&lt;![CDATA[x]]&gt;').indexOf('CDATA') < 0, 'no CDATA is left');
console.log('ALL GOOD');
