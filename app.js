const SUPABASE_URL = 'https://mqdtjqbhpmjhtusyzojo.supabase.co';
const SUPABASE_KEY = 'sb_publishable_WXOzD5mAe3duLkFokyLZAg_uohC15X0';
const FONT_URL = 'https://cdn.jsdelivr.net/npm/@fontsource/patrick-hand@5.1.0/files/patrick-hand-latin-400-normal.woff2';
const $ = id => document.getElementById(id);
let fontCss = '', count = 0;

const ready = (async () => {
  try {
    const res = await fetch(FONT_URL);
    if (!res.ok) throw new Error('font');
    const blob = await res.blob();
    const url = await new Promise(ok => { const r = new FileReader(); r.onload = () => ok(r.result); r.readAsDataURL(blob); });
    fontCss = `@font-face{font-family:'Hand';src:url(${url}) format('woff2')}`;
    document.head.appendChild(Object.assign(document.createElement('style'), { textContent: fontCss }));
    await document.fonts.load('16px Hand');
  } catch { /* falls back to a system font */ }
  mermaid.initialize({
    startOnLoad: false, securityLevel: 'strict', look: 'handDrawn', theme: 'neutral',
    fontFamily: 'Hand, cursive', htmlLabels: false, flowchart: { htmlLabels: false }
  });
})();

async function ask(payload) {
  const r = await fetch('/api/generate', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(payload) });
  const data = await r.json().catch(() => ({}));
  if (!r.ok || !data.mermaid) throw new Error(data.error || 'Server error. Check the Vercel logs.');
  return data;
}

async function draw(code) {
  const id = 'm' + (++count);
  try { return (await mermaid.render(id, code)).svg; }
  finally { document.getElementById('d' + id)?.remove(); }
}

function save(row) {
  fetch(SUPABASE_URL + '/rest/v1/diagrams', {
    method: 'POST',
    headers: { apikey: SUPABASE_KEY, 'content-type': 'application/json', prefer: 'return=minimal' },
    body: JSON.stringify(row)
  }).then(r => { if (!r.ok) console.warn('Not saved', r.status); }).catch(e => console.warn(e));
}

$('form').addEventListener('submit', async e => {
  e.preventDefault();
  const payload = { topic: $('topic').value.trim(), type: $('type').value.trim() };
  if (!payload.topic) return;
  $('go').disabled = true; $('result').hidden = true; $('status').textContent = 'Drawing…';
  try {
    await ready;
    let data = await ask(payload), svg;
    try { svg = await draw(data.mermaid); }
    catch (err) { data = await ask({ ...payload, fix: err.message }); svg = await draw(data.mermaid); }
    $('title').textContent = data.title || payload.topic;
    $('sheet').innerHTML = svg;
    $('explain').textContent = data.explanation || '';
    $('result').hidden = false; $('status').textContent = '';
    save({ topic: payload.topic, diagram_type: data.type || payload.type, mermaid: data.mermaid, explanation: data.explanation });
  } catch (err) {
    $('status').textContent = err.message.startsWith('Parse') ? 'Could not draw this one. Try a shorter topic.' : err.message;
  } finally { $('go').disabled = false; }
});

// Transparent HD PNG: longest side about 3600px
function toPng() {
  const svg = $('sheet').querySelector('svg').cloneNode(true);
  const box = svg.viewBox.baseVal;
  const scale = Math.min(6, 3600 / Math.max(box.width, box.height));
  const w = Math.round(box.width * scale), h = Math.round(box.height * scale);
  svg.setAttribute('width', w); svg.setAttribute('height', h); svg.removeAttribute('style');
  const style = document.createElementNS('http://www.w3.org/2000/svg', 'style');
  style.textContent = fontCss; svg.prepend(style);
  const img = new Image();
  return new Promise((ok, fail) => {
    img.onload = () => {
      const c = Object.assign(document.createElement('canvas'), { width: w, height: h });
      c.getContext('2d').drawImage(img, 0, 0, w, h);
      c.toBlob(b => b ? ok(b) : fail(new Error('Export failed')), 'image/png');
    };
    img.onerror = () => fail(new Error('Export failed'));
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(svg));
  });
}

$('download').onclick = async () => {
  try {
    const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(await toPng()), download: 'diagram.png' });
    a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  } catch (e) { $('status').textContent = e.message; }
};
$('copy').onclick = async () => {
  try { await navigator.clipboard.write([new ClipboardItem({ 'image/png': toPng() })]); $('status').textContent = 'Image copied.'; }
  catch { $('status').textContent = 'This browser blocked copying. Use Download PNG.'; }
};
$('copytext').onclick = async () => {
  try { await navigator.clipboard.writeText($('explain').textContent); $('status').textContent = 'Text copied.'; }
  catch { $('status').textContent = 'Copy blocked. Select the text manually.'; }
};
