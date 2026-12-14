"""
Universal Downloader — FastAPI backend (yt-dlp + ffmpeg)

Endpoints
  GET  /api/health
  GET  /api/info?url=...            -> video / playlist metadata
  POST /api/download                -> start a job (single video or playlist)
  GET  /api/job/{id}                -> job snapshot (polling fallback / resume)
  GET  /api/events/{id}             -> live progress (Server-Sent Events)
  POST /api/cancel/{id}
  GET  /api/file/{id}/{index}       -> download one finished file
  GET  /api/zip/{id}                -> all finished files as one ZIP

Downloads run server-side in background threads, so they keep going even when
the user minimises the app / locks the phone. The client just re-attaches.
"""
from __future__ import annotations

import asyncio
import ipaddress
import json
import mimetypes
import os
import re
import shutil
import socket
import threading
import time
import uuid
import zipfile
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from urllib.parse import parse_qs, urlparse

import yt_dlp
from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.responses import FileResponse, StreamingResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field
from starlette.concurrency import run_in_threadpool

# --------------------------------------------------------------------------- config
BASE = Path(__file__).parent
STATIC = BASE / "static"
DL_DIR = Path(os.getenv("DOWNLOAD_DIR", "/tmp/ud_downloads"))
TTL = int(os.getenv("FILE_TTL_MIN", "45")) * 60          # keep finished files this long
MAX_JOBS = int(os.getenv("MAX_JOBS", "3"))               # jobs running at once
PL_PARALLEL = int(os.getenv("PLAYLIST_PARALLEL", "2"))   # videos of a playlist at once
MAX_PLAYLIST = int(os.getenv("MAX_PLAYLIST_ITEMS", "200"))
MAX_FILESIZE = int(os.getenv("MAX_FILESIZE_MB", "2048")) * 1024 * 1024
ALLOW_PRIVATE = os.getenv("ALLOW_PRIVATE", "0") == "1"   # only for local testing
COOKIES_FILE = os.getenv("COOKIES_FILE", "")             # Netscape cookies.txt path
COOKIES_TEXT = os.getenv("YT_COOKIES", "")               # or the cookies.txt content
PROXY = os.getenv("YT_PROXY", "")                        # optional residential proxy

shutil.rmtree(DL_DIR, ignore_errors=True)
DL_DIR.mkdir(parents=True, exist_ok=True)

_cookie_src: Path | None = None
if COOKIES_FILE and Path(COOKIES_FILE).is_file():
    _cookie_src = Path(COOKIES_FILE)
elif COOKIES_TEXT.strip():
    _cookie_src = DL_DIR.parent / "ud_cookies_src.txt"
    _cookie_src.write_text(COOKIES_TEXT.replace("\\n", "\n"))

app = FastAPI(title="Universal Downloader", docs_url=None, redoc_url=None)
app.add_middleware(GZipMiddleware, minimum_size=800)


# --------------------------------------------------------------------------- helpers
_hits: dict[tuple[str, str], list[float]] = {}


def client_ip(request: Request) -> str:
    fwd = request.headers.get("x-forwarded-for")
    return (fwd.split(",")[0].strip() if fwd else (request.client.host if request.client else "?"))


def rate_limit(request: Request, key: str, n: int, per: int = 60) -> None:
    now = time.time()
    q = _hits.setdefault((key, client_ip(request)), [])
    q[:] = [t for t in q if now - t < per]
    if len(q) >= n:
        raise HTTPException(429, "Too many requests — please slow down a little.")
    q.append(now)


def check_url(url: str) -> str:
    url = (url or "").strip()
    u = urlparse(url)
    if u.scheme not in ("http", "https") or not u.hostname:
        raise HTTPException(400, "That doesn't look like a valid link.")
    if ALLOW_PRIVATE:
        return url
    try:
        infos = socket.getaddrinfo(u.hostname, None)
    except socket.gaierror:
        raise HTTPException(400, "Couldn't find that website.")
    for fam, _, _, _, sockaddr in infos:
        if not ipaddress.ip_address(sockaddr[0]).is_global:
            raise HTTPException(400, "That address is not allowed.")
    return url


ANSI = re.compile(r"\x1b\[[0-9;]*m")


