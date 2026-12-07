# OnlineBroadcast

Streaming software and a live-streaming platform in one project:

| Part | What it is |
|---|---|
| **OnlineBroadcast Studio** (`studio/`) | Windows app for going live. Build scenes from custom elements and stream to Twitch, YouTube, TikTok, Kick, Facebook and OnlineBroadcast **at the same time**. |
| **Website** (`web/`) | Watch live streams, chat, follow channels, creator dashboard with your stream key. |
| **Server** (`server/`) | Accounts, follows, live chat, RTMP ingest and HLS video for viewers. |
| **Mobile app** (`mobile/`) | iOS/Android viewer app (Expo). |

## Download

**[Download OnlineBroadcast Studio for Windows](../../releases/latest)** from Releases.

Studio needs **FFmpeg** for encoding. Install it once with:

```powershell
winget install Gyan.FFmpeg
```

## Studio features

- **Scenes** with crossfade transitions and hotkeys (1–9)
- **24 elements:**
  - *Sources:* screen/window capture, webcam (green screen, circle crop, borders), images/GIFs, video files (with sound on stream), browser sources (any web page or widget), slideshows
  - *Overlays:* text with live variables (`{time}` `{uptime}` `{followers}` `{viewers}`), countdown/clock/stopwatch, rotating messages, lower thirds, social links, scrolling ticker, QR codes, shapes, particles, animated backgrounds
  - *Interactive:* chat box (Twitch or OnlineBroadcast), follow alerts with **your own GIF and sound**, latest follower, chat polls (viewers vote 1/2/3 in chat), hype meter, chat reactions, follower goal bar, audio visualizer
- **Smart countdown:** starts when you go live, then unmutes your mic and switches to your Live scene when it ends
- **Multistream** to several platforms at once, plus optional local recording
- **GPU encoding** (NVIDIA NVENC, AMD AMF, Intel Quick Sync) detected automatically
- Vertical 1080×1920 canvas for TikTok / Shorts
- Stream keys stored encrypted with the Windows credential system

## Website

The site is published with GitHub Pages from the `gh-pages` branch. It is a static front end. Streams, chat and accounts come from an **OnlineBroadcast server**, whose address is set in `config.json` at the site root:

```json
{ "apiUrl": "https://your-server.example.com" }
```

Pages is served over HTTPS, so the server must be reachable over **HTTPS** too (browsers block HTTP API calls from HTTPS pages). Until a server is configured, the site shows an "offline" notice.

## Running the server

**Free 24/7 hosting:** follow [deploy/ORACLE-CLOUD.md](deploy/ORACLE-CLOUD.md). One pasted script sets up the server with HTTPS on an Oracle Cloud Always Free machine.

To run it yourself instead, you need Node.js 22.13+ and FFmpeg on PATH:

```powershell
cd server
npm install
npm start          # HTTP API + chat on :8080, RTMP ingest on :1935
```

Put it behind an HTTPS reverse proxy (e.g. Caddy or nginx) or a tunnel, then set that HTTPS address as `apiUrl`. Useful environment variables:

| Variable | Default | Purpose |
|---|---|---|
| `PORT` | `8080` | HTTP/WebSocket port |
| `RTMP_PORT` | `1935` | RTMP ingest port (must be reachable by streamers) |
| `PUBLIC_RTMP` | derived from request host | RTMP address shown on the dashboard, e.g. `rtmp://live.example.com:1935/live` |
| `DATA_DIR` | `server/data` | Database, live video segments, thumbnails |
| `FFMPEG_PATH` | `ffmpeg` | FFmpeg executable |

If `web/dist` exists, the server also hosts the website itself on the same address.

## Going live on OnlineBroadcast

1. Create an account on the website and open the **Creator dashboard**.
2. Copy the server address and stream key.
3. In Studio: **Settings → Destinations**, enable **OnlineBroadcast** and paste them. Enter your username under **OnlineBroadcast account** so chat, follow alerts and the goal bar on your overlay use your channel.
4. Press **Go Live**. OBS and other RTMP encoders work too (custom RTMP server).

## Development

```powershell
cd studio; npm install; npm start      # run Studio
cd studio; npm run dist                # build the Windows installer into studio/release
cd web; npm install; npm run dev       # site with hot reload (proxies to a local server on :8080)
cd mobile; npm install; npx expo start # mobile app (needs a development build for video)
```

Build the site for GitHub Pages with `BASE_PATH=/OnlineBroadcast/` so links work under the repository path.

Note: the Studio installer is unsigned, so Windows SmartScreen may warn on first launch. A code-signing certificate removes that warning.
