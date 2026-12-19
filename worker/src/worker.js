import express from 'express';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdir, writeFile, stat, readFile } from 'node:fs/promises';
import { createReadStream } from 'node:fs';
import { timingSafeEqual } from 'node:crypto';
import path from 'node:path';

const run = promisify(execFile);
const app = express();
app.use(express.json({ limit: '1mb' }));
const port = Number(process.env.PORT || 8090);
const ollamaUrl = (process.env.OLLAMA_URL || 'http://ollama:11434').replace(/\/+$/, '');
const model = process.env.OLLAMA_MODEL || 'qwen2.5:3b';
const callbackSecret = process.env.PIPELINE_CALLBACK_SECRET || '';
const webhookSecret = process.env.AI_PIPELINE_WEBHOOK_SECRET || callbackSecret;
const authMatches = (provided, expected) => {
  if (!provided || !expected) return false;
  const a = Buffer.from(provided), b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
};
const callbackBase = process.env.API_INTERNAL_URL || 'http://api:8080';
const publicBase = (process.env.PUBLIC_API_URL || 'http://localhost:8080').replace(/\/+$/, '');
const mediaDir = process.env.MEDIA_DIR || '/media';
const maxWaitMs = Number(process.env.OLLAMA_TIMEOUT_MS || 300000);
const falKey = process.env.FAL_KEY || '';
const videoModel = process.env.FAL_VIDEO_MODEL || 'fal-ai/veo3.1';
const elevenKey = process.env.ELEVENLABS_API_KEY || '';
const voiceId = process.env.ELEVENLABS_VOICE_ID || '';
const voiceModel = process.env.ELEVENLABS_TTS_MODEL || 'eleven_multilingual_v2';
const musicModel = process.env.ELEVENLABS_MUSIC_MODEL || 'music_v2_5';

app.get('/health', (_req, res) => res.json({
  ok: true, service: 'cine-ai-media-worker', model,
  capabilities: { realisticVideo: Boolean(falKey), originalMusic: Boolean(elevenKey), advancedVoice: Boolean(elevenKey && voiceId) }
}));

let modelReady = false;
async function ensureOllamaModel() {
  if (modelReady) return;
  let lastError;
  for (let attempt = 0; attempt < 60; attempt++) {
    try {
      const health = await fetch(ollamaUrl + '/api/tags', { signal: AbortSignal.timeout(10000) });
      if (!health.ok) throw new Error('Ollama health check returned HTTP ' + health.status);
      const data = await health.json();
      const models = (data.models || []).map(item => item.name);
      if (!models.some(name => name === model || name.startsWith(model + ':'))) {
        const pull = await fetch(ollamaUrl + '/api/pull', {
          method: 'POST', headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ model, stream: false }), signal: AbortSignal.timeout(900000)
        });
        const result = await pull.json().catch(() => ({}));
        if (!pull.ok) throw new Error(result.error || 'Could not download Ollama model ' + model);
      }
      modelReady = true;
      return;
    } catch (error) {
      lastError = error;
      if (attempt === 59) break;
      await new Promise(resolve => setTimeout(resolve, 2000));
    }
  }
  throw new Error('Local AI service did not become ready: ' + (lastError?.message || 'timeout'));
}

async function createPlan(project) {
  await ensureOllamaModel();
  const prompt = [
    'You are a professional film writer, music director and producer.',
    'Return ONLY valid JSON with keys: title, language, logline, narration, scenes, songLyrics, musicDirection, captionText, facebookCaption.',
    'scenes must be an array of 5 to 10 objects with keys scene, visual, narration, seconds.',
    'For each visual write a photorealistic, cinematic text-to-video prompt with subject, action, setting, lighting, camera movement, lens and mood. Maintain character and location continuity across scenes.',
    'Write genuinely original lyrics when a full song is requested; do not imitate any living artist or existing song.',
    'Topic: ' + project.topic, 'Language: ' + project.language, 'Visual style: ' + project.visualStyle,
    'Requested runtime: ' + targetDurationForProject(project) + ' seconds. Write enough narration for approximately 130 spoken words per minute.', 'Duration: ' + project.duration, 'Music: ' + project.musicMode, 'Captions: ' + project.generateCaptions
  ].join('\n');
  const response = await fetch(ollamaUrl + '/api/generate', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ model, prompt, stream: false, format: 'json', options: { temperature: 0.7 } }),
    signal: AbortSignal.timeout(maxWaitMs)
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || 'Ollama request failed: HTTP ' + response.status);
  try { return JSON.parse(data.response); } catch { throw new Error('The local language model returned invalid JSON.'); }
}

