'use strict';
// Compatibility shim. The scene builder now lives in shared/scenes.js (the
// shared library copied by every Shard). This file is kept so the existing
// require('./scenes') calls in newsscene.js / civscene.js / wxscene.js and in
// the tests keep resolving without changes. Do not add scene logic here: edit
// shared/scenes.js instead.
module.exports = require('./shared/scenes');
