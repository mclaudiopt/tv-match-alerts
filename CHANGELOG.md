# News (match-alerts) — CHANGELOG

Earlier releases are documented in `README.md` and `MELHORIAS.md` (the project kept its version history there).

## Unreleased (2026-12-06, painel de futebol)

- Football: one single "Golo" alert type and one single duration. The "Golo do adversário" switch (`against`) was merged into `goal` and the "Other banners" duration (`otherSeconds`) was dropped; every football alert now uses `goalSeconds`. Old saved configs migrate without error: the previous `goal` value wins and `against`/`otherSeconds` are ignored.
- Club news removed: the per-club "Notícias do clube" row, its switch and the Google News search per club are gone (`news` is no longer kept on a club).
- The "Mais alertas" separator in the football matrix is gone: all alerts are shown in one flat list.
- The football matrix toggles (including the empty N/A columns) are centred and aligned with the club header.
- System tab: the "Diagnóstico" card (Acompanhados/Fornecedores/Último erro) and the test blocks ("Testes"/"Test all" plus the per-event test buttons) were removed; section-header icons are now vertically centred with their text.
- English label "Civil protection" (civil tab and module switch) is now "Emergency"; the Portuguese "Proteção Civil" stays.
- Settings tab: the cards/blocks now span the full available width (no max-width limit).

## 0.6.1 (2026-12-06)

- Added `wxscene.js` and the weather widget: `weather.layout` `square` (default; 340x340 on the right, one block at a time as a queue of corner-lane scenes, all elements sliding in from the right edge and out the same way), `horizontal` (whole bar on top), `vertical` (whole bar on the right) or `text` (the old banner), and `weather.show` (now, tomorrow, hours, days). Open-Meteo is asked for 5 days; icons are drawn with boxes. Needs a hub with `scene`; an old hub or a refused scene gets the text banner.

## 0.6.0 (2026-12-04)

- Panel: one card per club (main alerts, club news, then "More alerts" and "Competitions" folded) instead of the club matrix; the "On the TV" preview cards are gone; test buttons folded under "Tests"; five main football alerts first, five more folded. The Shard is called **News** (id `match-alerts` unchanged).
- Fix: a missing closing tag after the Other sports tab was removed nested the Settings and System tabs inside the Sport tab.

- Added `scenes.js`: a pure ES5 builder that turns `matchView()` into a strict scene fragment for `POST notify` (`scene`, `lane`, `replace`, `image`, `image2`, `image3`). No logos in the repository; crests and competition emblem arrive as runtime URLs.
- Added `football.goalLayout`: `bar` (default, unchanged behaviour), `corner` (scoreboard in a corner), `bottom` (wide bottom bar). The existing hidden layout card in Settings now offers the three short EN/PT options.
- Match events send a scene only when `GET api` lists the `scene` feature. The scene holds 12 s (event line until `hold - 2` s) and is removed with `POST dismiss` after hold + 1 s when the hub lists `dismiss`; a newer event cancels the old dismissal, and `stop()` cancels pending timers.
- The ordinary notification is always built. Old hubs ignore `scene`; a 400 refusal or a `failed` answer falls back to the normal banner with the same message, category and crests. Invalid scenes are rejected locally before sending.
- Kept the approved visuals: 55% opacity for the corner scoreboard, 92% for the bottom bar, goal effects only for a goal (ours or against).
- `build.ps1` ships `scenes.js`; `scripts/es5-check.js` includes it. New tests `tests/test_scenes.js` and `tests/test_goal_scene.js`; 34/34 pass, ES5 check OK.
- Work done only in the copy `handoffs/work-news-060/tv-match-alerts`; no commit, push, PR or TV installation.

## News 1.0.2

- A story already announced is not told again for 3 hours; breaking news respects quiet hours.

## News 1.0.3, Desporto 1.0.2

- Notices are retried until their time to live ends (up to 1 hour) when the Notification Center is stopped.

## Desporto 1.0.3

- New bottom bar with match numbers.

## News 1.0.4

- New horizontal weather bar.

## News 1.0.5

- Weather bar: title, waits for a free place.
