import http from 'node:http';
import { randomUUID } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { mkdir, writeFile, stat } from 'node:fs/promises';
import { existsSync } from 'node:fs';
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

function send(res, status, data, type='application/json; charset=utf-8') {
  res.writeHead(status, { 'content-type': type, 'access-control-allow-origin': '*', 'access-control-allow-methods': 'GET,POST,OPTIONS', 'access-control-allow-headers': 'Content-Type' });
  res.end(type.startsWith('application/json') ? JSON.stringify(data) : data);
}
async function bodyJson(req) {
  let raw=''; for await (const chunk of req) { raw += chunk; if (raw.length > 20000) throw new Error('Request is too large.'); }
  return JSON.parse(raw || '{}');
}
async function run(args, timeout=120000) {
  await exec('ffmpeg', args, { timeout, maxBuffer: 8*1024*1024 });
}
function cleanText(value) {
  return String(value || '').replace(/[\r\n]+/g,' ').replace(/\s+/g,' ').trim().slice(0,500);
}
async function makeClip(text, caption, color, file, work) {
  const titleFile=path.join(work, path.basename(file,'.mp4')+'.txt');
  await writeFile(titleFile, text, 'utf8');
  const safeFont=existsSync(fontFile) ? ['drawtext=fontfile='+fontFile+':'] : ['drawtext='];
  const filter = "drawbox=x='mod(t*75\\,w)':y=0:w=5:h=ih:color=white@0.18:t=fill,"+
    safeFont[0]+"textfile="+titleFile+":fontcolor=white:fontsize=54:line_spacing=16:"+
    "x=(w-text_w)/2:y=(h-text_h)/2:box=1:boxcolor=black@0.34:boxborderw=28,"+
    "drawtext=text='"+caption.replace(/[^a-zA-Z0-9 ]/g,' ').slice(0,80)+"':fontcolor=white@0.78:fontsize=24:x=(w-text_w)/2:y=h*0.82";
  await run(['-y','-f','lavfi','-i',`color=c=${color}:s=720x1280:r=30:d=5`,'-vf',filter,'-an','-c:v','libx264','-preset','ultrafast','-pix_fmt','yuv420p','-movflags','+faststart',file]);
}
async function render(topic) {
  await mkdir(mediaDir,{recursive:true});
  const id=randomUUID();
  const work=path.join(mediaDir,id); await mkdir(work,{recursive:true});
  const words=topic.split(/\s+/).filter(Boolean);
  const title=words.slice(0,12).join(' ');
  const clips=[path.join(work,'1.mp4'),path.join(work,'2.mp4'),path.join(work,'3.mp4')];
  await makeClip(title,'YOUR IDEA • SUPER AI AGENT','#21164b',clips[0],work);
  await makeClip('A story begins with one idea','CREATIVE MOTION • ANIMATED TEXT','#102b45',clips[1],work);
  await makeClip('Made with Super AI Agent','YOUR VIDEO IS READY','#342044',clips[2],work);
  const concat=path.join(work,'concat.txt');
  await writeFile(concat,clips.map(p=>"file '"+p.replace(/'/g,"'\\''")+"'").join('\n'));
  const silent=path.join(work,'silent.mp4');
  await run(['-y','-f','concat','-safe','0','-i',concat,'-c','copy','-movflags','+faststart',silent]);
  const music=path.join(work,'music.wav');
  await run(['-y','-f','lavfi','-i','aevalsrc=0.045*sin(2*PI*110*t)+0.025*sin(2*PI*164.81*t)+0.02*sin(2*PI*220*t):s=44100:d=15','-c:a','pcm_s16le',music]);
  const output=path.join(mediaDir,id+'.mp4');
  const voice=path.join(work,'voice.wav');
  let hasVoice=false;
  try { await exec('espeak-ng',['-v','en','-s','145','-w',voice,topic.slice(0,500)],{timeout:30000}); hasVoice=existsSync(voice); } catch {}
  if (hasVoice) {
    await run(['-y','-i',silent,'-i',music,'-i',voice,'-filter_complex','[1:a]volume=0.18[m];[2:a]volume=1.0[v];[m][v]amix=inputs=2:duration=first[a]','-map','0:v:0','-map','[a]','-c:v','copy','-c:a','aac','-shortest','-movflags','+faststart',output]);
  } else {
    await run(['-y','-i',silent,'-i',music,'-map','0:v:0','-map','1:a:0','-c:v','copy','-c:a','aac','-shortest','-movflags','+faststart',output]);
  }
  return { id, videoUrl:'http://127.0.0.1:'+port+'/media/'+id+'.mp4', durationSeconds:15, format:'mp4', mode:'animated-motion-graphics', narration:hasVoice, note:'Free animated motion-graphics video. This is not photorealistic AI-generated footage.' };
}
const server=http.createServer(async(req,res)=>{
  if(req.method==='OPTIONS') { res.writeHead(204,{'access-control-allow-origin':'*','access-control-allow-methods':'GET,POST,OPTIONS','access-control-allow-headers':'Content-Type'}); return res.end(); }
  const url=new URL(req.url,'http://127.0.0.1');
  if(req.method==='GET'&&url.pathname==='/health') return send(res,200,{ok:true,service:'super-ai-agent-termux-renderer',ffmpeg:true,realAiVideo:false,animatedVideo:true});
  if(req.method==='POST'&&url.pathname==='/api/render') {
    try {
      const body=await bodyJson(req); const topic=cleanText(body.topic);
      if(topic.length<3) return send(res,400,{error:'Topic must contain at least 3 characters.'});
      const result=await render(topic);
      return send(res,201,result);
    } catch(error) { return send(res,500,{error:'Local video rendering failed: '+String(error.message||error).slice(0,400)}); }
  }
  if(req.method==='GET'&&url.pathname.startsWith('/media/')) {
    const name=path.basename(url.pathname.slice('/media/'.length));
    if(!/^[a-f0-9-]+\.mp4$/i.test(name)) return send(res,400,{error:'Invalid media name.'});
    const file=path.join(mediaDir,name);
    if(!existsSync(file)) return send(res,404,{error:'Video not found.'});
    res.writeHead(200,{'content-type':'video/mp4','content-length':String((await stat(file)).size),'access-control-allow-origin':'*'});
    return createReadStream(file).pipe(res);
  }
  return send(res,404,{error:'Not found.'});
});
server.listen(port,host,()=>console.log('Super AI Agent free animation renderer listening at http://'+host+':'+port));
