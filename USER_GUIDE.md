# USER_GUIDE.md — For the playlist administrator

This guide works on a desktop or a phone browser. Everything is saved to GitHub only when you
press **Save & Publish**.

## Sign in

1. Open `https://shihan84.github.io/indplaylist/`.
2. Paste your GitHub access token (the one for the `indplaylist` repository).
3. Press **Validate & sign in**. The dot in the top bar turns green when connected.
4. Just looking? Choose **Browse read-only** — no token needed.

Your token is never saved. If you leave the page idle for an hour it signs you out.

## Add a channel

1. Sidebar → **Add Channel**.
2. Fill in **Channel name** and **Stream URL** (the `.m3u8`/stream address you are authorized
   to use). Pick a **Category**.
3. Optional: set country/language/quality/channel number, upload a logo (Choose logo → Upload).
4. Press **Add channel**. It is saved as a *draft* — the top bar shows "Unsaved changes".

## Edit / preview / delete

- Sidebar → **Channels**. Search or use the filters.
- Row menu (⋮): Preview stream, copy URL/M3U, Edit, Duplicate, move to category, Delete.
- The on/off switch in the row toggles whether the channel goes into the playlists.
- Select rows with the checkboxes for bulk actions (enable/disable, category, country,
  language, quality, export, delete).

## Import an M3U file

1. Sidebar → **Import & Export**.
2. Upload a `.m3u`/`.m3u8` file, fetch a URL, or paste the text. Press the parse button.
3. Review the preview table (duplicates and bad lines are flagged), choose how to handle
   duplicates, then **Review import → Import**.
4. Imported channels land in the draft — nothing is published yet.

## Publish to the world

- Press **Save & Publish** in the top bar. The app builds all playlists and commits them to
  GitHub in one commit, then shows deployment progress.
- When it says **Published**, the playlists are live:
  - `https://shihan84.github.io/indplaylist/playlist.m3u` — everything
  - `https://shihan84.github.io/indplaylist/playlists/categories/news.m3u` — per category
  - `.../languages/hindi.m3u`, `.../countries/india.m3u`, `.../custom/<name>.m3u`
- Point your IPTV player (TiviMate, Kodi, VLC, etc.) at those URLs — they never change.

## Logos

**Logo Library**: drag & drop PNG/JPEG/WebP (max 5 MB). Logos are auto-resized. A logo used
by channels can't be deleted without clearing its references first.

## Categories

**Categories**: create, rename, drag to reorder (order controls playlist grouping), merge,
or delete empty ones. Each gets its own playlist URL automatically.

## EPG

**EPG Manager**: add XMLTV guide URLs and set the playlist EPG URL — players will fetch the
guide themselves. Use "Test" to check a source is reachable.

## Backup

**Backup & Restore** → Download JSON regularly. Restore loads the file into your draft first —
nothing is lost until you publish.

## History

**GitHub History** lists every commit. "Restore channels" loads an older snapshot into the
draft; publish it to go back — old history stays intact.

## Troubleshooting

| Symptom | Likely cause |
|---|---|
| Can't sign in | Token expired or missing Contents: Read+write permission |
| Stream preview fails | Browser limits (CORS/HTTPS-vs-HTTP) — may still work in a player |
| Publish says "conflict" | Repo changed elsewhere; reload remote and retry |
| Old playlist still served | Deployment still running — wait ~1 minute, check Actions |
