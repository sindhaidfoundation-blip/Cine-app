import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createServer } from 'node:net';

async function freePort() {
  const server = createServer();
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const port = server.address().port;
  await new Promise((resolve) => server.close(resolve));
  return port;
}

test('health, project validation, create and list endpoints work', async (t) => {
  const port = await freePort();
  const dir = await mkdtemp(path.join(tmpdir(), 'cine-api-test-'));
  const base = new URL('../', import.meta.url);
  const child = spawn(process.execPath, ['src/server.js'], {
    cwd: new URL('../', import.meta.url),
    env: { ...process.env, PORT: String(port), DATA_FILE: path.join(dir, 'projects.json'), APP_ORIGIN: '*' },
    stdio: 'ignore'
  });
  t.after(async () => {
    child.kill('SIGTERM');
    await rm(dir, { recursive: true, force: true });
  });

  let ready = false;
  for (let i = 0; i < 60; i++) {
    try {
      const r = await fetch('http://127.0.0.1:' + port + '/health');
      if (r.ok) { ready = true; break; }
    } catch {}
    await new Promise((resolve) => setTimeout(resolve, 150));
  }
  assert.equal(ready, true, 'API server should start');
  const health = await (await fetch('http://127.0.0.1:' + port + '/health')).json();
  assert.equal(health.service, 'cine-ai-api');

  const invalid = await fetch('http://127.0.0.1:' + port + '/api/projects', {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ topic: 'x' })
  });
  assert.equal(invalid.status, 400);

  const createdResponse = await fetch('http://127.0.0.1:' + port + '/api/projects', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ topic: 'A cinematic story about the ocean', language: 'Auto choose', visualStyle: 'Cinematic', duration: '5–10 min', musicMode: 'Both', publishToFacebook: false, requireApproval: true })
  });
  assert.equal(createdResponse.status, 201);
  const created = await createdResponse.json();
  assert.ok(created.id);
  assert.equal(created.status, 'needs_ai_provider');

  const list = await (await fetch('http://127.0.0.1:' + port + '/api/projects')).json();
  assert.equal(list.length, 1);
  assert.equal(list[0].id, created.id);
});
