# VSTREAK (legacy web app, archived)

This repo holds the original Flask version of VSTREAK: a gamified daily-task tracker with XP, levels, streaks and an AI coach. It is kept as a reference only.

The new cross-platform mobile app is a separate project in the sibling folder `../vstreak-mobile` (Expo, TypeScript, Supabase). Do not add features here and do not port code from here. Only the product rules were carried over (XP values, level names and thresholds, task categories).

## Stack

- Python, Flask, Flask-Session (filesystem sessions)
- SQLite through the native `sqlite3` module (`vstreak.db`, created by `init_db()`)
- Jinja templates in `templates/`, Tailwind CSS classes and Chart.js
- Google Gemini through the `google-genai` SDK

## Layout

- `app.py`: the whole backend (config, DB helpers, gamification, routes)
- `templates/`: `layout`, `index`, `tasks`, `chat`, `login`, `register`
- `requirements.txt`: Python dependencies

## Known issues (not planned to be fixed)

- `chat_messages` is used by the chat routes but never created in `init_db()`.
- "Streak" is only a count of perfect days. No consecutive-day streak is computed.
- `/complete` does not check that the task is already done or belongs to the user, so XP can be repeated.
- The stored level is not refreshed after the daily +50 bonus.
- Defaults use SQLite `CURRENT_DATE` (UTC) while queries use local time.
- `/ai-coach` and `/chat/send` use different models and different key sources.
- `debug=True` on `0.0.0.0`, no CSRF protection, API keys stored in plaintext.

## Running

```
pip install -r requirements.txt
flask run   # or: python app.py
```

## Conventions

- The repo remote is https://github.com/Akio168/VSTREAK.git.
- Commits are authored by the repo owner only: no co-author trailers and no tool attribution lines. Markdown files describe the project only, never the tools used to write it.
- Do not commit secrets (API keys, `.env`, `*.db`, `flask_session/`).
