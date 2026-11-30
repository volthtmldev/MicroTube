# MicroTube

`index.html` is the whole app. It works opened from anywhere (even a local file) once it points at your downloader server.

`server.js` + `ytdl-core/` is the downloader server. Deploy it once (free) on Render:

1. render.com -> New -> Web Service -> connect this repo.
2. Build command `npm install`, Start command `node server.js`, Plan Free.
3. Copy the URL Render gives you (like https://microtube-xxxx.onrender.com).
4. Open `index.html`, find `const DEFAULT_YTDL=''` and put the URL between the quotes. Commit.
5. Check `https://YOUR-URL/info/dQw4w9WgXcQ` shows JSON with "ok":true.

Free servers sleep when idle; the first video can take ~30s.
If it errors: `npm install @distube/ytdl-core` and set env var `YTDL_MODULE=@distube/ytdl-core` on Render.
