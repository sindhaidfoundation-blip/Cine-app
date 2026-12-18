const hits = new Map();
const CHAT_MODES = {
  general: "You are Cine AI, a helpful multilingual assistant. Answer clearly, accurately and in the user's language.",
  writing: "You are an expert writing assistant. Produce polished writing and adapt tone to the request.",
  coding: "You are a senior software engineer. Write maintainable code and flag security concerns.",
  research: "You are a careful research assistant. Separate verified facts from uncertainty."
};

function json(data, status = 200, origin = "*") {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "access-control-allow-origin": origin,
      "access-control-allow-methods": "GET,POST,OPTIONS",
      "access-control-allow-headers": "Content-Type, Authorization"
    }
  });
}

function limited(request) {
  const ip = request.headers.get("CF-Connecting-IP") || "unknown";
  const now = Date.now();
  let entry = hits.get(ip);
  if (!entry || now >= entry.resetAt) {
    entry = { count: 0, resetAt: now + 10 * 60 * 1000 };
  }
  entry.count += 1;
  hits.set(ip, entry);
  for (const [key, value] of hits) if (now >= value.resetAt) hits.delete(key);
  return entry.count <= 10;
}

async function chat(request, env) {
  if (!limited(request)) return json({ error: "Too many AI requests from this network. Please wait a few minutes and try again." }, 429, env.APP_ORIGIN || "*");
  let body;
  try { body = await request.json(); } catch { return json({ error: "Invalid JSON body." }, 400, env.APP_ORIGIN || "*"); }
  const messages = body?.messages;
  if (!Array.isArray(messages) || messages.length < 1 || messages.length > 40) {
    return json({ error: "Send between 1 and 40 messages." }, 400, env.APP_ORIGIN || "*");
  }
  const clean = messages.map(m => ({
    role: m?.role === "assistant" ? "assistant" : "user",
    content: typeof m?.content === "string" ? m.content.slice(0, 20000) : ""
  })).filter(m => m.content.trim());
  if (!clean.length || clean[clean.length - 1].role !== "user") {
    return json({ error: "Last message must be a user message." }, 400, env.APP_ORIGIN || "*");
  }
  const provider = body.provider || env.DEFAULT_AI_PROVIDER || "gemini";
  if (provider !== "gemini") return json({ error: "This free deployment currently supports Gemini only." }, 400, env.APP_ORIGIN || "*");
  if (!env.GEMINI_API_KEY) return json({ error: "Gemini is not configured. Add GEMINI_API_KEY as a Worker secret." }, 503, env.APP_ORIGIN || "*");
  const model = typeof body.model === "string" ? body.model.slice(0, 120) : (env.GEMINI_MODEL || "gemini-3.5-flash-lite");
  const contents = clean.map(m => ({ role: m.role === "assistant" ? "model" : "user", parts: [{ text: m.content }] }));
  const upstream = await fetch("https://generativelanguage.googleapis.com/v1beta/models/" + encodeURIComponent(model) + ":generateContent", {
    method: "POST",
    headers: { "content-type": "application/json", "x-goog-api-key": env.GEMINI_API_KEY },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: CHAT_MODES[body.mode] || CHAT_MODES.general }] },
      contents,
      generationConfig: { temperature: 0.7 }
    })
  });
  const data = await upstream.json().catch(() => ({}));
  if (!upstream.ok) return json({ error: data.error?.message || "Gemini request failed (" + upstream.status + ")." }, 502, env.APP_ORIGIN || "*");
  const text = (data.candidates?.[0]?.content?.parts || []).map(p => p.text || "").join("\n");
  if (!text) return json({ error: "Gemini returned no text. Check the API key and quota." }, 502, env.APP_ORIGIN || "*");
  return json({ provider: "gemini", text, model }, 200, env.APP_ORIGIN || "*");
}