def friendly_error(e: Exception) -> str:
    msg = ANSI.sub("", str(e)).strip()
    msg = re.sub(r"^(ERROR:\s*)+", "", msg)
    low = msg.lower()
    if "confirm you" in low and "bot" in low:
        return "YouTube asked for a sign-in check (bot protection). Add cookies on the server — see README."
    if "private video" in low or "sign in" in low or "login" in low:
        return "This content is private or needs a login."
    if "unsupported url" in low:
        return "This website/link is not supported."
    if "not available" in low or "unavailable" in low:
        return "This video is not available (removed or region-locked)."
    if "larger than max-filesize" in low or "max-filesize" in low:
        return "File is larger than the server limit."
    if "ffmpeg" in low:
        return "Conversion failed on the server (ffmpeg)."
    return msg.splitlines()[-1][:220] if msg else "Download failed."


def base_opts(workdir: Path | None = None) -> dict:
    o = {
        "quiet": True,
        "no_warnings": True,
        "noprogress": True,
        "no_color": True,
        "cachedir": False,
        "socket_timeout": 20,
        "retries": 8,
        "fragment_retries": 8,
        "extractor_retries": 3,
        "geo_bypass": True,
    }
    if PROXY:
        o["proxy"] = PROXY
    if _cookie_src and workdir is not None:
        cp = workdir / "cookies.txt"
        if not cp.exists():
            shutil.copyfile(_cookie_src, cp)
        o["cookiefile"] = str(cp)
    elif _cookie_src:
        tmp = DL_DIR.parent / f"ud_cookies_{uuid.uuid4().hex[:8]}.txt"
        shutil.copyfile(_cookie_src, tmp)
        o["cookiefile"] = str(tmp)
    return o


def thumb_of(e: dict) -> str | None:
    if e.get("thumbnail"):
        return e["thumbnail"]
    th = e.get("thumbnails") or []
    if th:
        return th[-1].get("url")
    if e.get("id") and "youtube" in str(e.get("ie_key") or e.get("extractor_key") or "").lower():
        return f"https://i.ytimg.com/vi/{e['id']}/mqdefault.jpg"
    return None


# --------------------------------------------------------------------------- info
def _is_watch_with_list(url: str) -> str | None:
    u = urlparse(url)
    if "youtube.com" in u.netloc or "youtu.be" in u.netloc:
        q = parse_qs(u.query)
        has_video = "v" in q or "youtu.be" in u.netloc
        if has_video and q.get("list"):
            return f"https://www.youtube.com/playlist?list={q['list'][0]}"
    return None


def extract(url: str, force_playlist: bool) -> dict:
    playlist_url = _is_watch_with_list(url)
    single_only = bool(playlist_url) and not force_playlist
    opts = base_opts()
    opts.update(skip_download=True, noplaylist=single_only)
    if not single_only:
        opts.update(extract_flat="in_playlist", playlist_items=f"1-{MAX_PLAYLIST}")
    with yt_dlp.YoutubeDL(opts) as ydl:
        info = ydl.extract_info(url, download=False)
    if not info:
        raise HTTPException(422, "Nothing found at that link.")

    platform = info.get("extractor_key") or ""
    if info.get("_type") == "playlist" or info.get("entries") is not None:
        entries = []
        for n, e in enumerate(info.get("entries") or [], 1):
            if not e:
                continue
            eu = e.get("url") or e.get("webpage_url")
            if not eu or not str(eu).startswith("http"):
                if e.get("id") and "youtube" in platform.lower():
                    eu = f"https://www.youtube.com/watch?v={e['id']}"
                else:
                    continue
            entries.append({
                "index": n,
                "title": e.get("title") or f"Video {n}",
                "url": eu,
                "duration": e.get("duration"),
                "thumbnail": thumb_of(e),
            })
        if not entries:
            raise HTTPException(422, "This playlist is empty or private.")
        return {
            "type": "playlist",
            "url": url,
            "title": info.get("title") or "Playlist",
            "uploader": info.get("uploader") or info.get("channel"),
            "platform": platform,
            "count": len(entries),
            "entries": entries,
            "thumbnail": thumb_of(info) or entries[0]["thumbnail"],
        }

    heights = sorted(
        {f["height"] for f in info.get("formats", []) if f.get("height") and f.get("vcodec") not in (None, "none")},
        reverse=True,
    )
    return {
        "type": "video",
        "url": url,
        "title": info.get("title") or "Video",
        "uploader": info.get("uploader") or info.get("channel"),
        "duration": info.get("duration"),
        "thumbnail": thumb_of(info),
        "platform": platform,
        "heights": [h for h in heights if h >= 144],
        "playlist_url": playlist_url,
    }


