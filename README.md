# City Drive

An endless-city driving game built with three.js — drive forever through a procedurally generated city with docks, an airport, clouds, airships and synthesised sound.

**Play any version:** https://parthib22.github.io/city-drive/

## Development

Open `index.html`. After editing `src/`: `npm install`, then `npm run build`. `?seed=123` picks another world.

- World tuning: `src/config.js`. Graphics tuning: `src/quality.js`.
- Terrain math: `terrain.js`. Chunk streaming: `chunks.js`. Props: `props.js`.

## Releasing a new version

Every tagged version is built and published automatically, and stays playable on the homepage forever.

**The easy way** — tell your OpenCode agent:

> release v1.1

It drafts the commit message and a player-facing changelog from the real diff since the last tag, then commits, tags and pushes for you.

**The manual way:**

```bash
git add .
git commit -m "your commit message"
git push
git tag -a v1.1 -m "• New: ..."
git push origin main --tags
```

(`git tag -a v1.1` without `-m` opens your editor — write the changelog bullets there.)

The **tag message is the changelog**. CI copies it into the homepage manifest and the GitHub release notes, and publishes the playable build to `versions/v1.1/` — all within ~2 minutes. A lightweight tag (no message) still publishes; it just has no changelog summary.

You can also publish by creating a **Release** on GitHub (with a `v*` tag) — same pipeline.

### How the pieces fit

- `main` — the game source. This is what you edit.
- `gh-pages` — the published website (homepage + `manifest.json` + `versions/`). Managed entirely by CI; never edit by hand.
- `launcher/` — the homepage source (page + assets). Pushing to `main` auto-syncs it to the
  site root — no release needed; releases also refresh it.
- `CHANGELOG.md` — prose history of every version.
- `_archive/` — legacy zip snapshots from before git (local only, gitignored).