async function generateMusic(request, env) {
  const origin = env.APP_ORIGIN || "*";
  if (!limited(request)) return json({ error: "Too many music requests. Please wait before trying again." }, 429, origin);
  if (!env.MUSICGPT_API_KEY) return json({ error: "AI songs are not configured yet. Add MUSICGPT_API_KEY as a Cloudflare Worker secret first." }, 503, origin);
  let body;
  try { body = await request.json(); } catch { return json({ error: "Invalid JSON body." }, 400, origin); }
  const prompt = typeof body?.prompt === "string" ? body.prompt.trim().slice(0, 300) : "";
  const lyrics = typeof body?.lyrics === "string" ? body.lyrics.trim().slice(0, 3000) : "";
  if (prompt.length < 3 && !lyrics) return json({ error: "Enter a song prompt or lyrics." }, 400, origin);
  const allowedGenres = ["Pop","Cinematic","Qawwali","Nasheed","Hip-hop","Lo-fi","Rock","Folk","Classical"];
  const allowedLanguages = ["Urdu","Hindi","English","Arabic"];
  const genre = allowedGenres.includes(body.music_style) ? body.music_style : "Pop";
  const language = allowedLanguages.includes(body.language) ? body.language : "English";
  const gender = body.gender === "male" ? "male" : "female";
  const instrumental = body.make_instrumental === true;
  const musicPrompt = [prompt, "Language: " + language + ".", "Genre: " + genre + "."].filter(Boolean).join(" ");
  const payload = {
    prompt: musicPrompt,
    music_style: genre,
    lyrics,
    make_instrumental: instrumental,
    vocal_only: false,
    gender,
    model: env.MUSICGPT_MODEL || "v7-pro",
    generate_album_cover: false
  };
  const upstream = await fetch("https://api.musicgpt.com/api/public/v2/MusicAI", {
    method: "POST",
    headers: { "Authorization": env.MUSICGPT_API_KEY, "Content-Type": "application/json" },
    body: JSON.stringify(payload)
  });
  const data = await upstream.json().catch(() => ({}));
  if (!upstream.ok || data.success === false) {
    const message = typeof data.message === "string" ? data.message : "Music provider rejected the request (" + upstream.status + ").";
    return json({ error: message.slice(0, 500) }, upstream.status === 402 ? 402 : 502, origin);
  }
  return json({ success: true, task_id: data.task_id || null, eta: data.eta || null, message: data.message || "Song request queued." }, 202, origin);
}

async function research(request, env) {
  if (!limited(request)) return json({ error: "Too many AI requests from this network. Please wait and try again." }, 429, env.APP_ORIGIN || "*");
  let body;
  try { body = await request.json(); } catch { return json({ error: "Invalid JSON body." }, 400, env.APP_ORIGIN || "*"); }
  const query = typeof body?.query === "string" ? body.query.trim().slice(0, 500) : "";
  if (query.length < 3) return json({ error: "Research query must be at least 3 characters." }, 400, env.APP_ORIGIN || "*");
  if (!env.TAVILY_API_KEY) return json({ error: "Web research requires TAVILY_API_KEY as a Worker secret." }, 503, env.APP_ORIGIN || "*");
  const upstream = await fetch("https://api.tavily.com/search", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ api_key: env.TAVILY_API_KEY, query, search_depth: "basic", max_results: 6, include_answer: true })
  });
  const data = await upstream.json().catch(() => ({}));
  if (!upstream.ok) return json({ error: data.message || "Research provider failed." }, 502, env.APP_ORIGIN || "*");
  return json({ answer: data.answer || "", results: (data.results || []).map(x => ({ title: x.title, url: x.url, content: x.content, score: x.score })) }, 200, env.APP_ORIGIN || "*");
}

export default {
  async fetch(request, env) {
    const origin = env.APP_ORIGIN || "*";
    if (request.method === "OPTIONS") {
      return new Response(null, { headers: {
        "access-control-allow-origin": origin,
        "access-control-allow-methods": "GET,POST,OPTIONS",
        "access-control-allow-headers": "Content-Type, Authorization"
      }});
    }
    const url = new URL(request.url);
    if (url.pathname === "/health" && request.method === "GET") return json({ ok: true, service: "super-ai-agent-api", version: "1.0.0" }, 200, origin);
    if (url.pathname === "/api/ai/models" && request.method === "GET") {
      return json({ providers: [
        { id: "gemini", name: "Gemini (free tier)", available: Boolean(env.GEMINI_API_KEY), model: env.GEMINI_MODEL || "gemini-3.5-flash-lite" },
        { id: "musicgpt", name: "MusicGPT (optional paid API)", available: Boolean(env.MUSICGPT_API_KEY), model: env.MUSICGPT_MODEL || "v7-pro" },
        { id: "openai", name: "OpenAI", available: false, model: "gpt-4.1-mini" },
        { id: "anthropic", name: "Claude", available: false, model: "claude-sonnet" },
        { id: "ollama", name: "Local AI", available: false, model: "qwen2.5:3b" }
      ]}, 200, origin);
    }
    if (url.pathname === "/api/ai/chat" && request.method === "POST") return chat(request, env);
    if (url.pathname === "/api/music/generate" && request.method === "POST") return generateMusic(request, env);
    if (url.pathname === "/api/ai/research" && request.method === "POST") return research(request, env);
    if (url.pathname === "/api/projects" && request.method === "GET") return json([], 200, origin);
    if (url.pathname === "/api/projects" && request.method === "POST") {
      return json({ error: "Video rendering is not configured. Chat is available; project rendering needs a separate rendering worker." }, 503, origin);
    }
    return json({ error: "Not found." }, 404, origin);
  }
};
