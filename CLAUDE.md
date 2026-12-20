# VSTREAK

One repo, two apps, each in its own folder:

- `vstreak-mobile/`: the new cross-platform (iOS and Android) life-tracking app. All active work happens here. Read `vstreak-mobile/CLAUDE.md` and the design spec in `vstreak-mobile/docs/superpowers/specs/` first.
- `old-vstreak/`: the original Flask web app, kept as a read-only reference. Do not add features or port code from it. See `old-vstreak/CLAUDE.md`.

The remote is https://github.com/Akio168/VSTREAK.git.

## Conventions

- Commits are authored by the repo owner only: no co-author trailers and no tool attribution lines. Markdown files describe the project only, never the tools used to write it.
- Never commit secrets (`.env*`, API keys, service keys, `*.db`, `flask_session/`).
- Prefer small, focused commits with clear messages.
- Keep each app self-contained. Nothing in `vstreak-mobile/` imports from `old-vstreak/`.
