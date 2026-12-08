'use strict';
// Feed logos for the news scene. The scene's logo is an img element whose source is the notify
// body's "image" field (a plain http/https URL of at most 290 characters, fetched by the
// Notification Center when the card is drawn), never an image stored in this repository.
//
// Only the feeds that really have a file in the public tv-logo/tv-logos tree are listed. A feed
// that is not here (Publico, Observador, Record, Maisfutebol, NYT, WSJ, Reuters, AP, Google News
// PT) has no logo: the scene is drawn exactly as before, with no logo and no empty space.
// The file names were checked against
// https://api.github.com/repos/tv-logo/tv-logos/contents/countries
// (portugal/, united-kingdom/, united-states/). A feed that is not listed stays without a logo,
// never with a wrong one.
// ES5, no dependencies.
var LOGO_BASE = 'https://raw.githubusercontent.com/tv-logo/tv-logos/main/countries/';
var LOGO_FILES = {
    rtp: 'portugal/rtp-noticias-pt.png',
    bbc: 'united-kingdom/bbc-world-news-uk.png',
    sky: 'united-kingdom/sky-news-uk.png',
    cnn: 'united-states/cnn-us.png',
    espn: 'united-states/espn-us.png'
};
// The public address of a feed logo, or '' when the Shard has none for that feed id. The
// hasOwnProperty guard keeps prototype keys ("constructor", "toString" and so on) from matching.
function logoUrl(feedId) {
    var f = Object.prototype.hasOwnProperty.call(LOGO_FILES, feedId) ? LOGO_FILES[feedId] : '';
    return f ? LOGO_BASE + f : '';
}
module.exports = { logoUrl: logoUrl, LOGO_BASE: LOGO_BASE, LOGO_FILES: LOGO_FILES };