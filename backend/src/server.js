import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import { randomUUID, timingSafeEqual } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

const app = express();
const port = Number(process.env.PORT || 8080);
const dataFile = path.resolve(process.cwd(), process.env.DATA_FILE || './data/projects.json');
const mediaDir = path.resolve(process.env.MEDIA_DIR || './media');
app.use('/media', express.static(mediaDir, { fallthrough: false, maxAge: '1d' }));
app.use(cors({ origin: process.env.APP_ORIGIN || '*' }));
app.use(express.json({ limit: '2mb' }));

// Render runs behind a trusted reverse proxy. Use the forwarded client IP for basic throttling.
app.set('trust proxy', 1);
const aiRateLimit = (maxRequests = 10, windowMs = 10 * 60 * 1000) => {
  const hits = new Map();
  return (req, res, next) => {
    const now = Date.now();
    const key = req.ip || req.socket.remoteAddress || 'unknown';
    let entry = hits.get(key);
    if (!entry || now >= entry.resetAt) {
      entry = { count: 0, resetAt: now + windowMs };
      hits.set(key, entry);
    }
    entry.count += 1;
    for (const [ip, value] of hits) {
      if (now >= value.resetAt) hits.delete(ip);
    }
    res.set('RateLimit-Limit', String(maxRequests));
    res.set('RateLimit-Remaining', String(Math.max(0, maxRequests - entry.count)));
    res.set('RateLimit-Reset', String(Math.ceil(entry.resetAt / 1000)));
    if (entry.count > maxRequests) {
      return res.status(429).json({ error: 'Too many AI requests from this network. Please wait a few minutes and try again.' });
    }
    next();
  };
};
const limitAiRequests = aiRateLimit(10, 10 * 60 * 1000);

const choices = {
  language: ['Auto choose','English','Urdu','Hindi','Arabic','Spanish','French','Turkish'],
  visualStyle: ['Auto style','Realistic','Cinematic','Documentary','Animation'],
  duration: ['Auto','30–60 sec','1–3 min','5–10 min'],
  musicMode: ['Background music','Full song with lyrics','Both']
};
const readAll = async () => {
  try { return JSON.parse(await readFile(dataFile, 'utf8')); }
  catch (e) { if (e.code === 'ENOENT') return []; throw e; }
};
const writeAll = async (items) => {
  await mkdir(path.dirname(dataFile), { recursive: true });
  await writeFile(dataFile, JSON.stringify(items, null, 2), { mode: 0o600 });
};
const safe = ({ internalError, ...project }) => project;
const authMatches = (provided, expected) => {
  if (!provided || !expected) return false;
  const a = Buffer.from(provided), b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
};
const bearer = (req) => (req.get('authorization') || '').replace(/^Bearer\s+/i, '');
function validateProject(body = {}) {
  if (typeof body.topic !== 'string' || body.topic.trim().length < 3 || body.topic.trim().length > 2000) return 'Topic must be 3–2000 characters.';
  for (const [key, allowed] of Object.entries(choices)) if (body[key] && !allowed.includes(body[key])) return 'Invalid ' + key + '.';
  if (body.autoPost && body.requireApproval) return 'Choose either automatic publishing or approval-before-publishing.';
  return null;
}
async function updateProject(id, patch) {
  const all = await readAll();
  const index = all.findIndex((p) => p.id === id);
  if (index < 0) return null;
  all[index] = { ...all[index], ...patch, updatedAt: new Date().toISOString() };
  await writeAll(all);
  return all[index];
}
async function publishToFacebook(project) {
  if (process.env.ENABLE_FACEBOOK_PUBLISHING !== 'true' || !process.env.META_PAGE_ID || !process.env.META_PAGE_ACCESS_TOKEN) {
    throw new Error('Facebook publishing is not configured on the server.');
  }
  if (!project.videoUrl || !/^https:\/\//i.test(project.videoUrl)) throw new Error('A public HTTPS videoUrl is required before publishing.');
  const version = process.env.META_GRAPH_VERSION || 'v23.0';
  const endpoint = `https://graph.facebook.com/${version}/${process.env.META_PAGE_ID}/videos`;
  const form = new URLSearchParams({
    file_url: project.videoUrl,
    description: project.postCaption || project.topic,
    access_token: process.env.META_PAGE_ACCESS_TOKEN
  });
  const response = await fetch(endpoint, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: form });
  const result = await response.json().catch(() => ({}));
  if (!response.ok || result.error) throw new Error(result.error?.message || 'Facebook API rejected the video.');
  return result.id;
}
async function dispatchPipeline(project) {
  const endpoint = process.env.AI_PIPELINE_WEBHOOK_URL;
  if (!endpoint) return;
  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...(process.env.AI_PIPELINE_WEBHOOK_SECRET ? { authorization: 'Bearer ' + process.env.AI_PIPELINE_WEBHOOK_SECRET } : {}) },
      body: JSON.stringify({ event: 'cine.project.created', callbackUrl: (process.env.API_INTERNAL_URL || process.env.PUBLIC_API_URL) ? (process.env.API_INTERNAL_URL || process.env.PUBLIC_API_URL) + '/api/internal/projects/' + project.id + '/result' : undefined, project: safe(project) }),
      signal: AbortSignal.timeout(20000)
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(result.error || 'AI pipeline webhook failed with HTTP ' + response.status);
    await updateProject(project.id, { status: result.status || 'processing', pipelineJobId: result.jobId || null });
  } catch (error) {
    await updateProject(project.id, { status: 'integration_error', error: error.message });
  }
}


