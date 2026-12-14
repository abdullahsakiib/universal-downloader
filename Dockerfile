FROM python:3.12-slim

# ffmpeg = merge video+audio, convert to mp3/mp4 ; deno = JS runtime yt-dlp needs for YouTube
RUN apt-get update \
 && apt-get install -y --no-install-recommends ffmpeg ca-certificates \
 && rm -rf /var/lib/apt/lists/*
COPY --from=denoland/deno:bin /deno /usr/local/bin/deno

WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY . .

ENV PYTHONUNBUFFERED=1 PORT=10000

# Upgrade yt-dlp on every start (sites change constantly), then run the server.
CMD ["sh", "-c", "pip install -q -U 'yt-dlp[default]' >/dev/null 2>&1 || true; exec uvicorn app:app --host 0.0.0.0 --port ${PORT} --proxy-headers --forwarded-allow-ips='*'"]