@app.get("/api/info")
async def api_info(request: Request, url: str, playlist: int = 0):
    rate_limit(request, "info", 20)
    check_url(url)
    try:
        return await run_in_threadpool(extract, url, bool(playlist))
    except HTTPException:
        raise
    except Exception as e:  # yt_dlp.utils.DownloadError & friends
        raise HTTPException(422, friendly_error(e))


# --------------------------------------------------------------------------- jobs
class Job:
    def __init__(self, req: "DlReq", items: list[dict]):
        self.id = uuid.uuid4().hex[:12]
        self.dir = DL_DIR / self.id
        self.dir.mkdir(parents=True, exist_ok=True)
        self.req = req
        self.items = items
        self.status = "queued"
        self.created = time.time()
        self.finished: float | None = None
        self.cancel = threading.Event()
        self.zip_path: Path | None = None
        self.zip_count = 0

    def snapshot(self) -> dict:
        its = []
        for it in list(self.items):
            d = {"i": it["i"], "st": it["status"], "p": round(it["percent"], 1)}
            if it["status"] == "downloading":
                d["sp"] = it["speed"]
                d["eta"] = it["eta"]
            if it["status"] == "done":
                d["f"] = it["name"]
                d["sz"] = it["size"]
            if it["status"] == "error":
                d["err"] = it["error"]
            its.append(d)
        n = len(its) or 1
        pct = sum(100 if i["st"] == "done" else i["p"] for i in its) / n
        running = [i for i in its if i["st"] in ("downloading", "processing")]
        return {
            "id": self.id,
            "status": self.status,
            "p": round(pct, 1),
            "sp": sum((i.get("sp") or 0) for i in running),
            "eta": (running[0].get("eta") if len(its) == 1 and running else None),
            "done": sum(1 for i in its if i["st"] == "done"),
            "failed": sum(1 for i in its if i["st"] == "error"),
            "total": len(its),
            "expires": (self.finished + TTL) if self.finished else None,
            "items": its,
        }


JOBS: dict[str, Job] = {}
JOB_POOL = ThreadPoolExecutor(max_workers=MAX_JOBS, thread_name_prefix="job")

VIDEO_EXT = {".mp4", ".mkv", ".webm", ".mov", ".m4v", ".mp3", ".m4a", ".opus", ".ogg", ".wav", ".aac", ".flac", ".gif", ".jpg", ".jpeg", ".png", ".webp"}


class DlReq(BaseModel):
    url: str
    kind: str = Field("video", pattern="^(video|audio)$")
    quality: str = Field("best", pattern=r"^(best|\d{3,4})$")
    audio_fmt: str = Field("mp3", pattern="^(mp3|m4a)$")
    playlist: bool = False
    title: str | None = None
    items: list[dict] | None = None     # [{index,title,url}] for playlists


def format_selector(kind: str, quality: str) -> str:
    if kind == "audio":
        return "bestaudio[ext=m4a]/bestaudio/best"
    if quality == "best":
        # Prefer H.264 + AAC so the MP4 plays in every phone gallery.
        return ("bv*[vcodec^=avc1]+ba[ext=m4a]/bv*[ext=mp4]+ba[ext=m4a]/"
                "b[ext=mp4]/bv*+ba/b")
    h = int(quality)
    return (f"bv*[height<={h}][vcodec^=avc1]+ba[ext=m4a]/bv*[height<={h}][ext=mp4]+ba[ext=m4a]/"
            f"b[height<={h}][ext=mp4]/bv*[height<={h}]+ba/b[height<={h}]/b")