const chatModes = {
 general:'You are Cine AI, a helpful multilingual assistant. Answer clearly, accurately and in the user\'s language.',
 writing:'You are an expert writing assistant. Produce polished writing and adapt tone to the request.',
 coding:'You are a senior software engineer. Write maintainable code and flag security concerns.',
 research:'You are a careful research assistant. Separate verified facts from uncertainty.'
};
function getChatProvider(requested) {
 const provider=requested || process.env.DEFAULT_AI_PROVIDER || (process.env.GEMINI_API_KEY?'gemini':process.env.OPENAI_API_KEY?'openai':process.env.ANTHROPIC_API_KEY?'anthropic':'ollama');
 if(!['gemini','openai','anthropic','ollama'].includes(provider)) throw new Error('Unsupported AI provider.');
 if(provider==='gemini'&&!process.env.GEMINI_API_KEY) throw new Error('Gemini is not configured. Add GEMINI_API_KEY to backend environment.');
 if(provider==='openai'&&!process.env.OPENAI_API_KEY) throw new Error('OpenAI is not configured. Add OPENAI_API_KEY to backend environment.');
 if(provider==='anthropic'&&!process.env.ANTHROPIC_API_KEY) throw new Error('Claude is not configured. Add ANTHROPIC_API_KEY to backend environment.');
 return provider;
}
async function callChatProvider(provider,model,messages,mode) {
 const system=chatModes[mode]||chatModes.general;
 if(provider==='gemini') {
  const chosen=model||process.env.GEMINI_MODEL||'gemini-3.5-flash-lite';
  const contents=messages.map(message=>({role:message.role==='assistant'?'model':'user',parts:[{text:message.content}]}));
  const response=await fetch('https://generativelanguage.googleapis.com/v1beta/models/'+encodeURIComponent(chosen)+':generateContent',{
   method:'POST',
   headers:{'content-type':'application/json','x-goog-api-key':process.env.GEMINI_API_KEY},
   body:JSON.stringify({systemInstruction:{parts:[{text:system}]},contents,generationConfig:{temperature:0.7}}),
   signal:AbortSignal.timeout(90000)
  });
  const data=await response.json().catch(()=>({}));
  if(!response.ok) throw new Error(data.error?.message||'Gemini request failed ('+response.status+').');
  const text=(data.candidates?.[0]?.content?.parts||[]).map(part=>part.text||'').join('\\n');
  if(!text) throw new Error('Gemini returned no text. Try again or check the API key quota.');
  return {text,model:chosen};
 }
 if(provider==='openai') {
  const response=await fetch(process.env.OPENAI_BASE_URL||'https://api.openai.com/v1/chat/completions',{method:'POST',headers:{'content-type':'application/json',authorization:'Bearer '+process.env.OPENAI_API_KEY},body:JSON.stringify({model:model||process.env.OPENAI_CHAT_MODEL||'gpt-4.1-mini',messages:[{role:'system',content:system},...messages],temperature:0.7}),signal:AbortSignal.timeout(90000)});
  const data=await response.json().catch(()=>({})); if(!response.ok) throw new Error(data.error?.message||'OpenAI request failed ('+response.status+').');
  return {text:data.choices?.[0]?.message?.content||'',model:data.model||model||process.env.OPENAI_CHAT_MODEL||'gpt-4.1-mini'};
 }
 if(provider==='anthropic') {
  const chosen=model||process.env.ANTHROPIC_CHAT_MODEL||'claude-sonnet-4-20250514';
  const response=await fetch('https://api.anthropic.com/v1/messages',{method:'POST',headers:{'content-type':'application/json','x-api-key':process.env.ANTHROPIC_API_KEY,'anthropic-version':'2023-06-01'},body:JSON.stringify({model:chosen,max_tokens:4096,system,messages}),signal:AbortSignal.timeout(90000)});
  const data=await response.json().catch(()=>({})); if(!response.ok) throw new Error(data.error?.message||'Claude request failed ('+response.status+').');
  return {text:(data.content||[]).filter(x=>x.type==='text').map(x=>x.text).join('\\n'),model:data.model||chosen};
 }
 const chosen=model||process.env.OLLAMA_MODEL||'qwen2.5:3b';
 const response=await fetch((process.env.OLLAMA_URL||'http://localhost:11434').replace(new RegExp('/+$'), '')+'/api/chat',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({model:chosen,stream:false,messages:[{role:'system',content:system},...messages]}),signal:AbortSignal.timeout(120000)});
 const data=await response.json().catch(()=>({})); if(!response.ok) throw new Error(data.error||'Ollama request failed ('+response.status+').');
 return {text:data.message?.content||'',model:data.model||chosen};
}
app.get('/health', (_req, res) => res.json({ ok: true, service: 'cine-ai-api', version: '1.0.0' }));
app.get('/api/projects', async (_req, res, next) => {
  try { res.json((await readAll()).map(safe)); } catch (e) { next(e); }
});
app.post('/api/projects', async (req, res, next) => {
  try {
    const issue = validateProject(req.body);
    if (issue) return res.status(400).json({ error: issue });
    if (!process.env.AI_PIPELINE_WEBHOOK_URL) {
      return res.status(503).json({ error: 'Video rendering is not configured. No project was created. Configure a rendering worker before trying again.' });
    }
    const project = {
      id: randomUUID(), topic: req.body.topic.trim(), title: req.body.topic.trim().slice(0, 90),
      language: req.body.language || 'Auto choose', visualStyle: req.body.visualStyle || 'Auto style',
      duration: req.body.duration || 'Auto', musicMode: req.body.musicMode || 'Both',
      generateCaptions: req.body.generateCaptions !== false,
      publishToFacebook: Boolean(req.body.publishToFacebook), autoPost: Boolean(req.body.autoPost),
      requireApproval: req.body.requireApproval !== false,
      status: 'queued',
      createdAt: new Date().toISOString()
    };
    const all = await readAll();
    all.unshift(project);
    await writeAll(all);
    res.status(201).json(safe(project));
    if (process.env.AI_PIPELINE_WEBHOOK_URL) void dispatchPipeline(project);
  } catch (e) { next(e); }
});
app.get('/api/projects/:id', async (req, res, next) => {
  try {
    const p = (await readAll()).find((x) => x.id === req.params.id);
    if (!p) return res.status(404).json({ error: 'Project not found.' });
    res.json(safe(p));
  } catch (e) { next(e); }
});
app.post('/api/projects/:id/approve', async (req, res, next) => {
  try {
    const p = (await readAll()).find((x) => x.id === req.params.id);
    if (!p) return res.status(404).json({ error: 'Project not found.' });
    if (!p.publishToFacebook) return res.status(409).json({ error: 'Facebook publishing was not selected.' });
    if (!p.videoUrl) return res.status(409).json({ error: 'Video is not ready for review yet.' });
    const updated = await updateProject(p.id, { approvedAt: new Date().toISOString(), status: 'approved' });
    res.json(safe(updated));
  } catch (e) { next(e); }
});
app.post('/api/projects/:id/publish', async (req, res, next) => {
  try {
    let p = (await readAll()).find((x) => x.id === req.params.id);
    if (!p) return res.status(404).json({ error: 'Project not found.' });
    if (!p.publishToFacebook) return res.status(409).json({ error: 'Facebook publishing was not selected.' });
    if (p.requireApproval && !p.approvedAt) return res.status(409).json({ error: 'Approval is required before publishing.' });
    if (!p.videoUrl) return res.status(409).json({ error: 'Video is not ready.' });
    const postId = await publishToFacebook(p);
    p = await updateProject(p.id, { status: 'published', facebookPostId: postId, publishedAt: new Date().toISOString() });
    res.json(safe(p));
  } catch (e) { res.status(503).json({ error: e.message }); }
});
// Called by your private AI worker after rendering. Protect this endpoint with a long random secret.
app.post('/api/internal/projects/:id/result', async (req, res, next) => {
  try {
    if (!authMatches(bearer(req), process.env.PIPELINE_CALLBACK_SECRET)) return res.status(401).json({ error: 'Unauthorized callback.' });
    const { status, videoUrl, musicUrl, captionsUrl, postCaption, script, error } = req.body || {};
    if (videoUrl && !/^https?:\/\//i.test(videoUrl)) return res.status(400).json({ error: 'videoUrl must use HTTP(S).' });
    let p = await updateProject(req.params.id, {
      status: status || (videoUrl ? 'ready_for_review' : 'processing'),
      ...(videoUrl ? { videoUrl } : {}), ...(musicUrl ? { musicUrl } : {}),
      ...(captionsUrl ? { captionsUrl } : {}), ...(postCaption ? { postCaption } : {}), ...(script ? { script } : {}),
      ...(error ? { error: String(error).slice(0, 500) } : {})
    });
    if (!p) return res.status(404).json({ error: 'Project not found.' });
    if (p.videoUrl && p.publishToFacebook && p.autoPost && !p.requireApproval) {
      try {
        const postId = await publishToFacebook(p);
        p = await updateProject(p.id, { status: 'published', facebookPostId: postId, publishedAt: new Date().toISOString() });
      } catch (e) { p = await updateProject(p.id, { status: 'publish_error', error: e.message }); }
    }
    res.json(safe(p));
  } catch (e) { next(e); }
});

app.get('/api/ai/models',(_req,res)=>res.json({providers:[
 {id:'gemini',name:'Gemini (free tier)',available:Boolean(process.env.GEMINI_API_KEY),model:process.env.GEMINI_MODEL||'gemini-3.5-flash-lite'},
 {id:'openai',name:'OpenAI',available:Boolean(process.env.OPENAI_API_KEY),model:process.env.OPENAI_CHAT_MODEL||'gpt-4.1-mini'},
 {id:'anthropic',name:'Claude',available:Boolean(process.env.ANTHROPIC_API_KEY),model:process.env.ANTHROPIC_CHAT_MODEL||'claude-sonnet-4-20250514'},
 {id:'ollama',name:'Local AI',available:Boolean(process.env.OLLAMA_URL),model:process.env.OLLAMA_MODEL||'qwen2.5:3b'}
]}));
app.post('/api/ai/chat',limitAiRequests,async(req,res)=>{
 try {
  const {provider:requested,model,mode='general',messages}=req.body||{};
  if(!Array.isArray(messages)||messages.length<1||messages.length>40) return res.status(400).json({error:'Send between 1 and 40 messages.'});
  const clean=messages.map(m=>({role:m?.role==='assistant'?'assistant':'user',content:typeof m?.content==='string'?m.content.slice(0,20000):''})).filter(m=>m.content.trim());
  if(!clean.length||clean[clean.length-1].role!=='user') return res.status(400).json({error:'Last message must be a user message.'});
  const provider=getChatProvider(requested);
  const result=await callChatProvider(provider,typeof model==='string'?model.slice(0,120):undefined,clean,mode);
  res.json({provider,...result});
 } catch(e) { res.status(/not configured|unsupported/i.test(e.message)?503:502).json({error:e.message||'AI request failed.'}); }
});
app.post('/api/ai/research',limitAiRequests,async(req,res)=>{
 try {
  const query=typeof req.body?.query==='string'?req.body.query.trim().slice(0,500):'';
  if(query.length<3) return res.status(400).json({error:'Research query must be at least 3 characters.'});
  if(!process.env.TAVILY_API_KEY) return res.status(503).json({error:'Web research requires TAVILY_API_KEY on the backend.'});
  const response=await fetch('https://api.tavily.com/search',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({api_key:process.env.TAVILY_API_KEY,query,search_depth:'basic',max_results:6,include_answer:true}),signal:AbortSignal.timeout(45000)});
  const data=await response.json().catch(()=>({})); if(!response.ok) throw new Error(data.message||'Research provider failed.');
  res.json({answer:data.answer||'',results:(data.results||[]).map(x=>({title:x.title,url:x.url,content:x.content,score:x.score}))});
 } catch(e) {res.status(502).json({error:e.message||'Research failed.'});}
});
app.use((err, _req, res, _next) => {
  console.error(err);
  res.status(500).json({ error: 'Internal server error.' });
});
app.listen(port, () => console.log('Cine AI API listening on port ' + port));
),'')+'/api/chat',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({model:chosen,stream:false,messages:[{role:'system',content:system},...messages]}),signal:AbortSignal.timeout(120000)});
 const data=await response.json().catch(()=>({})); if(!response.ok) throw new Error(data.error||'Ollama request failed ('+response.status+').');
 return {text:data.message?.content||'',model:data.model||chosen};
}
app.get('/health', (_req, res) => res.json({ ok: true, service: 'cine-ai-api', version: '1.0.0' }));
app.get('/api/projects', async (_req, res, next) => {
  try { res.json((await readAll()).map(safe)); } catch (e) { next(e); }
});
app.post('/api/projects', async (req, res, next) => {
  try {
    const issue = validateProject(req.body);
    if (issue) return res.status(400).json({ error: issue });
    const project = {
      id: randomUUID(), topic: req.body.topic.trim(), title: req.body.topic.trim().slice(0, 90),
      language: req.body.language || 'Auto choose', visualStyle: req.body.visualStyle || 'Auto style',
      duration: req.body.duration || 'Auto', musicMode: req.body.musicMode || 'Both',
      generateCaptions: req.body.generateCaptions !== false,
      publishToFacebook: Boolean(req.body.publishToFacebook), autoPost: Boolean(req.body.autoPost),
      requireApproval: req.body.requireApproval !== false,
      status: process.env.AI_PIPELINE_WEBHOOK_URL ? 'queued' : 'needs_ai_provider',
      createdAt: new Date().toISOString()
    };
    const all = await readAll();
    all.unshift(project);
    await writeAll(all);
    res.status(201).json(safe(project));
    if (process.env.AI_PIPELINE_WEBHOOK_URL) void dispatchPipeline(project);
  } catch (e) { next(e); }
});
app.get('/api/projects/:id', async (req, res, next) => {
  try {
    const p = (await readAll()).find((x) => x.id === req.params.id);
    if (!p) return res.status(404).json({ error: 'Project not found.' });
    res.json(safe(p));
  } catch (e) { next(e); }
});
app.post('/api/projects/:id/approve', async (req, res, next) => {
  try {
    const p = (await readAll()).find((x) => x.id === req.params.id);
    if (!p) return res.status(404).json({ error: 'Project not found.' });
    if (!p.publishToFacebook) return res.status(409).json({ error: 'Facebook publishing was not selected.' });
    if (!p.videoUrl) return res.status(409).json({ error: 'Video is not ready for review yet.' });
    const updated = await updateProject(p.id, { approvedAt: new Date().toISOString(), status: 'approved' });
    res.json(safe(updated));
  } catch (e) { next(e); }
});
app.post('/api/projects/:id/publish', async (req, res, next) => {
  try {
    let p = (await readAll()).find((x) => x.id === req.params.id);
    if (!p) return res.status(404).json({ error: 'Project not found.' });
    if (!p.publishToFacebook) return res.status(409).json({ error: 'Facebook publishing was not selected.' });
    if (p.requireApproval && !p.approvedAt) return res.status(409).json({ error: 'Approval is required before publishing.' });
    if (!p.videoUrl) return res.status(409).json({ error: 'Video is not ready.' });
    const postId = await publishToFacebook(p);
    p = await updateProject(p.id, { status: 'published', facebookPostId: postId, publishedAt: new Date().toISOString() });
    res.json(safe(p));
  } catch (e) { res.status(503).json({ error: e.message }); }
});
// Called by your private AI worker after rendering. Protect this endpoint with a long random secret.
app.post('/api/internal/projects/:id/result', async (req, res, next) => {
  try {
    if (!authMatches(bearer(req), process.env.PIPELINE_CALLBACK_SECRET)) return res.status(401).json({ error: 'Unauthorized callback.' });
    const { status, videoUrl, musicUrl, captionsUrl, postCaption, script, error } = req.body || {};
    if (videoUrl && !/^https?:\/\//i.test(videoUrl)) return res.status(400).json({ error: 'videoUrl must use HTTP(S).' });
    let p = await updateProject(req.params.id, {
      status: status || (videoUrl ? 'ready_for_review' : 'processing'),
      ...(videoUrl ? { videoUrl } : {}), ...(musicUrl ? { musicUrl } : {}),
      ...(captionsUrl ? { captionsUrl } : {}), ...(postCaption ? { postCaption } : {}), ...(script ? { script } : {}),
      ...(error ? { error: String(error).slice(0, 500) } : {})
    });
    if (!p) return res.status(404).json({ error: 'Project not found.' });
    if (p.videoUrl && p.publishToFacebook && p.autoPost && !p.requireApproval) {
      try {
        const postId = await publishToFacebook(p);
        p = await updateProject(p.id, { status: 'published', facebookPostId: postId, publishedAt: new Date().toISOString() });
      } catch (e) { p = await updateProject(p.id, { status: 'publish_error', error: e.message }); }
    }
    res.json(safe(p));
  } catch (e) { next(e); }
});

app.get('/api/ai/models',(_req,res)=>res.json({providers:[
 {id:'openai',name:'OpenAI',available:Boolean(process.env.OPENAI_API_KEY),model:process.env.OPENAI_CHAT_MODEL||'gpt-4.1-mini'},
 {id:'anthropic',name:'Claude',available:Boolean(process.env.ANTHROPIC_API_KEY),model:process.env.ANTHROPIC_CHAT_MODEL||'claude-sonnet-4-20250514'},
 {id:'ollama',name:'Local AI',available:true,model:process.env.OLLAMA_MODEL||'qwen2.5:3b'}
]}));
app.post('/api/ai/chat',async(req,res)=>{
 try {
  const {provider:requested,model,mode='general',messages}=req.body||{};
  if(!Array.isArray(messages)||messages.length<1||messages.length>40) return res.status(400).json({error:'Send between 1 and 40 messages.'});
  const clean=messages.map(m=>({role:m?.role==='assistant'?'assistant':'user',content:typeof m?.content==='string'?m.content.slice(0,20000):''})).filter(m=>m.content.trim());
  if(!clean.length||clean[clean.length-1].role!=='user') return res.status(400).json({error:'Last message must be a user message.'});
  const provider=getChatProvider(requested);
  const result=await callChatProvider(provider,typeof model==='string'?model.slice(0,120):undefined,clean,mode);
  res.json({provider,...result});
 } catch(e) { res.status(/not configured|unsupported/i.test(e.message)?503:502).json({error:e.message||'AI request failed.'}); }
});
app.post('/api/ai/research',async(req,res)=>{
 try {
  const query=typeof req.body?.query==='string'?req.body.query.trim().slice(0,500):'';
  if(query.length<3) return res.status(400).json({error:'Research query must be at least 3 characters.'});
  if(!process.env.TAVILY_API_KEY) return res.status(503).json({error:'Web research requires TAVILY_API_KEY on the backend.'});
  const response=await fetch('https://api.tavily.com/search',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({api_key:process.env.TAVILY_API_KEY,query,search_depth:'basic',max_results:6,include_answer:true}),signal:AbortSignal.timeout(45000)});
  const data=await response.json().catch(()=>({})); if(!response.ok) throw new Error(data.message||'Research provider failed.');
  res.json({answer:data.answer||'',results:(data.results||[]).map(x=>({title:x.title,url:x.url,content:x.content,score:x.score}))});
 } catch(e) {res.status(502).json({error:e.message||'Research failed.'});}
});
app.use((err, _req, res, _next) => {
  console.error(err);
  res.status(500).json({ error: 'Internal server error.' });
});
app.listen(port, () => console.log('Cine AI API listening on port ' + port));
