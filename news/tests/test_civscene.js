'use strict';
// Civil protection widget scene: valid for every level, within the element limit, with long text cut.
var civscene = require('../civscene');
function assert(ok, msg) { if (!ok) { throw new Error('FAILED: ' + msg); } console.log('ok - ' + msg); }
['red', 'orange', 'yellow', 'warn'].forEach(function (lv) {
  var r = civscene.build({ level: lv, head: 'Alerta Portugal', title: '9999 - Situacao Critica - Leiria Pousos Barreira e Cortes de Leiria', text: 'Em vigilancia - Leiria, Pousos, Barreira e Cortes, Leiria', where: 'IPMA' }, { hold: 10, key: 'x' });
  assert(r.ok && r.elements <= 12 && r.body.lane === 'corner' && r.body.scene, lv + ': valid corner scene (' + (r.error || r.elements + ' elements') + ')');
});
assert(!civscene.build({ level: 'red' }, {}).ok, 'a scene without a title is refused');
var l = civscene.lines('uma frase muito comprida que nao cabe em tres linhas de vinte caracteres cada uma e continua ainda mais para garantir o corte', 26, 3);
assert(l.length === 3 && l.every(function (x) { return x.length <= 26; }), 'long text is cut into at most 3 short lines');
console.log('ALL GOOD');
