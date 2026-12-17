import express from 'express';

const app = express();
app.use(express.json({ limit: '1mb' }));
const port = Number(process.env.PORT || 8090);
const ollamaUrl = (process.env.OLLAMA_URL || 'http://ollama:11434').replace(/\/$/, '');
const model = process.env.OLLAMA_MODEL || 'qwen2.5:3b';
const callbackSecret = process.env.PIPELINE_CALLBACK_SECRET || '';
const maxWaitMs = Number(process.env.OLLAMA_TIMEOUT_MS || 180000);

app.get('/health', (_req, res) => res.json({ ok: true, service: 'cine-local-worker', model }));

async function createPlan(project) {
  const prompt = [
    'You are Cine AI, a professional short-film writer and producer.',
    'Create a production-ready video plan for this topic. Respect requested language, style, duration and music mode.',
    'Return ONLY valid JSON with keys: title, language, logline, narration, scenes, songLyrics, musicDirection, captionText, facebookCaption.',
    'scenes must be an array of 5 to 10 objects with keys scene, visual, narration, seconds.',
    'If music mode does not request a full song, set songLyrics to an empty string.',
    'Do not imitate a living artist. Write original lyrics. Avoid claiming real footage exists.',
    'Topic: ' + project.topic,
    'Language: ' + project.language,
    'Visual style: ' + project.visualStyle,
    'Duration: ' + project.duration,
    'Music: ' + project.musicMode,
    'Captions: ' + project.generateCaptions
  ].join('\n');
  const response = await fetch(ollamaUrl + '/api/generate', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ model, prompt, stream: false, format: 'json', options: { temperature: 0.7 } }),
    signal: AbortSignal.timeout(maxWaitMs)
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || 'Ollama request failed: HTTP ' + response.status);
  try { return JSON.parse(data.response); }
  catch { throw new Error('The local language model returned invalid JSON. Try again or select another model.'); }
}

app.post('/jobs', async (req, res) => {
  const { event, callbackUrl, project } = req.body || {};
  if (event !== 'cine.project.created' || !project?.id || !project?.topic) return res.status(400).json({ error: 'Invalid project job.' });
  if (!callbackUrl || !callbackSecret) return res.status(503).json({ error: 'Configure callback URL and secret.' });
  res.status(202).json({ status: 'processing', jobId: 'local-' + project.id });
  try {
    const plan = await createPlan(project);
    const callback = await fetch(callbackUrl, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: 'Bearer ' + callbackSecret },
      body: JSON.stringify({ status: 'script_ready', script: plan, postCaption: plan.facebookCaption || '' }),
      signal: AbortSignal.timeout(30000)
    });
    if (!callback.ok) throw new Error('Backend callback failed: HTTP ' + callback.status);
  } catch (error) {
    try {
      await fetch(callbackUrl, {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: 'Bearer ' + callbackSecret },
        body: JSON.stringify({ status: 'generation_error', error: error.message })
      });
    } catch {}
    console.error('Job failed', project.id, error);
  }
});

app.listen(port, () => console.log('Cine local worker listening on ' + port + ' using ' + model));