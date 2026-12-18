import express from 'express';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

const run = promisify(execFile);
const app = express();
app.use(express.json({ limit: '1mb' }));
const port = Number(process.env.PORT || 8090);
const ollamaUrl = (process.env.OLLAMA_URL || 'http://ollama:11434').replace(/\/$/, '');
const model = process.env.OLLAMA_MODEL || 'qwen2.5:3b';
const callbackSecret = process.env.PIPELINE_CALLBACK_SECRET || '';
const callbackBase = process.env.API_INTERNAL_URL || 'http://api:8080';
const publicBase = (process.env.PUBLIC_API_URL || 'http://localhost:8080').replace(/\/$/, '');
const mediaDir = process.env.MEDIA_DIR || '/media';
const maxWaitMs = Number(process.env.OLLAMA_TIMEOUT_MS || 300000);

app.get('/health', (_req, res) => res.json({ ok: true, service: 'cine-local-worker', model }));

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
          body: JSON.stringify({ model, stream: false }),
          signal: AbortSignal.timeout(900000)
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
    'You are Cine AI, a professional film writer and producer.',
    'Write a complete, engaging video narration and storyboard in the requested language.',
    'Return ONLY valid JSON with keys: title, language, logline, narration, scenes, songLyrics, musicDirection, captionText, facebookCaption.',
    'scenes must be an array of 5 to 10 objects with keys scene, visual, narration, seconds.',
    'songLyrics should be original lyrics if a full song is requested, otherwise empty string.',
    'Do not imitate any living artist. Do not claim stock footage or generated visuals are real.',
    'Topic: ' + project.topic, 'Language: ' + project.language,
    'Visual style: ' + project.visualStyle, 'Duration: ' + project.duration,
    'Music: ' + project.musicMode, 'Captions: ' + project.generateCaptions
  ].join('\n');
  const response = await fetch(ollamaUrl + '/api/generate', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ model, prompt, stream: false, format: 'json', options: { temperature: 0.7 } }),
    signal: AbortSignal.timeout(maxWaitMs)
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || 'Ollama request failed: HTTP ' + response.status);
  try { return JSON.parse(data.response); }
  catch { throw new Error('The local language model returned invalid JSON.'); }
}

function srtTime(seconds) {
  const ms = Math.max(0, Math.round(seconds * 1000));
  const h = String(Math.floor(ms / 3600000)).padStart(2,'0');
  const m = String(Math.floor(ms % 3600000 / 60000)).padStart(2,'0');
  const s = String(Math.floor(ms % 60000 / 1000)).padStart(2,'0');
  return h + ':' + m + ':' + s + ',' + String(ms % 1000).padStart(3,'0');
}

