# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Inferred from the hub copy and the seven games, not from a live interview: someone who opens the site in a browser, in Chinese or English, and wants to play one of these games in the current tab. The job is to recognize a game and start it. No other audience was confirmed.

## Product Purpose

game-lab is a hub for seven browser games. Success is a visitor choosing one and playing it here, with nothing to install. The games share one Git tree and one language choice.

## Positioning

Seven specific games, one door, one locale. A neighboring portal can list browser games; it cannot truthfully say these seven machines are the ones built in this tree and that one language switch is the switch they all read.

## Operating Context

The visitor lands on the hub, picks a game, and the game runs at `/games/<slug>/` in the same tab. Language is `localStorage["gl.locale"]` (`zh` or `en`), then the first `navigator.languages` tag, then English. The same key is what the games read. Hosting is Cloudflare Pages. The page may include Google ads. Confirmed public names: tot.hk (primary), game.youme.xin (still serves).

## Capabilities and Constraints

- Seven playable games, paths unchanged: `/games/spirehold/`, `/games/zombie-attack/`, `/games/tank-rally/`, `/games/bounce-hero/`, `/games/pelican-bike/`, `/games/cargo-deck/`, `/games/drift-circuit/`.
- Hub source is `site/index.html`. `node site/build.mjs` copies it and injects AdSense from `site/src/ads.config.json` when enabled. That injector stays.
- Do not rewrite the seven games or `site/404.html` unless a hub link is wrong.
- Imagery on the hub must be recognizably each game's own picture: a capture, an in-repo asset, or art drawn from that game's palette and motifs. Unrelated museum, Wikimedia, or stock photographs are out.
- The previous hub (name-as-monument, oxblood on grey paper, greyscale archive photos) is an anti-reference. Do not refine it.
- Do not invent player counts, ratings, or prices. The games are free to play. Pages include Google ads. Static hosting is Cloudflare Pages.
- Inferred and not confirmed by interview: there is no separate logged-in user, no account system, and no storefront.

## Brand Commitments

- Name: game-lab.
- Voice: bilingual, plain, specific. Say what a game is (lawn, deck, tanks, ricochet, ride, deck gunfight, circuit) rather than a slogan.
- Binding from the redesign request: each game's tile matches that game's look. The monument page and its archive photos are rejected.

## Evidence on Hand

- Game source under `games/<slug>/`, including each game's own colors, models, and UI.
- Built game pages can be served from a local `site/dist/games/` when a build exists.
- Bounce Hero reference frames live in `games/bounce-hero/docs/reference/shots/` (dev captures, not hub art).
- No press quotes, no player counts, no commissioned key art for the hub.

## Product Principles

- The picture of a game is the game.
- One click starts it in this tab.
- One language choice covers all seven.
- Claims stay inside what the games actually do.
- The hub is a door, not a second design that the games then have to survive.
