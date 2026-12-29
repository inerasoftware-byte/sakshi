export const config = { matcher: '/api/generate', runtime: 'nodejs' };

const MODELS = ['gemini-3.1-flash-lite', 'gemini-3.5-flash-lite'];
const hits = new Map();
const json = (body, status = 200) => Response.json(body, { status, headers: { 'cache-control': 'no-store' } });

const RULES = `You produce diagrams as Mermaid. Reply with JSON only: {"title":string,"type":string,"mermaid":string,"explanation":string}.
Mermaid rules:
- Use "flowchart TD" or "flowchart LR" for every type except sequence diagrams, which use "sequenceDiagram".
- Node ids are simple (n1, n2). Every label is in double quotes. Line breaks are <br/>. No HTML otherwise, no style, classDef, click or %% lines.
- Use case: actors are n1(("Actor")), use cases are n2(["Use case"]) inside a subgraph for the system.
- Context (DFD level 0): one central circle, external entities as rectangles, labelled arrows.
- ER: each entity is a rectangle listing name then attributes with PK/FK; edges labelled with relationship and cardinality (1:N).
- Activity: start and end as circles, decisions as {"..."} with labelled branches.
- Architecture: layers as subgraphs, databases as [("...")].
- Keep it readable: at most 25 nodes.
explanation: plain text, no markdown, 120-220 words, describing what the diagram shows.`;

export default async function middleware(request) {
  if (request.method !== 'POST') return json({ error: 'Use POST.' }, 405);
  const origin = request.headers.get('origin');
  if (origin && new URL(origin).host !== new URL(request.url).host) return json({ error: 'Not allowed.' }, 403);

  const ip = (request.headers.get('x-forwarded-for') || 'x').split(',')[0];
  const now = Date.now();
  const recent = (hits.get(ip) || []).filter(t => now - t < 60000);
  if (recent.length >= 6) return json({ error: 'Too many requests. Wait one minute.' }, 429);
  hits.set(ip, [...recent, now]);
  if (hits.size > 5000) hits.clear();

  let body;
  try { body = await request.json(); } catch { return json({ error: 'Invalid request.' }, 400); }
  const topic = String(body?.topic || '').trim().slice(0, 1500);
  const type = String(body?.type || '').trim().slice(0, 100);
  const fix = String(body?.fix || '').slice(0, 500);
  if (!topic) return json({ error: 'Enter a topic.' }, 400);

  const key = process.env.GEMINI_API_KEY;
  if (!key) return json({ error: 'Server is missing GEMINI_API_KEY. Add it in Vercel and redeploy.' }, 500);

  const prompt = `Topic: ${topic}\nDiagram type: ${type || 'choose the most suitable'}` +
    (fix ? `\nYour last Mermaid failed to parse: ${fix}\nReturn simpler, valid Mermaid.` : '');

  let busy = false;
  for (const model of MODELS) {
    try {
      const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-goog-api-key': key },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: RULES }] },
          contents: [{ role: 'user', parts: [{ text: prompt }] }],
          generationConfig: { responseMimeType: 'application/json', temperature: 0.3 }
        }),
        signal: AbortSignal.timeout(25000)
      });
      if (!r.ok) { busy ||= r.status === 429; console.error(model, r.status, (await r.text()).slice(0, 300)); continue; }
      const data = await r.json();
      const out = JSON.parse(data.candidates[0].content.parts.map(p => p.text || '').join(''));
      if (!/^(flowchart|sequenceDiagram)/.test(out.mermaid?.trim())) continue;
      return json(out);
    } catch (e) { console.error(model, e.message); }
  }
  return busy
    ? json({ error: 'Free AI limit reached. Try again later.' }, 429)
    : json({ error: 'The AI service did not respond properly. Try again.' }, 502);
}