def run_item(job: Job, it: dict) -> None:
    if job.cancel.is_set():
        it["status"] = "cancelled"
        return
    req = job.req
    it["status"] = "downloading"
    outdir = job.dir / str(it["i"])
    outdir.mkdir(exist_ok=True)

    streams: dict[str, tuple[int, int]] = {}
    finished: set[str] = set()

    def hook(d: dict) -> None:
        if job.cancel.is_set():
            raise yt_dlp.utils.DownloadCancelled()
        fn = d.get("filename") or ""
        if d["status"] == "downloading":
            got = d.get("downloaded_bytes") or 0
            tot = d.get("total_bytes") or d.get("total_bytes_estimate") or 0
            if not tot and d.get("fragment_count"):
                frac_f = (d.get("fragment_index") or 0) / d["fragment_count"]
                tot, got = 1000, int(frac_f * 1000)
            streams[fn] = (got, tot)
            info = d.get("info_dict") or {}
            rf = info.get("requested_formats") or [info]
            n = max(len(rf), 1)
            sizes = [(f.get("filesize") or f.get("filesize_approx") or 0) for f in rf]
            if all(sizes) and n > 1:
                cur = sum(g for g, _ in streams.values())
                frac = cur / max(sum(sizes), 1)
            else:
                fr = sum((1.0 if f in finished else (g / t if t else 0.0)) for f, (g, t) in streams.items())
                frac = fr / n
            it["percent"] = max(it["percent"], min(frac * 100, 99.0))
            it["speed"] = d.get("speed") or 0
            it["eta"] = d.get("eta")
        elif d["status"] == "finished":
            finished.add(fn)
            g, t = streams.get(fn, (0, 0))
            streams[fn] = (t or g, t or g)

    def pp_hook(d: dict) -> None:
        if d.get("status") == "started":
            it["status"] = "processing"
            it["speed"] = 0
            it["eta"] = None

    prefix = f"{it['index']:03d} - " if req.playlist else ""
    opts = base_opts(job.dir)
    opts.update(
        outtmpl=str(outdir / (prefix + "%(title).110B.%(ext)s")),
        format=format_selector(req.kind, req.quality),
        noplaylist=True,
        overwrites=True,
        windowsfilenames=True,
        trim_file_name=140,
        max_filesize=MAX_FILESIZE,
        concurrent_fragment_downloads=8,
        http_chunk_size=10 * 1024 * 1024,
        progress_hooks=[hook],
        postprocessor_hooks=[pp_hook],
    )
    if req.kind == "audio":
        opts["postprocessors"] = [
            {"key": "FFmpegExtractAudio", "preferredcodec": req.audio_fmt, "preferredquality": "192"},
            {"key": "FFmpegMetadata"},
        ]
    else:
        opts["merge_output_format"] = "mp4"
        opts["postprocessor_args"] = {"merger": ["-movflags", "+faststart"]}

    try:
        with yt_dlp.YoutubeDL(opts) as ydl:
            info = ydl.extract_info(it["url"], download=True)
        path = None
        for rd in (info or {}).get("requested_downloads") or []:
            p = rd.get("filepath")
            if p and Path(p).is_file():
                path = Path(p)
        if path is None:
            files = [p for p in outdir.rglob("*") if p.is_file() and p.suffix.lower() in VIDEO_EXT]
            path = max(files, key=lambda p: p.stat().st_size) if files else None
        if path is None:
            raise RuntimeError("No file was produced.")
        it.update(file=str(path), name=path.name, size=path.stat().st_size, percent=100.0,
                  status="done", speed=0, eta=None)
    except yt_dlp.utils.DownloadCancelled:
        it["status"] = "cancelled"
    except Exception as e:  # noqa: BLE001
        if job.cancel.is_set():
            it["status"] = "cancelled"
        else:
            it.update(status="error", error=friendly_error(e), speed=0, eta=None)


def run_job(job: Job) -> None:
    job.status = "running"
    try:
        workers = 1 if len(job.items) == 1 else max(PL_PARALLEL, 1)
        with ThreadPoolExecutor(max_workers=workers) as ex:
            list(ex.map(lambda it: run_item(job, it), job.items))
    finally:
        if job.cancel.is_set():
            job.status = "cancelled"
        elif all(i["status"] == "error" for i in job.items):
            job.status = "error"
        else:
            job.status = "done"
        job.finished = time.time()


@app.post("/api/download")
async def api_download(request: Request, req: DlReq):
    rate_limit(request, "dl", 12)
    check_url(req.url)
    active = sum(1 for j in JOBS.values() if j.status in ("queued", "running"))
    if active >= MAX_JOBS * 4:
        raise HTTPException(503, "Server is busy, try again in a minute.")

    items: list[dict] = []
    if req.playlist:
        if not req.items:
            raise HTTPException(400, "No videos selected.")
        for n, e in enumerate(req.items[:MAX_PLAYLIST], 1):
            eu = str(e.get("url", ""))
            check_url(eu)
            items.append({"i": n - 1, "index": int(e.get("index") or n), "title": str(e.get("title") or f"Video {n}"),
                          "url": eu})
    else:
        items.append({"i": 0, "index": 1, "title": req.title or "Video", "url": req.url})
    for it in items:
        it.update(status="queued", percent=0.0, speed=0, eta=None, file=None, name=None, size=0, error=None)

    job = Job(req, items)
    JOBS[job.id] = job
    JOB_POOL.submit(run_job, job)
    return {"job": job.id, "total": len(items)}


