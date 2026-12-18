import { spawn, execFileSync } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';
import { rm } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const serverFile = path.join(here, 'server.mjs');
const port = Number(process.env.RENDERER_TEST_PORT || 18091);
const base = 'http://127.0.0.1:' + port;
const child = spawn(process.execPath, [serverFile], {
  env: { ...process.env, HOST: '127.0.0.1', PORT: String(port) },
  stdio: ['ignore', 'pipe', 'pipe'],
});
let logs = '';
child.stdout.on('data', chunk => { logs += chunk.toString(); });
child.stderr.on('data', chunk => { logs += chunk.toString(); });

async function waitForServer() {
  for (let i = 0; i < 60; i++) {
    if (child.exitCode !== null) throw new Error('Renderer exited early: ' + logs);
    try {
      const response = await fetch(base + '/health');
      if (response.ok) return;
    } catch {}
    await delay(500);
  }
  throw new Error('Renderer did not become healthy: ' + logs);
}

let mediaId;
try {
  await waitForServer();
  const response = await fetch(base + '/api/render', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ topic: 'Super AI Agent renderer smoke test' }),
    signal: AbortSignal.timeout(180000),
  });
  const result = await response.json();
  if (!response.ok) throw new Error('Render request failed: ' + JSON.stringify(result));
  mediaId = result.id;
  if (!mediaId || result.durationSeconds !== 15 || result.format !== 'mp4') {
    throw new Error('Renderer returned invalid metadata: ' + JSON.stringify(result));
  }

  const videoResponse = await fetch(base + result.videoUrl.slice(result.videoUrl.indexOf('/media/')));
  if (!videoResponse.ok) throw new Error('Generated MP4 could not be downloaded.');
  const bytes = Buffer.from(await videoResponse.arrayBuffer());
  if (bytes.length < 50000) throw new Error('Generated MP4 is unexpectedly small: ' + bytes.length);
  const videoFile = path.join(here, 'media', mediaId + '.mp4');
  const probe = JSON.parse(execFileSync('ffprobe', [
    '-v', 'error', '-show_entries', 'format=duration:stream=codec_type,width,height',
    '-of', 'json', videoFile,
  ], { encoding: 'utf8' }));
  const video = (probe.streams || []).find(stream => stream.codec_type === 'video');
  const duration = Number(probe.format?.duration);
  if (!video || video.width !== 720 || video.height !== 1280 || duration < 14.8 || duration > 15.2) {
    throw new Error('MP4 metadata validation failed: ' + JSON.stringify(probe));
  }

  // Inspect a real frame: a valid MP4 containing only a blank background is a failure.
  const frame = execFileSync('ffmpeg', [
    '-v', 'error', '-ss', '2.5', '-i', videoFile, '-frames:v', '1',
    '-f', 'rawvideo', '-pix_fmt', 'rgb24', 'pipe:1',
  ], { maxBuffer: 8 * 1024 * 1024 });
  let brightPixels = 0;
  for (let i = 0; i < frame.length; i += 3) {
    if (frame[i] > 210 && frame[i + 1] > 210 && frame[i + 2] > 210) brightPixels++;
  }
  if (brightPixels < 100) throw new Error('Rendered frame appears blank: only ' + brightPixels + ' bright pixels.');
  console.log('PASS: 15-second 720x1280 MP4; ' + bytes.length + ' bytes; ' + brightPixels + ' visible text pixels.');
} finally {
  child.kill('SIGTERM');
  if (mediaId) {
    await rm(path.join(here, 'media', mediaId + '.mp4'), { force: true });
    await rm(path.join(here, 'media', mediaId), { recursive: true, force: true });
  }
}
