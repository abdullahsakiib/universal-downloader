"""
তোমার দেওয়া pytube কোডের yt-dlp ভার্সন (pytube এখন প্রায় সময়ই ভেঙে যায়)।

    python playlist_cli.py "https://www.youtube.com/playlist?list=XXXX" [720]
"""
import sys
import yt_dlp

url = sys.argv[1]
h = sys.argv[2] if len(sys.argv) > 2 else "1080"

with yt_dlp.YoutubeDL({
    "format": f"bv*[height<={h}][vcodec^=avc1]+ba[ext=m4a]/b[height<={h}]/b",
    "merge_output_format": "mp4",
    "outtmpl": "%(playlist_title)s/%(playlist_index)03d - %(title).100B.%(ext)s",
    "concurrent_fragment_downloads": 8,
    "ignoreerrors": True,
}) as ydl:
    ydl.download([url])
