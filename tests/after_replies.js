'use strict';
// Waits `ms`, then lets the mocked replies that are still queued run.
// The mocked requests answer through a chain of setImmediate calls. A bare setTimeout loses the
// race when the PC stalls for longer than the pause: on wake-up the expired timer fires before the
// rest of the chain, and the test reads the result too early. Yielding a number of event loop turns
// after the pause lets the chain finish, however long the stall was.
var TURNS = 50;   // far more than the few turns one poll needs
module.exports = function (ms) {
  return new Promise(function (resolve) {
    setTimeout(function () {
      var left = TURNS;
      (function turn() { if (left-- > 0) { setImmediate(turn); } else { resolve(); } })();
    }, ms);
  });
};
