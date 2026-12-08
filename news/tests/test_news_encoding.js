'use strict';
// The RSS decoding in shared/core.js. A Latin-1 (ISO-8859-1) feed is decoded byte-per-byte so
// "Correio da Manhã" and its accents come out right, whether the charset is announced in the
// Content-Type header or only in the XML declaration. A UTF-8 feed is unchanged, and getUrl follows
// a 302 redirect. Served by a real local HTTP server (real Buffers, not a mock), and closed at the
// end so no server is left open.
var http = require('http');
var assert = require('assert');
var core = require('../../shared/core')({});

// A Latin-1 RSS body whose accents are real 0xE3 (ã), 0xED (í) and 0xE7 (ç) bytes.
function latin1Rss(decl) {
    var title = 'Correio da Manh' + String.fromCharCode(0xE3) + ' em directo';
    var extra = 'cr' + String.fromCharCode(0xED) + 'tica e a' + String.fromCharCode(0xE7) + 'o';
    return decl + '<rss><channel><item><title>' + title + ': ' + extra + '</title>' +
        '<link>https://x.test/1</link><pubDate>' + new Date().toUTCString() + '</pubDate></item></channel></rss>';
}
var UTF8_TITLE = 'Correio da Manh\u00E3 em directo';

var server = http.createServer(function (req, res) {
    if (req.url === '/latin1-header') {
        res.writeHead(200, { 'Content-Type': 'text/xml; charset=iso-8859-1' });
        res.end(Buffer.from(latin1Rss('<?xml version="1.0"?>'), 'latin1'));
    } else if (req.url === '/latin1-decl') {
        // No charset in the header: only the XML declaration says ISO-8859-1.
        res.writeHead(200, { 'Content-Type': 'application/rss+xml' });
        res.end(Buffer.from(latin1Rss('<?xml version="1.0" encoding="iso-8859-1"?>'), 'latin1'));
    } else if (req.url === '/utf8') {
        res.writeHead(200, { 'Content-Type': 'application/rss+xml; charset=utf-8' });
        res.end(Buffer.from('<?xml version="1.0" encoding="UTF-8"?><rss><channel><item><title>' +
            UTF8_TITLE + '</title><link>https://x.test/2</link><pubDate>' +
            new Date().toUTCString() + '</pubDate></item></channel></rss>', 'utf8'));
    } else if (req.url === '/redirect') {
        res.writeHead(302, { 'Location': '/latin1-header' });
        res.end();
    } else {
        res.writeHead(404); res.end();
    }
});

function getUrl(url) {
    return new Promise(function (resolve) {
        core.getUrl(url, {}, false, function (err, body) { resolve({ err: err, body: body }); });
    });
}

(async function () {
    await new Promise(function (r) { server.listen(0, '127.0.0.1', r); });
    var base = 'http://127.0.0.1:' + server.address().port;

    var header = await getUrl(base + '/latin1-header');
    assert(!header.err, 'Latin-1 fetch (header charset) has no error: ' + header.err);
    assert(header.body.indexOf('Correio da Manh\u00E3') >= 0, 'the ã is decoded from Latin-1');
    assert(header.body.indexOf('cr\u00EDtica') >= 0, 'the í is decoded from Latin-1');
    assert(header.body.indexOf('a\u00E7o') >= 0, 'the ç is decoded from Latin-1');
    assert(header.body.indexOf('Correio da Manh\u00C3') < 0, 'no UTF-8 mojibake (Ã£) remains');

    var decl = await getUrl(base + '/latin1-decl');
    assert(!decl.err, 'Latin-1 fetch (XML declaration) has no error: ' + decl.err);
    assert(decl.body.indexOf('Correio da Manh\u00E3') >= 0, 'the XML declaration alone drives the Latin-1 decode');

    var utf = await getUrl(base + '/utf8');
    assert(!utf.err, 'UTF-8 fetch has no error: ' + utf.err);
    assert(utf.body.indexOf('Correio da Manh\u00E3') >= 0, 'UTF-8 feed is unchanged');

    var redir = await getUrl(base + '/redirect');
    assert(!redir.err, 'the redirect fetch has no error: ' + redir.err);
    assert(redir.body.indexOf('Correio da Manh\u00E3') >= 0, 'the 302 is followed and the body decoded');

    server.close();
    console.log('ALL GOOD');
    process.exit(0);
})().catch(function (e) {
    try { server.close(); } catch (e2) {}
    console.error(e.stack || e.message);
    process.exit(1);
});
