# Free Termux Video Renderer

This optional renderer runs on the same Android phone as the Super AI Agent app. It creates a short 15-second vertical MP4 motion-graphics video with animated title text and a synthesized soundtrack. If `espeak-ng` is installed it also adds English narration.

## Install on Android (Termux)

From the repository root:

```sh
pkg update -y
pkg install nodejs-lts ffmpeg espeak-ng -y
cd ~/Cine-app/termux-renderer
node server.mjs
```

Keep Termux open while rendering. The app sends the topic to `http://127.0.0.1:8091`. Check it in Termux or the phone browser at `http://127.0.0.1:8091/health`.

## Limitations

- This makes animated motion-graphics MP4s, not photorealistic AI-generated video footage.
- Rendering happens locally on the Android phone; battery, storage and performance vary.
- The optional English narration depends on the Termux `espeak-ng` package and is synthetic.
- The background soundtrack is synthesized tones, not a licensed commercial music track.
- Real text-to-video/image-to-video generation requires a compatible GPU model/service. This repository's Cloudflare Worker does not provide a free GPU, and no unlimited free real-video service is promised.
- Keep the Termux renderer bound to 127.0.0.1. Do not expose it to the public internet.