def get_job(jid: str) -> Job:
    job = JOBS.get(jid)
    if not job:
        raise HTTPException(404, "Job expired or not found.")
    return job


@app.get("/api/job/{jid}")
async def api_job(jid: str):
    return get_job(jid).snapshot()


@app.get("/api/events/{jid}")
async def api_events(jid: str, request: Request):
    job = get_job(jid)

    async def gen():
        last, idle = None, 0
        delay = 0.5 if len(job.items) <= 5 else 1.0
        while True:
            if await request.is_disconnected():
                break
            snap = job.snapshot()
            s = json.dumps(snap, separators=(",", ":"))
            if s != last:
                yield f"data: {s}\n\n"
                last, idle = s, 0
            else:
                idle += 1
                if idle % 20 == 0:
                    yield ": keep-alive\n\n"
            if snap["status"] in ("done", "error", "cancelled"):
                break
            await asyncio.sleep(delay)

    return StreamingResponse(gen(), media_type="text/event-stream",
                             headers={"Cache-Control": "no-cache, no-transform", "X-Accel-Buffering": "no"})


@app.post("/api/cancel/{jid}")
async def api_cancel(jid: str):
    job = get_job(jid)
    job.cancel.set()
    return {"ok": True}


@app.get("/api/file/{jid}/{idx}")
async def api_file(jid: str, idx: int):
    job = get_job(jid)
    if idx < 0 or idx >= len(job.items):
        raise HTTPException(404, "No such file.")
    it = job.items[idx]
    if it["status"] != "done" or not it["file"] or not Path(it["file"]).is_file():
        raise HTTPException(404, "File not ready or expired.")
    mt = mimetypes.guess_type(it["name"])[0] or "application/octet-stream"
    return FileResponse(it["file"], media_type=mt, filename=it["name"],
                        headers={"Cache-Control": "no-store"})


def build_zip(job: Job) -> Path:
    done = [it for it in job.items if it["status"] == "done" and it["file"] and Path(it["file"]).is_file()]
    if not done:
        raise HTTPException(404, "Nothing to zip yet.")
    if job.zip_path and job.zip_path.is_file() and job.zip_count == len(done):
        return job.zip_path
    zp = job.dir / "playlist.zip"
    with zipfile.ZipFile(zp, "w", zipfile.ZIP_STORED) as z:   # media is already compressed
        for it in done:
            z.write(it["file"], arcname=it["name"])
    job.zip_path, job.zip_count = zp, len(done)
    return zp


@app.get("/api/zip/{jid}")
async def api_zip(jid: str):
    job = get_job(jid)
    zp = await run_in_threadpool(build_zip, job)
    name = re.sub(r'[\\/:*?"<>|]+', "", job.req.title or "playlist").strip()[:80] or "playlist"
    return FileResponse(zp, media_type="application/zip", filename=f"{name}.zip",
                        headers={"Cache-Control": "no-store"})


@app.get("/api/health")
async def health():
    return {"ok": True, "yt_dlp": yt_dlp.version.__version__, "ffmpeg": bool(shutil.which("ffmpeg")),
            "jobs": len(JOBS)}


# --------------------------------------------------------------------------- cleanup
def janitor() -> None:
    while True:
        time.sleep(60)
        now = time.time()
        for jid, job in list(JOBS.items()):
            if job.finished and now - job.finished > TTL:
                JOBS.pop(jid, None)
                shutil.rmtree(job.dir, ignore_errors=True)
            elif not job.finished and now - job.created > 6 * 3600:
                job.cancel.set()
        for k in [k for k, v in _hits.items() if not v or now - v[-1] > 120]:
            _hits.pop(k, None)


threading.Thread(target=janitor, daemon=True).start()


# --------------------------------------------------------------------------- static / PWA
@app.middleware("http")
async def cache_headers(request: Request, call_next):
    resp = await call_next(request)
    p = request.url.path
    if p in ("/", "/index.html", "/sw.js", "/manifest.webmanifest", "/app.js", "/style.css"):
        resp.headers["Cache-Control"] = "no-cache"
    elif p.startswith("/icons/"):
        resp.headers["Cache-Control"] = "public, max-age=604800"
    if p == "/sw.js":
        resp.headers["Service-Worker-Allowed"] = "/"
    return resp


app.mount("/", StaticFiles(directory=STATIC, html=True), name="static")
