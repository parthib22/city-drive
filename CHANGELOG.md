# Changelog

All notable changes to **City Drive**, newest first.

- Technical commit lists are attached to every GitHub release automatically.
- Player-facing changelogs are written at release time and live in each
  version's git tag message (legacy v0.x versions were backfilled by diffing
  the archived snapshots).

## v2.0 — 2027-01-02 · The Voxels and Animations Update

- New: animated trains — passenger and freight consists (tankers, hoppers, containers) run both directions along the winding rail, slowing for station stops; the rumble and horns swell as they pass, and they are solid, so never stand on the tracks
- New: animated aircraft — airliners and prop planes in six liveries land and take off on real approach paths at every airport, with distant traffic crossing the high sky; jet roar and turbine whine track their distance
- New: airport service roads — every airport now connects to the highway grid by a connector road, so you can drive right up to the runway (parked aircraft are solid too)
- New: Settings → Flights and trains — adjust sky traffic (0–16), runway frequency, trains per corridor (0–3) and train speed
- Changed: voxel models gained structural detail — the car now has bumpers, grille, mirrors and trim; four new voxel tree and shrub types; traffic lights rebuilt as corner-mounted gantries; app icons redrawn
- Changed: roads are wider and measured in true world distance — the curved-space warp no longer squeezes them; lane markings rescaled; footpaths line city streets and downtown ground turns concrete
- Changed: mountains and tunnels are gone — gentle noise hills and rolling countryside replace them; city rivers get straight walled banks, and steep banks now push the car back instead of being climbable
- Removed: the airship — the sky belongs to the planes now
- Also: the offline app cache refreshes (service worker v6), so installed apps pick up the new version

First proper (non-prerelease) release since v1.0 — GitHub's "Latest" badge moves to v2.0.

## v1.3 (pre-release) — 2027-01-01

- New: install City Drive as an app — Settings > App > Install app (or your browser menu / Add to Home Screen on iPhone); it keeps playing offline once installed
- New: gyro steering on phones — turn your phone like a steering wheel (Settings > Controls > Gyro, with sensitivity; iPhones ask for motion access on the first tap)
- Changed: the whole game UI gets the launcher's box-cut theme — black panels, hard edges, amber accents and new fonts; "Menu" is now "Settings" with a steering-wheel icon
- Changed: every ordinary street is now a consistent two-lane width along its whole length

Pre-release: the install flow, offline play and gyro steering need testing on a real phone — desktop cannot verify device-orientation controls.

## v1.2 (pre-release) — 2026-12-31

- New: junction flyovers — busy crossings stack in one or two levels with smooth ramps, and the car rides the deck it is actually on
- New: airports are far more common and properly laid out — long runways, terminals and grass airfield rings; roads and rail never cross them and the ground stays dry
- New: signalised junctions get yellow boxes, stop lines and zebra crossings on all four arms
- New: the railway is double-tracked, with a wider gravel bed and a siding at stations
- Changed: the road network is sparser and calmer — wider spacing, fewer highways, more avenues, rural streets widened to two lanes, and the diagonal expressway is gone
- Changed: coasts, lakes and rivers look natural — wavy shorelines, organic lake shapes, and no more phantom ponds
- Changed: runways, rail junctions and busy intersections are always kept dry
- Changed: the car drives more solidly — sub-stepped collision stops tunneling through barriers at speed, terrain following is steadier, and stacked decks no longer confuse it
- Changed: the car reverts to its classic boxy shape with flat red paint
- Fixed: sharper 2× minimap that hides destroyed buildings; crash sound only on tree hits; no flicker when dynamic resolution adapts

Pre-release: the new world systems need visual QA — especially driving up onto a flyover deck, and checking airports and the double track on screen.

## v1.1 (pre-release) — 2026-12-30

- New: steel truss railway bridges over water — raised light-gravel deck with sloped shoulders
- Changed: fewer, wider-spaced roads with thin continuous lane lines and subtle height steps between road types
- Changed: river banks now slope down into the water instead of clipping
- Changed: more junctions have signals, and wide avenues can now fly over railways
- Changed: railways wander differently in every world and are rarer; stations and airports only appear clear of roads
- Fixed: bridge railings are built in short segments so they meet cleanly at crossings; dead-end signs no longer sit on other roads

Pre-release: visual QA still pending — river banks, truss bridges, flyovers and stations were not all confirmed on screen; driving onto a railway bridge is the key thing to check.

## v1.0 — 2026-12-29

- First release under git version control — from now on, tagging a version
  builds it and publishes it to the homepage automatically
- Game content identical to v0.12, the last build from the zip archive
  (verified by diffing the snapshot)
- Earlier builds (v0.1 – v0.12) were reconstructed from the local zip
  archive and published as legacy versions with backfilled changelogs

## Legacy versions (v0.1 – v0.12)

Reconstructed from the local zip archive (Dec 27–29, 2026). Changelogs were
written by diffing each consecutive pair of snapshots.

### v0.12 — 2026-12-29

- Visual polish pass: the car gets rounded bodywork, glossy clearcoat paint and a soft contact shadow
- Building facades are now drawn by shaders in world metres — shop fronts, glass windows and lit apartments
- Camera and handling micro-tweaks

### v0.11 — 2026-12-28

- Water physics: plunge into the sea or docks and the car sinks with a splash, then respawns on the last road
- Real gravity — the car falls when the ground drops away beneath it
- The glTF milk truck retires; the procedural car returns
- Airship, roads, terrain and props refined

### v0.10 — 2026-12-28

- A raymarched signed-distance-field airship drifts over the city — zero triangles
- GPU-particle destruction debris
- Optional embedded glTF "Cesium Milk Truck" model
- Audio and car handling tweaks

### v0.9 — 2026-12-28

- Roads become lines in a warped space — they curve, meet at angles and include a diagonal expressway
- Camera, car and city adapted to the new road network

### v0.8 — 2026-12-28

- All sound is synthesised live — engine, effects and ambience through a proper mixer with reverb (zero audio files)
- Instanced clouds wrap around the camera, so the sky never runs out
- New in-game settings menu: driving, graphics, sky and audio sliders
- Settings persist between sessions

### v0.7 — 2026-12-28

- Distant skyline silhouettes rise on the horizon
- Car physics, effects and quality settings tuned

### v0.6 — 2026-12-28

- Quick follow-up pass on city generation, props and chunk behaviour
- Config tuning across the board

### v0.5 — 2026-12-28

- The city plan becomes a pure function of position — an endless, repeatable world
- Distinct districts appear: sea, docks, airport runway and terminal
- City, terrain and prop generation tuned together

### v0.4 — 2026-12-28

- The world is rebuilt as streaming chunks — you can drive beyond the original map bounds
- Terrain and scattered street props are added
- The old fixed world builder is retired

### v0.3 — 2026-12-27

- Buildings get real textures
- Graphics pipeline consolidated, with quality presets added

### v0.2 — 2026-12-27

- Rebuilt as a proper project: esbuild bundles src/ into a single game.js
- Culling added to keep draw calls low
- A new effects module lays the groundwork for particles and trails

### v0.1 — 2026-12-27

- First playable build — a boxy red car driving through a small instanced-mesh city
- Speedometer and minimap HUD, with collision against buildings
- Plain browser scripts — no build step yet