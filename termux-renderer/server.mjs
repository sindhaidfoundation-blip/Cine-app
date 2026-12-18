import http from 'node:http';
import { randomUUID } from 'node:crypto';
import { createReadStream, existsSync } from 'node:fs';
import { mkdir, writeFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const exec = promisify(execFile);
const host = process.env.HOST || '127.0.0.1';
const port = Number(process.env.PORT || 8091);
const root = path.dirname(fileURLToPath(import.meta.url));
const mediaDir = path.join(root, 'media');
const fontFile = '/system/fonts/Roboto-Regular.ttf';

function send(res, status, data, type = 'application/json; charset=utf-8') {
  res.writeHead(status, {
    'content-type': type,
    'access-control-allow-origin': '*',
    'access-control-allow-methods': 'GET,POST,OPTIONS',
    'access-control-allow-headers': 'Content-Type',
  });
  res.end(type.startsWith('application/json') ? JSON.stringify(data) : data);
}

async function bodyJson(req) {
  let raw = '';
  for await (const chunk of req) {
    raw += chunk;
    if (raw.length > 20000) throw new Error('Request is too large.');
  }
  return JSON.parse(raw || '{}');
}

async function run(args, timeout = 120000) {
  await exec('ffmpeg', args, { timeout, maxBuffer: 8 * 1024 * 1024 });
}

function cleanText(value) {
  return String(value || '')
    .replace(/[\r\n]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 500);
}

// Escape a local filename for use as an FFmpeg filter option value.
function filterPath(value) {
  return value.replace(/\\/g, '\\\\').replace(/:/g, '\\:').replace(/'/g, "\\'").replace(/,/g, '\\,').replace(/\[/g, '\\[').replace(/\]/g, '\\]');
}

async function makeClip(title, caption, color, file, work, index) {
  const titleFile = path.join(work, 'title-' + index + '.txt');
  const captionFile = path.join(work, 'caption-' + index + '.txt');
  await writeFile(titleFile, title || 'A new idea', 'utf8');
  await writeFile(captionFile, caption || 'SUPER AI AGENT', 'utf8');

  const fontOption = existsSync(fontFile) ? ':fontfile=' + filterPath(fontFile) : '';
  const titlePath = filterPath(titleFile);
  const captionPath = filterPath(captionFile);

  // Use the same simple color + drawtext pipeline verified on Android/Termux.
  // Avoid the previous nested drawbox expression, which could make the full
  // filter graph fragile on FFmpeg builds bundled for Android.
  const filter =
    'drawtext' + fontOption +
    ':textfile=' + titlePath +
    ':fontcolor=white:fontsize=54:line_spacing=14' +
    ':x=(w-text_w)/2+12*sin(t*2):y=(h-text_h)/2' +
    ':box=1:boxcolor=black@0.42:boxborderw=30,' +
    'drawtext' + fontOption +
    ':textfile=' + captionPath +
    ':fontcolor=white:fontsize=24' +
    ':x=(w-text_w)/2:y=h*0.82' +
    ',fade=t=in:st=0:d=0.6,fade=t=out:st=4.4:d=0.6';

  await run([
    '-y',
    '-f', 'lavfi',
    '-i', 'color=c=0x' + color.replace(/^#/, '') + ':s=720x1280:r=30:d=5',
    '-vf', filter,
    '-t', '5',
    '-an',
    '-c:v', 'libx264',
    '-preset', 'ultrafast',
    '-crf', '20',
    '-pix_fmt', 'yuv420p',
    '-movflags', '+faststart',
    file,
  ]);
}

async function render(topic) {
  await mkdir(mediaDir, { recursive: true });
  const id = randomUUID();
  const work = path.join(mediaDir, id);
  await mkdir(work, { recursive: true });

  const words = topic.split(/\s+/).filter(Boolean);
  const title = words.slice(0, 12).join(' ') || 'Your next big idea';
  const clips = [
    path.join(work, '1.mp4'),
    path.join(work, '2.mp4'),
    path.join(work, '3.mp4'),
  ];

  await makeClip(title, 'YOUR IDEA - SUPER AI AGENT', '#21164b', clips[0], work, 1);
  await makeClip('A story begins with one idea', 'CREATIVE MOTION - ANIMATED TEXT', '#102b45', clips[1], work, 2);
  await makeClip('Made with Super AI Agent', 'YOUR VIDEO IS READY', '#342044', clips[2], work, 3);

  const concat = path.join(work, 'concat.txt');
  await writeFile(concat, clips.map(file => "file '" + file.replace(/'/g, "'\\''") + "'").join('\n'));

  const silent = path.join(work, 'silent.mp4');
  // Re-encode the concatenated clips instead of stream-copying them. This
  // normalizes timestamps and avoids a malformed/empty-looking joined video.
  await run([
    '-y', '-f', 'concat', '-safe', '0', '-i', concat,
    '-an', '-c:v', 'libx264', '-preset', 'ultrafast', '-crf', '20',
    '-pix_fmt', 'yuv420p', '-movflags', '+faststart', silent,
  ]);

  const music = path.join(work, 'music.wav');
  await run([
    '-y', '-f', 'lavfi', '-i',
    'aevalsrc=0.045*sin(2*PI*110*t)+0.025*sin(2*PI*164.81*t)+0.02*sin(2*PI*220*t):s=44100:d=15',
    '-c:a', 'pcm_s16le', music,
  ]);

  const output = path.join(mediaDir, id + '.mp4');
  const voice = path.join(work, 'voice.wav');
  let hasVoice = false;
  try {
    await exec('espeak-ng', ['-v', 'en', '-s', '145', '-w', voice, topic.slice(0, 500)], { timeout: 30000 });
    hasVoice = existsSync(voice);
  } catch {}

  if (hasVoice) {
    await run([
      '-y', '-i', silent, '-i', music, '-i', voice,
      '-filter_complex', '[1:a]volume=0.18[m];[2:a]volume=1.0[v];[m][v]amix=inputs=2:duration=first[a]',
      '-map', '0:v:0', '-map', '[a]',
      '-c:v', 'copy', '-c:a', 'aac', '-shortest', '-movflags', '+faststart', output,
    ]);
  } else {
    await run([
      '-y', '-i', silent, '-i', music,
      '-map', '0:v:0', '-map', '1:a:0',
      '-c:v', 'copy', '-c:a', 'aac', '-shortest', '-movflags', '+faststart', output,
    ]);
  }

  const info = await stat(output);
  if (info.size < 50000) throw new Error('Rendered video is unexpectedly small; refusing to report success.');

  return {
    id,
    videoUrl: 'http://127.0.0.1:' + port + '/media/' + id + '.mp4',
    durationSeconds: 15,
    format: 'mp4',
    mode: 'animated-motion-graphics',
    narration: hasVoice,
    note: 'Free animated motion-graphics video. This is not photorealistic AI-generated footage.',
  };
}

const server = http.createServer(async (req, res) => {
  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'access-control-allow-origin': '*',
      'access-control-allow-methods': 'GET,POST,OPTIONS',
      'access-control-allow-headers': 'Content-Type',
    });
    return res.end();
  }

  const url = new URL(req.url, 'http://127.0.0.1');

  if (req.method === 'GET' && url.pathname === '/health') {
    return send(res, 200, {
      ok: true,
      service: 'super-ai-agent-termux-renderer',
      ffmpeg: true,
      realAiVideo: false,
      animatedVideo: true,
    });
  }

  if (req.method === 'POST' && url.pathname === '/api/render') {
    try {
      const body = await bodyJson(req);
      const topic = cleanText(body.topic);
      if (topic.length < 3) return send(res, 400, { error: 'Topic must contain at least 3 characters.' });
      const result = await render(topic);
      return send(res, 201, result);
    } catch (error) {
      return send(res, 500, {
        error: 'Local video rendering failed: ' + String(error.message || error).slice(0, 400),
      });
    }
  }

  if (req.method === 'GET' && url.pathname.startsWith('/media/')) {
    const name = path.basename(url.pathname.slice('/media/'.length));
    if (!/^[a-f0-9-]+\.mp4$/i.test(name)) return send(res, 400, { error: 'Invalid media name.' });
    const file = path.join(mediaDir, name);
    if (!existsSync(file)) return send(res, 404, { error: 'Video not found.' });
    res.writeHead(200, {
      'content-type': 'video/mp4',
      'content-length': String((await stat(file)).size),
      'access-control-allow-origin': '*',
    });
    return createReadStream(file).pipe(res);
  }

  return send(res, 404, { error: 'Not found.' });
});

server.listen(port, host, () => {
  console.log('Super AI Agent free animation renderer listening at http://' + host + ':' + port);
});