function targetDurationForProject(project) {
  if (project.duration === '5–10 min') return 300;
  if (project.duration === '1–3 min') return 120;
  if (project.duration === '30–60 sec') return 45;
  return 90;
}
function srtTime(seconds) {
  const ms = Math.max(0, Math.round(seconds * 1000));
  const h = String(Math.floor(ms / 3600000)).padStart(2, '0');
  const m = String(Math.floor(ms % 3600000 / 60000)).padStart(2, '0');
  const s = String(Math.floor(ms % 60000 / 1000)).padStart(2, '0');
  return h + ':' + m + ':' + s + ',' + String(ms % 1000).padStart(3, '0');
}
function languageCode(value='') {
  const lang = String(value).toLowerCase();
  if (lang.includes('urdu')) return 'ur';
  if (lang.includes('hindi')) return 'hi';
  if (lang.includes('arab')) return 'ar';
  if (lang.includes('spanish')) return 'es';
  if (lang.includes('french')) return 'fr';
  if (lang.includes('turkish')) return 'tr';
  return 'en';
}
async function uploadToApi(source, projectId, filename) {
  const response = await fetch(callbackBase + '/api/internal/media/' + encodeURIComponent(projectId) + '/' + encodeURIComponent(filename), {
    method: 'PUT',
    headers: { authorization: 'Bearer ' + callbackSecret, 'content-type': 'application/octet-stream' },
    body: createReadStream(source),
    duplex: 'half',
    signal: AbortSignal.timeout(600000)
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error('API media upload failed for ' + filename + ': ' + (result.error || 'HTTP ' + response.status));
}
async function downloadTo(url, destination) {
  const response = await fetch(url, { signal: AbortSignal.timeout(180000) });
  if (!response.ok) throw new Error('Media download failed with HTTP ' + response.status);
  const bytes = Buffer.from(await response.arrayBuffer());
  if (!bytes.length) throw new Error('Provider returned an empty media file.');
  await writeFile(destination, bytes);
}
async function falVideo(prompt, destination) {
  if (!falKey) throw new Error('Realistic AI video requires FAL_KEY. Configure it in the server environment.');
  const submit = await fetch('https://queue.fal.run/' + videoModel, {
    method: 'POST',
    headers: { authorization: 'Key ' + falKey, 'content-type': 'application/json' },
    body: JSON.stringify({ prompt, resolution: process.env.FAL_VIDEO_RESOLUTION || '720p', generate_audio: false }),
    signal: AbortSignal.timeout(45000)
  });
  const job = await submit.json().catch(() => ({}));
  if (!submit.ok || !job.status_url || !job.response_url) throw new Error(job.detail || job.error || 'Video provider rejected the generation request (HTTP ' + submit.status + ').');
  const deadline = Date.now() + Number(process.env.FAL_VIDEO_TIMEOUT_MS || 900000);
  while (Date.now() < deadline) {
    await new Promise(resolve => setTimeout(resolve, 5000));
    const statusResponse = await fetch(job.status_url, { headers: { authorization: 'Key ' + falKey }, signal: AbortSignal.timeout(20000) });
    const status = await statusResponse.json().catch(() => ({}));
    if (!statusResponse.ok) throw new Error('Video generation status check failed.');
    if (status.status === 'COMPLETED') {
      const resultResponse = await fetch(job.response_url, { headers: { authorization: 'Key ' + falKey }, signal: AbortSignal.timeout(45000) });
      const result = await resultResponse.json().catch(() => ({}));
      const url = result.video?.url || result.output?.video?.url;
      if (!resultResponse.ok || !url) throw new Error(result.detail || result.error || 'Video provider completed without a video file.');
      await downloadTo(url, destination);
      return;
    }
    if (status.status === 'FAILED') throw new Error(status.error || 'Video generation failed.');
  }
  throw new Error('Video generation timed out. Check your fal.ai queue and billing dashboard.');
}
async function elevenLabsSpeech(text, destination) {
  if (!elevenKey || !voiceId) throw new Error('Advanced voice generation requires ELEVENLABS_API_KEY and ELEVENLABS_VOICE_ID.');
  const sentences = String(text || '').match(/[^.!?؟۔]+[.!?؟۔]?/gu) || [String(text || '')];
  const chunks = [];
  let current = '';
  for (const sentence of sentences) {
    if (sentence.length > 4500) {
      if (current.trim()) chunks.push(current.trim());
      current = '';
      for (let i = 0; i < sentence.length; i += 4000) chunks.push(sentence.slice(i, i + 4000).trim());
    } else if ((current + sentence).length > 4500) {
      if (current.trim()) chunks.push(current.trim());
      current = sentence;
    } else current += sentence;
  }
  if (current.trim()) chunks.push(current.trim());
  if (!chunks.length) throw new Error('Narration script is empty.');
  const folder = path.dirname(destination);
  const parts = [];
  for (let i = 0; i < chunks.length; i++) {
    const response = await fetch('https://api.elevenlabs.io/v1/text-to-speech/' + encodeURIComponent(voiceId) + '?output_format=mp3_44100_128', {
      method: 'POST', headers: { 'xi-api-key': elevenKey, 'content-type': 'application/json' },
      body: JSON.stringify({ text: chunks[i], model_id: voiceModel, voice_settings: { stability: 0.48, similarity_boost: 0.78, style: 0.35, use_speaker_boost: true } }),
      signal: AbortSignal.timeout(180000)
    });
    if (!response.ok) {
      const detail = await response.text().catch(() => '');
      throw new Error('ElevenLabs voice generation failed on narration part ' + (i + 1) + ' (HTTP ' + response.status + '): ' + detail.slice(0, 300));
    }
    const part = path.join(folder, 'narration-part-' + i + '.mp3');
    await writeFile(part, Buffer.from(await response.arrayBuffer()));
    parts.push(part);
  }
  if (parts.length === 1) { await writeFile(destination, await readFile(parts[0])); return; }
  const list = path.join(folder, 'narration-concat.txt');
  await writeFile(list, parts.map(file => "file '" + file.replace(/'/g, "'\\''") + "'").join('\n'), 'utf8');
  await run('ffmpeg', ['-y', '-f', 'concat', '-safe', '0', '-i', list, '-c:a', 'libmp3lame', '-q:a', '3', destination], { timeout: 180000 });
}
async function elevenLabsMusic(project, plan, destination) {
  if (!elevenKey) throw new Error('Original song generation requires ELEVENLABS_API_KEY.');
  const fullSong = /full song|both/i.test(project.musicMode || '');
  const prompt = [
    'Create a completely original, professionally produced ' + (fullSong ? 'song with lead vocals' : 'instrumental soundtrack'),
    'for this film: ' + project.topic,
    'Style and arrangement: ' + (plan.musicDirection || 'cinematic orchestral and modern atmospheric production'),
    'Language: ' + (plan.language || project.language || 'English'),
    fullSong ? 'Use these original lyrics, preserving the language and words as closely as possible: ' + (plan.songLyrics || '') : 'No vocals, instrumental only.',
    'Do not imitate any known artist, band, track, melody or copyrighted recording.'
  ].join('\n');
  const duration = Math.min(600000, Math.max(targetDurationForProject(project) * 1000, Number(process.env.ELEVENLABS_MUSIC_LENGTH_MS || 0)));
  const response = await fetch('https://api.elevenlabs.io/v1/music?output_format=mp3_44100_128', {
    method: 'POST', headers: { 'xi-api-key': elevenKey, 'content-type': 'application/json' },
    body: JSON.stringify({ prompt, music_length_ms: duration, model_id: musicModel }),
    signal: AbortSignal.timeout(300000)
  });
  if (!response.ok) {
    const detail = await response.text().catch(() => '');
    throw new Error('ElevenLabs music generation failed (HTTP ' + response.status + '): ' + detail.slice(0, 300));
  }
  await writeFile(destination, Buffer.from(await response.arrayBuffer()));
}

async function renderProject(project, plan) {
  await mkdir(mediaDir, { recursive: true });
  const id = project.id.replace(/[^a-zA-Z0-9_-]/g, '');
  const work = path.join(mediaDir, id);
  await mkdir(work, { recursive: true });
  const scenes = Array.isArray(plan.scenes) && plan.scenes.length ? plan.scenes.slice(0, 10) : [{ scene: 1, visual: plan.logline, narration: plan.narration }];
  const clips = [];
  const captions = [];
  const targetDuration = targetDurationForProject(project);
  const clipCount = Math.ceil(targetDuration / 8);
  let cursor = 0;
  for (let i = 0; i < clipCount; i++) {
    const scene = scenes[Math.floor(i * scenes.length / clipCount)];
    const shotTypes = ['wide establishing shot', 'medium tracking shot', 'close-up detail shot', 'low-angle moving shot', 'aerial cinematic shot'];
    const prompt = String(scene.visual || scene.narration || project.topic).slice(0, 1500) +
      '. Camera direction: ' + shotTypes[i % shotTypes.length] + '. Shot variation ' + (i + 1) +
      '. Photorealistic live-action cinematic footage, coherent physical motion, realistic materials and lighting, professional camera movement. No text, no subtitles, no logos.';
    const rawClip = path.join(work, 'scene-' + i + '-raw.mp4');
    const clip = path.join(work, 'scene-' + i + '.mp4');
    await falVideo(prompt, rawClip);
    // Normalize every provider clip before concat: models may return different sizes,
    // frame rates, codecs, or pixel formats, which otherwise break concat demuxing.
    await run('ffmpeg', ['-y', '-i', rawClip, '-vf', 'scale=1280:720:force_original_aspect_ratio=decrease,pad=1280:720:(ow-iw)/2:(oh-ih)/2,fps=30,format=yuv420p', '-an', '-c:v', 'libx264', '-preset', 'veryfast', '-movflags', '+faststart', clip], { timeout: 180000 });
    clips.push(clip);
    const duration = Number((await run('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=noprint_wrappers=1:nokey=1', clip])).stdout.trim());
    if (!Number.isFinite(duration) || duration <= 0) throw new Error('Generated scene ' + (i + 1) + ' is not a valid video file.');
    const line = String(scene.narration || '').trim();
    const captionStart = Math.min(targetDuration, cursor);
    const captionEnd = Math.min(targetDuration, cursor + duration);
    if (line && project.generateCaptions && captionEnd > captionStart) captions.push({ start: captionStart, end: captionEnd, text: line });
    cursor += duration;
  }
  const list = path.join(work, 'concat.txt');
  await writeFile(list, clips.map(file => "file '" + file.replace(/'/g, "'\\''") + "'").join('\n'), 'utf8');
  const silent = path.join(work, 'video-only.mp4');
  await run('ffmpeg', ['-y', '-f', 'concat', '-safe', '0', '-i', list, '-vf', 'tpad=stop_mode=clone:stop_duration=' + String(targetDuration), '-c:v', 'libx264', '-preset', 'veryfast', '-pix_fmt', 'yuv420p', '-an', '-t', String(targetDuration), silent], { timeout: 300000 });
  const narration = String(plan.narration || scenes.map(s => s.narration).filter(Boolean).join('. ') || plan.logline || project.topic);
  const voice = path.join(work, 'narration.mp3');
  await elevenLabsSpeech(narration, voice);
  const music = path.join(work, 'original-song.mp3');
  const musicMode = project.musicMode || 'Both';
  const hasMusic = !/none|off|no music/i.test(musicMode);
  if (hasMusic) await elevenLabsMusic(project, plan, music);
  const output = path.join(mediaDir, id + '.mp4');
  const args = ['-y', '-i', silent, '-i', voice];
  if (hasMusic) args.push('-stream_loop', '-1', '-i', music);
  const filter = hasMusic
    ? '[1:a]apad=whole_dur=' + targetDuration + ',atrim=duration=' + targetDuration + ',volume=1.0[voice];[2:a]volume=0.22,apad=whole_dur=' + targetDuration + ',atrim=duration=' + targetDuration + '[music];[voice][music]amix=inputs=2:duration=longest:dropout_transition=2,atrim=duration=' + targetDuration + '[a]'
    : '[1:a]apad=whole_dur=' + targetDuration + ',atrim=duration=' + targetDuration + ',volume=1.0[a]';
  args.push('-filter_complex', filter, '-map', '0:v:0', '-map', '[a]', '-c:v', 'copy', '-c:a', 'aac', '-t', String(targetDuration), '-movflags', '+faststart', output);
  await run('ffmpeg', args, { timeout: 300000 });
  const outputInfo = JSON.parse((await run('ffprobe', ['-v', 'error', '-show_entries', 'format=duration,size:stream=codec_type,codec_name,width,height', '-of', 'json', output])).stdout);
  const outputStats = await stat(output);
  const outputDuration = Number(outputInfo.format?.duration);
  const streamTypes = (outputInfo.streams || []).map(stream => stream.codec_type);
  if (outputStats.size < 100000 || !Number.isFinite(outputDuration) || outputDuration < targetDuration - 1 || outputDuration > targetDuration + 2 || !streamTypes.includes('video') || !streamTypes.includes('audio')) {
    throw new Error('Final MP4 validation failed: expected about ' + targetDuration + ' seconds with both video and audio streams.');
  }
  const captionsFile = path.join(mediaDir, id + '.srt');
  if (project.generateCaptions) {
    const srt = captions.map((item, index) => (index + 1) + '\n' + srtTime(item.start) + ' --> ' + srtTime(item.end) + '\n' + item.text.replace(/\n+/g, ' ') + '\n').join('\n');
    await writeFile(captionsFile, srt, 'utf8');
  }
  // Render locally on the worker, then persist finished deliverables on the API disk.
  // Docker Compose already shares /media; Render uses separate filesystems.
  if (process.env.MEDIA_UPLOAD_REQUIRED === 'true') {
    await uploadToApi(output, id, 'video.mp4');
    if (project.generateCaptions) await uploadToApi(captionsFile, id, 'captions.srt');
    if (hasMusic) await uploadToApi(music, id, 'original-song.mp3');
  }
  return {
    videoUrl: publicBase + '/media/' + id + '.mp4',
    ...(project.generateCaptions ? { captionsUrl: publicBase + '/media/' + id + '.srt' } : {}),
    ...(hasMusic ? { musicUrl: publicBase + '/media/' + id + '/original-song.mp3' } : {}),
    script: { ...plan, mediaGeneration: { videoProvider: 'fal', videoModel, voiceProvider: 'elevenlabs', voiceModel, musicProvider: hasMusic ? 'elevenlabs' : null, musicModel: hasMusic ? musicModel : null, generatedScenes: clips.length, actualDurationSeconds: targetDuration } }
  };
}

async function callback(url, payload) {
  const response = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + callbackSecret }, body: JSON.stringify(payload), signal: AbortSignal.timeout(30000) });
  if (!response.ok) throw new Error('Backend callback failed: HTTP ' + response.status);
}
app.post('/jobs', async (req, res) => {
  if (!authMatches((req.get('authorization') || '').replace(/^Bearer\s+/i, ''), webhookSecret)) return res.status(401).json({ error: 'Unauthorized pipeline request.' });
  const { event, callbackUrl, project } = req.body || {};
  if (event !== 'cine.project.created' || !project?.id || !project?.topic) return res.status(400).json({ error: 'Invalid project job.' });
  if (!callbackSecret || !webhookSecret) return res.status(503).json({ error: 'Configure PIPELINE_CALLBACK_SECRET and AI_PIPELINE_WEBHOOK_SECRET.' });
  const missing = [];
  if (!falKey) missing.push('FAL_KEY (realistic AI video)');
  if (!elevenKey) missing.push('ELEVENLABS_API_KEY (original music and advanced voice)');
  if (!voiceId) missing.push('ELEVENLABS_VOICE_ID (narration voice)');
  if (missing.length) return res.status(503).json({ error: 'Media providers are not configured: ' + missing.join(', ') });
  const url = callbackUrl || callbackBase + '/api/internal/projects/' + project.id + '/result';
  res.status(202).json({ status: 'processing', jobId: 'cine-' + project.id });
  try {
    const plan = await createPlan(project);
    const media = await renderProject(project, plan);
    await callback(url, { status: 'ready_for_review', ...media, postCaption: plan.facebookCaption || '' });
  } catch (error) {
    try { await callback(url, { status: 'generation_error', error: error.message }); } catch {}
    console.error('Project job failed', project.id, error);
  }
});
app.listen(port, () => console.log('Cine AI media worker listening on ' + port + ' using ' + model));
