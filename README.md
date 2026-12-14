# Universal Downloader (PWA)

কালো অরবে ট্যাপ → কপি করা লিংক অটো পেস্ট → পপআপে প্রিভিউ → ডাউনলোড।
YouTube (ভিডিও + পুরো প্লেলিস্ট), Instagram, TikTok, Facebook, X, Reddit, Vimeo, Pinterest, Twitch, SoundCloud ও yt-dlp-র ১০০০+ সাইট।

**Stack:** Python (FastAPI) + yt-dlp + ffmpeg  |  **Frontend:** HTML/CSS/JS (কোনো build step নেই)

## Render-এ ডিপ্লয়
1. এই ফোল্ডারটা GitHub repo-তে পুশ করো।
2. Render → New → **Web Service** → repo সিলেক্ট → Runtime: **Docker** (`render.yaml` থাকলে Blueprint দিয়েও হয়)।
3. Deploy। ডোমেইন HTTPS হওয়ায় PWA install + clipboard পেস্ট কাজ করবে।

## লোকালি চালাতে
```bash
pip install -r requirements.txt     # + ffmpeg ইনস্টল থাকতে হবে
uvicorn app:app --reload --port 8000
```

## YouTube "Sign in to confirm you're not a bot" এরর
Render/Cloud IP-তে YouTube প্রায়ই ব্লক করে। সমাধান:
1. ব্রাউজারে YouTube-এ লগইন করে "Get cookies.txt LOCALLY" এক্সটেনশন দিয়ে `cookies.txt` এক্সপোর্ট করো (আলাদা অ্যাকাউন্ট ব্যবহার করাই ভালো)।
2. Render → Environment → Secret File `cookies.txt` যোগ করে `COOKIES_FILE=/etc/secrets/cookies.txt` সেট করো
   (অথবা ফাইলের লেখা `YT_COOKIES` ভ্যারিয়েবলে বসাও)।
3. আরও শক্ত সমাধান: residential proxy → `YT_PROXY=http://user:pass@host:port`।

## Environment variables
| নাম | ডিফল্ট | কাজ |
|---|---|---|
| `FILE_TTL_MIN` | 45 | ডাউনলোড শেষে ফাইল সার্ভারে কত মিনিট থাকবে |
| `MAX_JOBS` | 3 | একসাথে কয়টা জব চলবে |
| `PLAYLIST_PARALLEL` | 2 | প্লেলিস্টের কয়টা ভিডিও একসাথে |
| `MAX_PLAYLIST_ITEMS` | 200 | প্লেলিস্টে সর্বোচ্চ ভিডিও |
| `MAX_FILESIZE_MB` | 2048 | প্রতি ফাইলের সীমা |
| `COOKIES_FILE` / `YT_COOKIES` | – | cookies.txt |
| `YT_PROXY` | – | প্রক্সি |

## কীভাবে কাজ করে
- ডাউনলোড **সার্ভারে** হয় (yt-dlp, ৮টা ফ্র্যাগমেন্ট প্যারালাল, ffmpeg দিয়ে H.264+AAC MP4 মার্জ)। তাই অ্যাপ মিনিমাইজ/ফোন লক করলেও চলতে থাকে; ফিরে এলে প্রোগ্রেস আবার জুড়ে যায়।
- প্রোগ্রেস লাইভ আসে SSE দিয়ে (ফলব্যাক: polling)। শেষ হলে ফোন/ব্রাউজারে ফাইল নামে।
- হিস্টোরি থাকে ব্যবহারকারীর নিজের ডিভাইসে (localStorage)।
- Android Chrome: ফাইল Downloads-এ নামে ও গ্যালারিতে দেখায়। iPhone: "Save to gallery" চাপলে শেয়ার শিট খোলে → **Save Video** (Photos-এ)।
- `playlist_cli.py` = তোমার pytube কোডের yt-dlp ভার্সন (টার্মিনালে প্লেলিস্ট নামানোর জন্য)।

## নোট
শুধু নিজের/অনুমতি-পাওয়া কনটেন্ট ডাউনলোড করো; প্ল্যাটফর্মের Terms ও কপিরাইট আইন মেনে চলো।
