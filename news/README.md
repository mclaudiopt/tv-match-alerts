# News (Vetro Shard)

**Version 1.0.0.** This Shard sends **news**, **weather** and **civil-protection** alerts through
[Notification Center](https://github.com/mclaudiopt/tv-notification-center). Everything runs on the TV; no PC is needed
at runtime.

"News" is one of the two Shards split out of the old combined *News* Shard. It uses the new id **`news-alerts`** (the
football half kept `match-alerts`). Because the id is new, the Shard starts empty; the section **Migrating from the old
Shard** below copies the user's choices over in one step.

## What it does

- **News**: new headlines from the public RSS feeds and Google News searches you pick, every 5-240 minutes. The first
  read of a feed is only a baseline (the current headlines are marked as seen, not announced).
- **Weather**: temperature, condition, min/max and rain chance for up to two place slots, from Open-Meteo (worldwide)
  or IPMA (Portugal), drawn as a widget (square, horizontal or vertical) or as the plain text banner. Optional advance
  warnings from Open-Meteo's hourly forecast (rain, wind, heat, storm).
- **Civil protection**: IPMA warnings, ANEPC notices, Fogos.pt occurrences and Alerta Portugal, filtered by district
  and municipality and by level. Civil-protection warnings are sent with high priority, so the Notification Center can
  show them even during quiet hours.

## Configuration

Saved in `ctx.config` under `news`, `weather`, `civ`, `lang`, `history.newsSeen`, `civMemory` and `weatherNotified`.
The panel has five tabs — **Settings**, **News**, **Weather**, **Emergency** and **System** — with a section per
module. Seen state (`history.newsSeen`, `civMemory`, `weatherNotified`) re-baselines on first read; it is never moved
between Shards.

## Routes (`/plugins/news-alerts/api/`)

| Route | Method | Purpose |
|---|---|---|
| `ui` | GET | the panel |
| `state` | GET | full state + config (panel only) |
| `last` | GET | public, read-only widget snapshot (no config) |
| `geocode` | POST | search a place by name (Open-Meteo geocoder) |
| `test` | POST | test one module (`weather`, `news`, `civ`) |
| `poll` | POST | poll `news`, `weather` or `civ` now |
| `config` | POST | save the panel settings |
| `migrate` | POST | seed this Shard from the old Shard's `state` (see below) |
| `clearlog` | POST | empty the in-memory log |

## Migrating from the old Shard

Install this Shard (`news-alerts`) next to the old one, then copy the user's choices in one call. The body is either the
whole object returned by the old Shard's `GET /plugins/match-alerts/api/state` (e.g. `{ "config": { ... } }`) or just its
`config`. Only **`news`, `weather`, `civ` and `lang`** are taken; everything else (`football`, `sim`, `keys`, …) is
ignored and no secret is ever accepted.

```
curl -s http://<TV-IP>:8099/plugins/match-alerts/api/state \
  | curl -s -X POST http://<TV-IP>:8099/plugins/news-alerts/api/migrate \
      -H "Content-Type: application/json" --data-binary @-
```

The answer is `{"ok":true,"migrated":["lang","news","weather","civ"]}` (only the keys present in the body). The call is
idempotent. Once the Shard has been migrated (or configured), a second call without `force` is refused with HTTP **409**;
add `"force":true` to the body to apply it again. The same validation and normalisation the `config` route uses is
applied here, so an invalid body answers HTTP **400**. State that was already "seen" (headlines, civil notices, advance
warnings) is **not** migrated — it re-baselines on the first read, which is why an old headline is never repeated.

The module on/off switches (`modules.news`, `modules.weather`) are **not** part of the migrated choices: after the
migration, open **Settings** and switch on the News and Weather modules (civil protection carries its own switch, which
is migrated with `civ`).

## Build, install, test

This Shard is built by the repository's `build.ps1 -Shard news` (or `-Shard all`, which installs News first). It is
staged flat in `build/stage-news` and packed to `dist/news-alerts-1.0.0.vplugin`. The shared transport and scene
builders are copied from `shared/` and verified by `check-shared.ps1`. Tests: `node news/tests/run.js`; syntax gate:
`node scripts/es5-check.js`.
