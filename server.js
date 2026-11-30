// MicroTube downloader: uses the bundled ytdl-core to fetch a video and send it to the page.
// Routes:  GET /info/:id   -> {ok,title,size,quality}
//          GET /stream/:id -> MP4 (360p, audio+video), supports Range for seeking
//          GET /           -> serves index.html if it sits next to this file
const http = require('http');
const fs = require('fs');
const path = require('path');
const ytdl = require(process.env.YTDL_MODULE || './ytdl-core/lib');

const PORT = process.env.PORT || 3000;
const ID = /^[A-Za-z0-9_-]{11}$/;
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'Range',
  'Access-Control-Expose-Headers': 'Content-Length,Content-Range,Accept-Ranges',
};
const cache = new Map(); // id -> {t, info, format}

async function get(id) {
  const c = cache.get(id);
  if (c && Date.now() - c.t < 10 * 60e3) return c;
  const info = await ytdl.getInfo('https://www.youtube.com/watch?v=' + id);
  let format;
  try { format = ytdl.chooseFormat(info.formats, { quality: '18' }); } // 360p mp4 with audio
  catch { format = ytdl.chooseFormat(info.formats, { filter: 'audioandvideo', quality: 'lowest' }); }
  const e = { t: Date.now(), info, format };
  cache.set(id, e);
  if (cache.size > 50) cache.delete(cache.keys().next().value);
  return e;
}

const json = (res, code, obj) => {
  res.writeHead(code, { ...CORS, 'Content-Type': 'application/json' });
  res.end(JSON.stringify(obj));
};

http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  if (req.method === 'OPTIONS') { res.writeHead(204, CORS); return res.end(); }
  const m = url.pathname.match(/^\/(info|stream)\/([^/]+)$/);
  try {
    if (m) {
      const [, kind, id] = m;
      if (!ID.test(id)) return json(res, 400, { ok: false, error: 'Bad video id' });
      const { info, format } = await get(id);
      const size = +format.contentLength || 0;
      if (kind === 'info') {
        return json(res, 200, { ok: true, title: info.videoDetails.title, size, quality: format.qualityLabel });
      }
      const headers = { ...CORS, 'Content-Type': 'video/mp4', 'Accept-Ranges': size ? 'bytes' : 'none' };
      const opts = { format };
      let code = 200;
      const r = size && /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');
      if (r) {
        const start = r[1] ? +r[1] : 0, end = r[2] ? Math.min(+r[2], size - 1) : size - 1;
        opts.range = { start, end };
        headers['Content-Range'] = `bytes ${start}-${end}/${size}`;
        headers['Content-Length'] = end - start + 1;
        code = 206;
      } else if (size) headers['Content-Length'] = size;
      res.writeHead(code, headers);
      const stream = ytdl.downloadFromInfo(info, opts);
      stream.on('error', () => res.destroy());
      res.on('close', () => stream.destroy());
      return stream.pipe(res);
    }
    // optional: serve the page itself from the same server
    const file = path.join(__dirname, 'index.html');
    if (url.pathname === '/' && fs.existsSync(file)) {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      return fs.createReadStream(file).pipe(res);
    }
    res.writeHead(200, { ...CORS, 'Content-Type': 'text/plain' });
    res.end('MicroTube downloader is running.');
  } catch (e) {
    if (!res.headersSent) json(res, 502, { ok: false, error: String(e.message || e).slice(0, 300) });
    else res.destroy();
  }
}).listen(PORT, () => console.log('MicroTube downloader on port ' + PORT));