async function renderProject(project, plan) {
  await mkdir(mediaDir, { recursive: true });
  const id = project.id.replace(/[^a-zA-Z0-9_-]/g,'');
  const work = path.join(mediaDir, id);
  await mkdir(work, { recursive: true });
  const scenes = Array.isArray(plan.scenes) && plan.scenes.length ? plan.scenes.slice(0,12) : [{scene:1,visual:plan.logline,narration:plan.narration}];
  const targetDuration=project.duration==='5–10 min'?300:project.duration==='1–3 min'?120:project.duration==='30–60 sec'?45:90;
  const clips = [];
  const colors = ['#17213A','#252044','#18313A','#33213A','#1F2D42','#302B25'];
  for (let i=0;i<scenes.length;i++) {
    const scene=scenes[i];
    const file=path.join(work,'scene-'+i+'.txt');
    const title=String(scene.visual || scene.narration || ('Scene '+(i+1))).replace(/\s+/g,' ').slice(0,420);
    await writeFile(file,title,'utf8');
    const clip=path.join(work,'clip-'+i+'.mp4');
    const duration=Math.min(60,Math.max(6,Math.ceil(targetDuration/scenes.length)));
    const font=String(plan.language||project.language||'').toLowerCase().includes('hindi')?'/usr/share/fonts/truetype/noto/NotoSansDevanagari-Regular.ttf':(String(plan.language||project.language||'').toLowerCase().includes('urdu')||String(plan.language||project.language||'').toLowerCase().includes('arab'))?'/usr/share/fonts/truetype/noto/NotoSansArabic-Regular.ttf':'/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf';
    const filter="zoompan=z='min(zoom+0.0005,1.08)':d=1:s=1280x720:fps=24,drawtext=fontfile="+font+":textfile='"+file+"':fontcolor=white:fontsize=42:line_spacing=14:box=1:boxcolor=black@0.35:boxborderw=28:x=(w-text_w)/2:y=(h-text_h)/2";
    await run('ffmpeg',['-y','-f','lavfi','-i','color=c='+colors[i%colors.length]+':s=1280x720:r=24','-vf',filter,'-t',String(duration),'-an','-c:v','libx264','-pix_fmt','yuv420p',clip],{timeout:120000});
    clips.push(clip);
  }
  const list=path.join(work,'concat.txt');
  await writeFile(list,clips.map(f=>"file '"+f.replace(/'/g,"'\\''")+"'").join('\n'),'utf8');
  const silent=path.join(work,'silent.mp4');
  await run('ffmpeg',['-y','-f','concat','-safe','0','-i',list,'-c','copy',silent],{timeout:120000});
  const narration=String(plan.narration || scenes.map(s=>s.narration).filter(Boolean).join('. ') || plan.logline || project.topic);
  const voice=path.join(work,'voice.wav');
  const lang=String(plan.language || project.language || '').toLowerCase();
  const voiceName=lang.includes('urdu')?'ur':lang.includes('hindi')?'hi':lang.includes('arab')?'ar':lang.includes('spanish')?'es':lang.includes('french')?'fr':lang.includes('turkish')?'tr':'en';
  try { await run('espeak-ng',['-v',voiceName,'-s','145','-w',voice,narration],{timeout:120000}); }
  catch { await run('espeak-ng',['-v','en','-s','145','-w',voice,narration],{timeout:120000}); }
  const output=path.join(mediaDir,id+'.mp4');
  await run('ffmpeg',['-y','-i',silent,'-i',voice,'-f','lavfi','-t',String(targetDuration),'-i','sine=frequency=110:sample_rate=44100','-f','lavfi','-t',String(targetDuration),'-i','sine=frequency=164.81:sample_rate=44100','-filter_complex','[1:a]volume=1.0[voice];[2:a]volume=0.035[tone1];[3:a]volume=0.025[tone2];[tone1][tone2]amix=inputs=2:duration=longest[bed];[voice][bed]amix=inputs=2:duration=longest[a]','-map','0:v:0','-map','[a]','-c:v','copy','-c:a','aac','-t',String(targetDuration),'-movflags','+faststart',output],{timeout:180000});
  const captionFile=path.join(mediaDir,id+'.srt');
  const duration=Number((await run('ffprobe',['-v','error','-show_entries','format=duration','-of','default=noprint_wrappers=1:nokey=1',output])).stdout.trim()) || 30;
  await writeFile(captionFile,'1\n'+srtTime(0)+' --> '+srtTime(duration)+'\n'+narration.replace(/\n+/g,' ')+'\n','utf8');
  return { videoUrl: publicBase+'/media/'+id+'.mp4', captionsUrl: publicBase+'/media/'+id+'.srt', musicUrl: null };
}

async function callback(url, payload) {
  const response=await fetch(url,{method:'POST',headers:{'content-type':'application/json',authorization:'Bearer '+callbackSecret},body:JSON.stringify(payload),signal:AbortSignal.timeout(30000)});
  if(!response.ok) throw new Error('Backend callback failed: HTTP '+response.status);
}
app.post('/jobs', async (req,res) => {
  const {event,callbackUrl,project}=req.body||{};
  if(event!=='cine.project.created'||!project?.id||!project?.topic) return res.status(400).json({error:'Invalid project job.'});
  if(!callbackSecret) return res.status(503).json({error:'Configure PIPELINE_CALLBACK_SECRET.'});
  const url=callbackUrl || callbackBase+'/api/internal/projects/'+project.id+'/result';
  res.status(202).json({status:'processing',jobId:'local-'+project.id});
  try {
    const plan=await createPlan(project);
    const media=await renderProject(project,plan);
    await callback(url,{status:'ready_for_review',...media,script:plan,postCaption:plan.facebookCaption||''});
  } catch(error) {
    try { await callback(url,{status:'generation_error',error:error.message}); } catch {}
    console.error('Project job failed',project.id,error);
  }
});
app.listen(port,()=>console.log('Cine local worker listening on '+port+' using '+model));
