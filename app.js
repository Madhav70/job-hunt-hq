/* Job Hunt HQ — all data stays in localStorage; AI calls go to the Anthropic API with the user's own key. */
(() => {
'use strict';
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const enc = encodeURIComponent;
const store = {
  get(k, d) { try { const v = JSON.parse(localStorage.getItem('jhq.' + k)); return v ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem('jhq.' + k, JSON.stringify(v)); return true; } catch { return false; } }
};
let profile = store.get('profile', {}), apps = store.get('apps', []), cur = null;
const saveApps = () => { store.set('apps', apps); renderTracker(); };

/* ---------- routing ---------- */
const views = ['find', 'tailor', 'tracker', 'profile', 'settings'];
function route() {
  const v = views.includes(location.hash.slice(1)) ? location.hash.slice(1) : 'find';
  views.forEach(x => { $('#' + x).hidden = x !== v; });
  document.querySelectorAll('#tabs a').forEach(a => a.toggleAttribute('aria-current', a.getAttribute('href') === '#' + v));
}
addEventListener('hashchange', route);

/* ---------- Claude API ---------- */
const settings = () => store.get('settings', { apiKey: '', model: 'claude-sonnet-5-5' });
async function askClaude(prompt, maxTokens = 8000) {
  const s = settings();
  if (!s.apiKey) throw new Error('Add your Anthropic API key in Settings first.');
  const r = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-api-key': s.apiKey, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' },
    body: JSON.stringify({ model: s.model, max_tokens: maxTokens, messages: [{ role: 'user', content: prompt }] })
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error?.message || `API error ${r.status}`);
  return (j.content || []).filter(c => c.type === 'text').map(c => c.text).join('');
}
function parseJSON(t) {
  const a = t.indexOf('{'), b = t.lastIndexOf('}');
  if (a < 0 || b < a) throw new Error('Claude did not return JSON. Try again.');
  return JSON.parse(t.slice(a, b + 1));
}

/* ---------- find jobs ---------- */
const DEFAULT_ROLES = ['Economics research assistant', 'Research analyst', 'Quantitative researcher', 'Quantitative analyst', 'Equity research analyst', 'Risk analyst', 'Business analyst', 'Data analyst', 'Fintech product analyst', 'Associate consultant', 'Strategy analyst', 'Policy analyst'];
const defaultRoles = () => DEFAULT_ROLES.map((r, i) => ({ r, on: [0, 2, 6, 9].includes(i) }));
let roles = store.get('roles', defaultRoles());
const COS = {
  'Consulting': ['McKinsey', 'BCG', 'Bain', 'Deloitte', 'EY', 'KPMG', 'PwC', 'Accenture Strategy', 'Kearney', 'Alvarez & Marsal'],
  'Quant & markets': ['WorldQuant', 'Tower Research Capital', 'Graviton Research', 'Quadeye', 'Optiver', 'Jane Street', 'Goldman Sachs', 'JPMorgan Chase', 'Morgan Stanley', 'Citadel'],
  'Fintech': ['Razorpay', 'Zerodha', 'PhonePe', 'CRED', 'Groww', 'Paytm', 'CoinDCX', 'Juspay', 'Slice', 'Jupiter'],
  'Economics & policy research': ['J-PAL South Asia', 'IDinsight', '3ie', 'NCAER', 'ICRIER', 'World Bank', 'IMF', 'Reserve Bank of India', 'CEGA', 'Centre for Policy Research']
};
const BOARDS = [['EconJobMarket', 'https://econjobmarket.org/'], ['AEA JOE', 'https://www.aeaweb.org/joe/'], ['eFinancialCareers', 'https://www.efinancialcareers.com/'], ['We Work Remotely', 'https://weworkremotely.com/']];
const A = (href, t) => `<a href="${href}" target="_blank" rel="noopener">${t}</a>`;
function renderRoles() {
  $('#roles').innerHTML = roles.map((x, i) => `<button class="chip" data-i="${i}" aria-pressed="${x.on}">${esc(x.r)}</button>`).join('');
  renderLinks();
}
function renderLinks() {
  const loc = $('#loc').value, wfh = $('#wfh').getAttribute('aria-pressed') === 'true', fr = $('#fresh').value;
  const days = fr === '86400' ? 1 : fr === '604800' ? 7 : 30;
  const L = loc === 'Worldwide' ? '' : loc;
  const sel = roles.filter(x => x.on).map(x => x.r);
  const g = q => `https://www.google.com/search?q=${enc(q)}`;
  $('#links').innerHTML = sel.length ? sel.map(r => {
    const li = `https://www.linkedin.com/jobs/search/?keywords=${enc(r)}&location=${enc(L || 'Worldwide')}&f_TPR=r${fr}`;
    return `<div class="lk"><strong>${esc(r)}</strong>${A(li, 'LinkedIn')}${wfh ? A(li + '&f_WT=2', 'LinkedIn remote') : ''}`
      + A(`https://in.indeed.com/jobs?q=${enc(r)}&l=${enc(L === 'India' ? '' : L)}&fromage=${days}`, 'Indeed')
      + (wfh ? A(`https://in.indeed.com/jobs?q=${enc(r)}&l=Remote&fromage=${days}`, 'Indeed remote') : '')
      + A(g('site:wellfound.com/jobs ' + r + (wfh ? ' remote' : ' ' + L)), 'Wellfound')
      + A(g('site:instahyre.com ' + r + ' ' + L), 'Instahyre')
      + A(g(r + ' jobs ' + L + (wfh ? ' remote OR hybrid' : '')) + '&ibp=htl;jobs', 'Google Jobs') + '</div>';
  }).join('') + `<div class="lk"><strong>Job boards</strong>${BOARDS.map(([n, u]) => A(u, n)).join('')}</div>`
    : '<p class="mute">Pick at least one role.</p>';
  const r1 = sel[0] || 'jobs';
  $('#cos').innerHTML = Object.entries(COS).map(([grp, list]) => `<div><h3>${esc(grp)}</h3><div class="co">${list.map(c => A(g(`${c} careers ${r1}${wfh ? ' remote' : ''} ${L}`), esc(c))).join('')}</div></div>`).join('');
}
$('#roles').addEventListener('click', e => { const b = e.target.closest('.chip'); if (!b) return; roles[+b.dataset.i].on = !roles[+b.dataset.i].on; store.set('roles', roles); renderRoles(); });
$('#roleAdd').addEventListener('click', () => { const v = $('#roleNew').value.trim(); if (!v) return; roles.push({ r: v, on: true }); $('#roleNew').value = ''; store.set('roles', roles); renderRoles(); });
$('#roleNew').addEventListener('keydown', e => { if (e.key === 'Enter') $('#roleAdd').click(); });
$('#roleReset').addEventListener('click', () => { roles = defaultRoles(); store.set('roles', roles); renderRoles(); });
$('#wfh').addEventListener('click', e => { const b = e.currentTarget; b.setAttribute('aria-pressed', b.getAttribute('aria-pressed') !== 'true'); renderLinks(); });
$('#loc').addEventListener('change', renderLinks); $('#fresh').addEventListener('change', renderLinks);

/* ---------- profile ---------- */
const PF = {
  pfA: ['Basics', [['name', 'Full name'], ['email', 'Email'], ['phone', 'Phone'], ['location', 'City, country'], ['linkedin', 'LinkedIn URL'], ['github', 'GitHub / portfolio URL'], ['headline', 'Headline', 'e.g. Economics graduate | Econometrics, Stata, Python'], ['summary', 'Professional summary', 4]]],
  pfB: ['Experience and skills', [['education', 'Education (degree, institution, dates, grades)', 5], ['experience', 'Work experience and internships (title, organisation, dates, what you did, results)', 8], ['projects', 'Projects (name, link, what you built, tools)', 6], ['skills', 'Skills (tools, languages, methods)', 3], ['extras', 'Certifications, awards, publications, languages', 3]]],
  pfC: ['Answers to common questions', [['workAuth', 'Work authorisation', 'e.g. Indian citizen, no sponsorship needed'], ['notice', 'Notice period / earliest start'], ['currentCtc', 'Current CTC'], ['expectedCtc', 'Expected CTC'], ['relocate', 'Willing to relocate?'], ['workMode', 'Work mode preference', 'Remote, hybrid, on-site'], ['yearsExp', 'Years of relevant experience'], ['goals', 'Career goals and why you are looking', 4], ['facts', 'Anything else applications ask (references, availability)', 4]]]
};
for (const [id, [t, fs]] of Object.entries(PF)) {
  $('#' + id).innerHTML = `<h2>${t}</h2>` + fs.map(([k, l, a, b]) => {
    const rows = typeof a === 'number' ? a : b, ph = typeof a === 'string' ? a : '';
    return `<label for="p_${k}">${l}</label>` + (rows ? `<textarea id="p_${k}" rows="${rows}" placeholder="${esc(ph)}"></textarea>` : `<input id="p_${k}" placeholder="${esc(ph)}">`);
  }).join('');
}
const PKEYS = [...Object.values(PF).flatMap(([, f]) => f.map(x => x[0])), 'masterCv'];
const readP = () => Object.fromEntries(PKEYS.map(k => [k, $('#p_' + k).value.trim()]));
const fillP = p => PKEYS.forEach(k => { $('#p_' + k).value = p[k] || ''; });
$('#profile').addEventListener('input', () => { $('#pMsg').textContent = 'Unsaved changes'; });
$('#saveP').addEventListener('click', () => {
  profile = readP();
  $('#pMsg').textContent = store.set('profile', profile) ? 'Saved' : 'Could not save (browser storage blocked).';
  buildBookmarklet();
});

function loadScript(src) { return new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = no; document.head.append(s); }); }
const PDFJS = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/';
$('#cvFile').addEventListener('change', async e => {
  const f = e.target.files[0]; if (!f) return;
  $('#cvMsg').textContent = 'Reading ' + f.name + '…';
  try {
    let text = '';
    if (/\.pdf$/i.test(f.name)) {
      if (!window.pdfjsLib) { await loadScript(PDFJS + 'pdf.min.js'); pdfjsLib.GlobalWorkerOptions.workerSrc = PDFJS + 'pdf.worker.min.js'; }
      const pdf = await pdfjsLib.getDocument({ data: await f.arrayBuffer() }).promise;
      for (let i = 1; i <= pdf.numPages; i++) {
        const tc = await (await pdf.getPage(i)).getTextContent(); let last = null, line = '';
        for (const it of tc.items) { const y = Math.round(it.transform[5]); if (last !== null && Math.abs(y - last) > 2) { text += line.trim() + '\n'; line = ''; } line += it.str + ' '; last = y; }
        text += line.trim() + '\n\n';
      }
    } else text = await f.text();
    $('#p_masterCv').value = text.replace(/ +/g, ' ').trim();
    $('#cvMsg').textContent = 'CV text loaded. Press Fill profile from CV, then Save.';
  } catch { $('#cvMsg').textContent = 'Could not read that file. Paste the text instead.'; }
});
$('#fillCv').addEventListener('click', async () => {
  const cv = $('#p_masterCv').value.trim(); if (!cv) { $('#cvMsg').textContent = 'Add CV text first.'; return; }
  const keys = PKEYS.filter(k => k !== 'masterCv');
  $('#fillCv').disabled = true; $('#cvMsg').innerHTML = '<span class="busy">Reading your CV…</span>';
  try {
    const v = parseJSON(await askClaude(`Extract a job-application profile from this CV. Return JSON only, with exactly these string keys: ${keys.join(', ')}. Copy facts faithfully; keep each experience, education and project entry on its own lines with dates; use "" for anything the CV does not state. Never invent.\n\nCV:\n${cv}`, 4000));
    let n = 0;
    keys.forEach(k => { const el = $('#p_' + k); if (!el.value.trim() && typeof v[k] === 'string' && v[k].trim()) { el.value = v[k].trim(); n++; } });
    $('#cvMsg').textContent = `Filled ${n} empty fields. Check them, then Save profile.`;
  } catch (e) { $('#cvMsg').textContent = e.message; }
  $('#fillCv').disabled = false;
});

/* ---------- offline keyword check ---------- */
const STOP = new Set('a an and are as at be by for from has have in is it its of on or our that the their this to was we were will with you your who what which within about across into able other more such than these those all any can must should may also using use work working team role job candidate experience years year strong excellent good ability skills skill knowledge including etc per new well need needs needed preferred required require looking seeking plus ideal ideally responsibilities requirements qualifications must-have nice'.split(' '));
const PHRASES = ['machine learning', 'deep learning', 'financial modeling', 'financial modelling', 'time series', 'data analysis', 'data visualization', 'power bi', 'google sheets', 'ms excel', 'causal inference', 'impact evaluation', 'randomized controlled', 'project management', 'stakeholder management', 'equity research', 'risk management', 'market research', 'business analysis', 'product management', 'natural language processing', 'a/b testing', 'statistical analysis', 'econometric analysis', 'survey design', 'field work', 'monte carlo', 'derivatives pricing', 'portfolio optimization'];
function keywords(text) {
  const t = ' ' + text.toLowerCase().replace(/[^a-z0-9+#/.\- ]/g, ' ') + ' ';
  const found = new Map();
  PHRASES.forEach(p => { const c = t.split(' ' + p).length - 1; if (c) found.set(p, c + 2); });
  t.split(/\s+/).map(w => w.replace(/^[.\-/]+|[.\-/]+$/g, '')).filter(w => w.length > 2 && !STOP.has(w) && !/^\d+$/.test(w))
    .forEach(w => found.set(w, (found.get(w) || 0) + 1));
  const ph = [...found.keys()].filter(k => k.includes(' '));
  return [...found.entries()].filter(([k]) => k.includes(' ') || !ph.some(p => p.split(' ').includes(k))).sort((a, b) => b[1] - a[1]).slice(0, 30).map(x => x[0]);
}
$('#chk').addEventListener('click', () => {
  const jd = $('#jJd').value; profile = readP();
  if (!jd.trim()) { $('#chkOut').innerHTML = '<p class="small mute">Paste a job description first.</p>'; return; }
  const kws = keywords(jd), mine = Object.values(profile).join(' ').toLowerCase();
  const hit = kws.filter(k => mine.includes(k)), miss = kws.filter(k => !mine.includes(k));
  const sc = Math.round(100 * hit.length / Math.max(1, kws.length));
  $('#chkOut').innerHTML = `<div class="qa"><p style="margin:0"><b>Profile covers ${sc}% of the top job keywords</b> <span class="small mute">(offline check, no API call)</span></p><div class="bar" style="margin:8px 0"><i style="width:${sc}%"></i></div>
   <div class="kw">${hit.map(x => `<span>${esc(x)}</span>`).join('')}</div><div class="kw miss">${miss.map(x => `<span>${esc(x)}</span>`).join('')}</div></div>`;
});

/* ---------- tailor ---------- */
const JF = { company: 'jCo', title: 'jTi', location: 'jLo', source: 'jSrc', url: 'jUrl', jd: 'jJd', questions: 'jQs' };
const readJob = () => Object.fromEntries(Object.entries(JF).map(([k, id]) => [k, $('#' + id).value.trim()]));
const fillJob = a => { for (const k in JF) $('#' + JF[k]).value = a[k] || ''; $('#jExtra').value = ''; $('#chkOut').innerHTML = ''; };
const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
$('#newJob').addEventListener('click', () => { cur = null; fillJob({ source: 'LinkedIn' }); renderKit(); });

const kitPrompt = (p, j, extra) => `You are an expert recruiter and ATS resume writer. Build a tailored application kit for this job using ONLY facts from the candidate profile.

Hard rules:
- Never invent employers, titles, dates, degrees, grades, numbers, tools, skills or achievements. You may select, reorder, merge and rephrase true facts, and mirror the job description's exact keywords wherever the profile truthfully supports them.
- Resume: single column, standard headings, no tables or graphics, plain text. Fit one page (about 450-600 words). Bullets start with a strong verb, 1-2 lines each, quantify only with numbers present in the profile. Order sections for this role. A 2-3 line summary aimed at this role.
- Cover letter: 230-330 words, plain text, starts "Dear Hiring Team at <company>,", specific to the role and company, no clichés, signed with the candidate's name.
- Answers: first person, concise, honest. For factual questions (notice, CTC, authorisation, years, relocation) use profile facts; if the profile lacks the fact, answer exactly "NEEDS INPUT: <what is missing>".
- match.score is 0-100 for how well the true profile fits the job; matched and missing are short keyword lists from the job description.
${extra ? '- Candidate instruction: ' + extra + '\n' : ''}
Return JSON only:
{"match":{"score":0,"matched":[],"missing":[],"advice":""},
 "resume":{"name":"","contact":[""],"summary":"","sections":[{"heading":"","entries":[{"title":"","subtitle":"","dates":"","bullets":[""]}],"lines":[""]}]},
 "coverLetter":"",
 "answers":[{"question":"","answer":""}]}
Use "entries" for experience, education and project sections and "lines" for skills-like sections (e.g. "Tools: Stata, Python"). Answer every question below, in order.

JOB
Company: ${j.company}
Title: ${j.title}
Location: ${j.location}
Description:
${j.jd}

Questions:
${j.questions || '(none)'}

CANDIDATE PROFILE (JSON):
${JSON.stringify(p)}`;

$('#gen').addEventListener('click', async () => {
  const j = readJob(); profile = readP();
  if (!j.jd || !j.title) { $('#genMsg').textContent = 'Add at least the job title and description.'; return; }
  if (!profile.name && !profile.masterCv && !profile.experience) { $('#genMsg').innerHTML = 'Your profile is empty. Fill it in on the <a href="#profile">Profile</a> tab first.'; return; }
  $('#gen').disabled = true; $('#genMsg').innerHTML = '<span class="busy">Writing your resume, cover letter and answers… about a minute.</span>';
  try {
    const kit = parseJSON(await askClaude(kitPrompt(profile, j, $('#jExtra').value.trim()), 8000));
    if (!kit.resume) throw new Error('Unexpected answer, try again.');
    const now = Date.now();
    cur = { ...(cur || { id: newId(), created: now, status: 'Kit ready' }), ...j, kit, updated: now };
    upsertCur(); renderKit();
    $('#genMsg').textContent = 'Kit ready and saved to your tracker.';
  } catch (e) { $('#genMsg').textContent = e.message; }
  $('#gen').disabled = false;
});
function upsertCur() { const i = apps.findIndex(a => a.id === cur.id); if (i < 0) apps.push(cur); else apps[i] = cur; saveApps(); }

/* resume as a neutral list of paragraphs, rendered to HTML, text, PDF and DOCX */
function resumeParas(r) {
  const P = [{ text: r.name, bold: true, size: 18, after: 2 }, { text: (r.contact || []).join(' | '), size: 9.5, after: 10 }];
  const head = h => P.push({ text: (h || '').toUpperCase(), bold: true, size: 11, heading: true, after: 4 });
  if (r.summary) { head('Summary'); P.push({ text: r.summary, after: 8 }); }
  for (const s of r.sections || []) {
    head(s.heading);
    for (const e of s.entries || []) {
      P.push({ text: [e.title, e.subtitle, e.dates].filter(Boolean).join(' | '), bold: true, after: 1 });
      (e.bullets || []).forEach(b => P.push({ text: b, bullet: true, after: 1 }));
      P[P.length - 1].after = 5;
    }
    (s.lines || []).forEach(l => P.push({ text: l, after: 1 }));
    P[P.length - 1].after = 8;
  }
  return P;
}
const parasText = P => P.map(p => (p.bullet ? '• ' : '') + p.text + (p.heading || p.after >= 8 ? '\n' : '')).join('\n').trim();
function parasHtml(P) {
  return P.map((p, i) => i === 0 ? `<p class="nm">${esc(p.text)}</p>` : p.heading ? `<h4>${esc(p.text)}</h4>` : p.bullet ? `<p style="padding-left:16px;text-indent:-10px">• ${esc(p.text)}</p>` : `<p>${p.bold ? `<b>${esc(p.text)}</b>` : esc(p.text)}</p>`).join('');
}
const letterParas = text => [{ text: profile.name || '', bold: true, size: 14, after: 2 }, { text: [profile.email, profile.phone, profile.location].filter(Boolean).join(' | '), size: 9.5, after: 18 },
  ...text.split(/\n+/).filter(s => s.trim()).map(t => ({ text: t.trim(), size: 11, after: 9 }))];

const clean = t => String(t || '').replace(/₹/g, 'INR ').replace(/[‐-―]/g, '-').replace(/[^\x09\x0A\x0D\x20-\x7E -ÿ‘’“”•…€]/g, '');
function pdfBlob(P) {
  const d = new window.jspdf.jsPDF({ unit: 'pt', format: 'a4' }), M = 50, W = d.internal.pageSize.getWidth() - 2 * M, H = d.internal.pageSize.getHeight();
  let y = M;
  for (const p of P) {
    const size = p.size || 10.5, ind = p.bullet ? 12 : 0;
    d.setFont('helvetica', p.bold ? 'bold' : 'normal'); d.setFontSize(size);
    d.splitTextToSize(clean(p.text), W - ind).forEach((l, i) => { if (y > H - M) { d.addPage(); y = M; } d.text((p.bullet && i === 0 ? '• ' : '') + l, M + (p.bullet && i === 0 ? 0 : ind), y); y += size * 1.28; });
    if (p.heading) { d.setDrawColor(110); d.setLineWidth(0.6); d.line(M, y - size * 0.75, M + W, y - size * 0.75); y += 3; }
    y += p.after ?? 2;
  }
  return d.output('blob');
}
async function docxBlob(P) {
  const x = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const body = P.map(p => `<w:p><w:pPr>${p.heading ? '<w:pBdr><w:bottom w:val="single" w:sz="6" w:space="1" w:color="777777"/></w:pBdr>' : ''}${p.bullet ? '<w:ind w:left="300" w:hanging="200"/>' : ''}<w:spacing w:before="0" w:after="${Math.round((p.after ?? 2) * 20)}"/></w:pPr><w:r><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:cs="Calibri"/>${p.bold ? '<w:b/>' : ''}<w:sz w:val="${Math.round((p.size || 10.5) * 2)}"/></w:rPr><w:t xml:space="preserve">${x((p.bullet ? '• ' : '') + p.text)}</w:t></w:r></w:p>`).join('');
  const z = new JSZip();
  z.file('[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>');
  z.file('_rels/.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>');
  z.file('word/document.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${body}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1000" w:right="1000" w:bottom="1000" w:left="1000" w:header="0" w:footer="0" w:gutter="0"/></w:sectPr></w:body></w:document>`);
  return z.generateAsync({ type: 'blob', mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
}
function download(blob, name) { const u = URL.createObjectURL(blob), a = document.createElement('a'); a.href = u; a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 4000); }
const fileBase = () => [profile.name || 'Candidate', cur.company].filter(Boolean).join(' ').replace(/[^\p{L}\p{N} _.-]/gu, '').trim().replace(/\s+/g, '_');

const STATUSES = [['Kit ready', '#3b4fd8'], ['Ready to auto-apply', '#f7e463'], ['Needs attention', '#ff9f43'], ['Applied', '#4fc1c6'], ['Interview', '#7be07b'], ['Offer', '#ffffff'], ['Rejected', '#e8452c'], ['Skipped', '#6b74a3']];
const EMPTY_KIT = `<div class="card"><h2>Your application kit</h2><p class="mute">Fill in the job and press <b>Write my application kit</b>. You get a keyword match score, a one-page ATS resume (PDF and Word), a cover letter and answers to every question.</p><p class="small mute">No API key yet? Add one in <a href="#settings">Settings</a>. The quick keyword check works without one.</p></div>`;
function renderKit() {
  const o = $('#kitOut');
  if (!cur || !cur.kit) { o.innerHTML = EMPTY_KIT; return; }
  const k = cur.kit, m = k.match || {}, sc = Math.max(0, Math.min(100, +m.score || 0));
  o.innerHTML = `<div class="card" style="margin-bottom:20px"><div class="row" style="justify-content:space-between"><h2>${esc(cur.title)} · ${esc(cur.company)}</h2><b style="font:800 32px 'Red Hat Display';color:var(--yel)">${sc}%</b></div>
   <div class="bar"><i style="width:${sc}%"></i></div>
   <p class="small" style="margin:10px 0 0"><b>Keywords you match</b></p><div class="kw">${(m.matched || []).map(x => `<span>${esc(x)}</span>`).join('')}</div>
   <p class="small" style="margin:6px 0 0"><b>Keywords missing</b> (add to your profile only if true)</p><div class="kw miss">${(m.missing || []).map(x => `<span>${esc(x)}</span>`).join('')}</div>
   ${m.advice ? `<p class="small mute">${esc(m.advice)}</p>` : ''}
   <div class="row" style="margin-top:12px"><label for="kStatus" style="margin:0">Status</label><select id="kStatus" style="width:auto">${STATUSES.map(([s]) => `<option${s === cur.status ? ' selected' : ''}>${s}</option>`).join('')}</select><button class="go" id="kQueue">Add to auto-apply queue</button>${/^https:\/\//.test(cur.url || '') ? `<a class="bm" href="${esc(cur.url)}" target="_blank" rel="noopener">Open application</a>` : ''}</div>
   ${cur.autoApply ? `<p class="small mute">Auto-apply ${esc(cur.autoApply.at)}: ${esc(cur.autoApply.result)}${cur.autoApply.note ? ' · ' + esc(cur.autoApply.note) : ''}</p>` : ''}</div>
  <div class="card" style="margin-bottom:20px"><div class="row" style="justify-content:space-between;margin-bottom:12px"><h2>ATS resume</h2><div class="row"><button class="ghost" id="cpR">Copy text</button><button class="ghost" id="dlRd">Word</button><button class="go" id="dlR">PDF</button></div></div><div class="paper">${parasHtml(resumeParas(k.resume))}</div></div>
  <div class="card" style="margin-bottom:20px"><div class="row" style="justify-content:space-between"><h2>Cover letter</h2><div class="row"><button class="ghost" id="cpC">Copy</button><button class="ghost" id="dlCd">Word</button><button class="go" id="dlC">PDF</button></div></div><textarea id="kCover" rows="16" style="margin-top:12px">${esc(k.coverLetter)}</textarea></div>
  <div class="card"><div class="row" style="justify-content:space-between"><h2>Application answers</h2><button class="ghost" id="kSave">Save edits</button></div>
   ${(k.answers || []).length ? k.answers.map((a, i) => `<div class="qa"><label for="ans${i}">${esc(a.question)}</label><textarea id="ans${i}" rows="4">${esc(a.answer)}</textarea><button class="ghost cpA" data-i="${i}" style="margin-top:6px">Copy</button></div>`).join('') : '<p class="mute">No questions were added for this job.</p>'}
   <p id="kMsg" class="small mute"></p></div>`;
}
function collectEdits() {
  if (!cur?.kit) return;
  const c = $('#kCover'); if (c) cur.kit.coverLetter = c.value;
  (cur.kit.answers || []).forEach((a, i) => { const t = $('#ans' + i); if (t) a.answer = t.value; });
  cur.updated = Date.now();
}
async function copy(t, btn) { try { await navigator.clipboard.writeText(t); const o = btn.textContent; btn.textContent = 'Copied'; setTimeout(() => { btn.textContent = o; }, 1500); } catch { btn.textContent = 'Copy blocked'; } }
$('#kitOut').addEventListener('click', async e => {
  const b = e.target.closest('button'); if (!b || !cur?.kit) return;
  const k = cur.kit;
  try {
    if (b.id === 'cpR') copy(parasText(resumeParas(k.resume)), b);
    if (b.id === 'cpC') copy($('#kCover').value, b);
    if (b.classList.contains('cpA')) copy($('#ans' + b.dataset.i).value, b);
    if (b.id === 'dlR') download(pdfBlob(resumeParas(k.resume)), fileBase() + '_Resume.pdf');
    if (b.id === 'dlRd') download(await docxBlob(resumeParas(k.resume)), fileBase() + '_Resume.docx');
    if (b.id === 'dlC') { collectEdits(); download(pdfBlob(letterParas(k.coverLetter)), fileBase() + '_Cover_Letter.pdf'); }
    if (b.id === 'dlCd') { collectEdits(); download(await docxBlob(letterParas(k.coverLetter)), fileBase() + '_Cover_Letter.docx'); }
    if (b.id === 'kSave') { collectEdits(); upsertCur(); $('#kMsg').textContent = 'Edits saved.'; }
    if (b.id === 'kQueue') {
      collectEdits();
      if (!/^https?:\/\//.test(cur.url || '')) { $('#kMsg').textContent = 'Add the application link first, then write the kit again or save.'; return; }
      cur.status = 'Ready to auto-apply'; upsertCur(); renderKit();
      $('#kMsg').textContent = 'Queued. Export a backup in Settings and run the auto-apply program.';
    }
  } catch (err) { $('#kMsg').textContent = 'Something went wrong: ' + err.message; }
});
$('#kitOut').addEventListener('change', e => { if (e.target.id === 'kStatus') { collectEdits(); cur.status = e.target.value; upsertCur(); } });

/* ---------- tracker ---------- */
function renderTracker() {
  const q = $('#tSearch').value.toLowerCase();
  const list = apps.filter(a => !q || (a.company + ' ' + a.title).toLowerCase().includes(q)).sort((a, b) => (b.created || 0) - (a.created || 0));
  $('#tEmpty').hidden = apps.length > 0;
  $('#tBody').innerHTML = list.map(a => {
    const col = (STATUSES.find(s => s[0] === a.status) || STATUSES[0])[1], url = /^https:\/\//.test(a.url || '') ? a.url : '';
    return `<tr data-id="${esc(a.id)}"><td><b title="${esc(a.autoApply ? a.autoApply.result + ': ' + (a.autoApply.note || '') : '')}">${esc(a.company)}</b></td><td>${esc(a.title)}</td><td><span class="st" style="background:${col}"></span><select class="tSt" aria-label="Status">${STATUSES.map(([s]) => `<option${s === a.status ? ' selected' : ''}>${s}</option>`).join('')}</select></td><td>${a.created ? new Date(a.created).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }) : ''}</td><td>${url ? A(esc(url), 'Open job') : ''}</td><td><div class="row"><button class="ghost tOpen">Open kit</button><button class="ghost tDel">Delete</button></div></td></tr>`;
  }).join('');
  const c = s => apps.filter(a => a.status === s).length;
  $('#sK').textContent = c('Ready to auto-apply'); $('#sA').textContent = c('Applied'); $('#sI').textContent = c('Interview') + c('Offer');
}
$('#tSearch').addEventListener('input', renderTracker);
$('#tBody').addEventListener('change', e => { if (!e.target.classList.contains('tSt')) return; const a = apps.find(x => x.id === e.target.closest('tr').dataset.id); if (a) { a.status = e.target.value; a.updated = Date.now(); saveApps(); } });
$('#tBody').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  const id = b.closest('tr').dataset.id, a = apps.find(x => x.id === id); if (!a) return;
  if (b.classList.contains('tOpen')) { cur = JSON.parse(JSON.stringify(a)); fillJob(cur); renderKit(); location.hash = 'tailor'; }
  if (b.classList.contains('tDel')) {
    if (b.dataset.sure) { apps = apps.filter(x => x.id !== id); if (cur?.id === id) cur = null; saveApps(); }
    else { b.dataset.sure = 1; b.textContent = 'Confirm delete'; b.style.borderColor = 'var(--red)'; }
  }
});
$('#csv').addEventListener('click', () => {
  const cols = ['company', 'title', 'location', 'source', 'status', 'url', 'created'];
  const q = v => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const rows = [cols.join(','), ...apps.map(a => cols.map(c => q(c === 'created' && a.created ? new Date(a.created).toLocaleDateString('en-CA') : a[c])).join(','))];
  download(new Blob([rows.join('\n')], { type: 'text/csv' }), 'applications.csv');
});

/* ---------- settings ---------- */
function fillS() { const s = settings(); $('#apiKey').value = s.apiKey || ''; $('#model').value = s.model || 'claude-sonnet-5-5'; }
$('#showKey').addEventListener('click', e => { const i = $('#apiKey'); i.type = i.type === 'password' ? 'text' : 'password'; e.target.textContent = i.type === 'password' ? 'Show' : 'Hide'; });
$('#saveS').addEventListener('click', () => { store.set('settings', { apiKey: $('#apiKey').value.trim(), model: $('#model').value }); $('#sMsg').textContent = 'Saved'; checkKey(); });
$('#testS').addEventListener('click', async () => {
  $('#saveS').click(); $('#sMsg').innerHTML = '<span class="busy">Testing…</span>';
  try { await askClaude('Reply with the single word OK.', 10); $('#sMsg').textContent = 'Connected. You are ready to write kits.'; }
  catch (e) { $('#sMsg').textContent = e.message; }
});
function checkKey() {
  const n = $('#note');
  n.hidden = !!settings().apiKey;
  n.innerHTML = 'Add your Anthropic API key in <a href="#settings">Settings</a> to write resumes and cover letters.';
}

/* autofill bookmarklet: matches fields by their name, id, placeholder, aria-label and label text */
function buildBookmarklet() {
  const p = store.get('profile', {}), parts = (p.name || '').trim().split(/\s+/);
  const data = { first: parts[0] || '', last: parts.slice(1).join(' '), full: p.name || '', email: p.email || '', phone: p.phone || '', linkedin: p.linkedin || '', github: p.github || '', city: p.location || '', notice: p.notice || '', cctc: p.currentCtc || '', ectc: p.expectedCtc || '', years: p.yearsExp || '' };
  const fn = `(()=>{const D=${JSON.stringify(data)};const R=[[/first.?name|given.?name|fname/,'first'],[/last.?name|surname|family.?name|lname/,'last'],[/full.?name|^name$|your.?name|candidate.?name/,'full'],[/e-?mail/,'email'],[/phone|mobile|contact.?number|tel/,'phone'],[/linkedin/,'linkedin'],[/github|portfolio|website|personal.?site/,'github'],[/notice/,'notice'],[/current.?(ctc|salary|compensation)/,'cctc'],[/expected.?(ctc|salary|compensation)|desired.?salary/,'ectc'],[/years.?of.?experience|total.?experience/,'years'],[/city|location|current.?address/,'city']];let n=0;document.querySelectorAll('input,textarea').forEach(el=>{if(el.type==='hidden'||el.type==='file'||el.type==='checkbox'||el.type==='radio'||el.disabled||el.readOnly||el.value)return;const lab=(el.labels&&el.labels[0]?el.labels[0].textContent:'');const k=[el.name,el.id,el.placeholder,el.getAttribute('aria-label'),el.getAttribute('autocomplete'),lab].join(' ').toLowerCase();for(const[re,key]of R){if(re.test(k)&&D[key]){const set=Object.getOwnPropertyDescriptor(el.tagName==='TEXTAREA'?HTMLTextAreaElement.prototype:HTMLInputElement.prototype,'value').set;set.call(el,D[key]);el.dispatchEvent(new Event('input',{bubbles:true}));el.dispatchEvent(new Event('change',{bubbles:true}));el.style.outline='2px solid #4fc1c6';n++;break}}});const b=document.createElement('div');b.textContent='Job Hunt HQ filled '+n+' field'+(n===1?'':'s')+'. Review everything before you submit.';b.style.cssText='position:fixed;z-index:2147483647;bottom:16px;right:16px;background:#0b1433;color:#fff;padding:12px 16px;border-radius:8px;font:14px sans-serif';document.body.append(b);setTimeout(()=>b.remove(),6000)})()`;
  $('#bm').href = 'javascript:' + encodeURIComponent(fn);
}
$('#bm').addEventListener('click', e => { e.preventDefault(); $('#bm').textContent = 'Drag me to your bookmarks bar'; });

/* backup */
$('#exp').addEventListener('click', () => download(new Blob([JSON.stringify({ app: 'job-hunt-hq', version: 1, exported: new Date().toISOString(), profile: store.get('profile', {}), apps, roles }, null, 2)], { type: 'application/json' }), 'job-hunt-hq-backup.json'));
$('#imp').addEventListener('change', async e => {
  const f = e.target.files[0]; if (!f) return;
  try {
    const d = JSON.parse(await f.text());
    if (d.app !== 'job-hunt-hq') throw new Error('Not a Job Hunt HQ backup.');
    profile = d.profile || {}; apps = Array.isArray(d.apps) ? d.apps : []; roles = Array.isArray(d.roles) ? d.roles : roles;
    store.set('profile', profile); store.set('roles', roles); saveApps(); fillP(profile); renderRoles(); buildBookmarklet();
    $('#bMsg').textContent = `Imported ${apps.length} applications and your profile.`;
  } catch (err) { $('#bMsg').textContent = 'Import failed: ' + err.message; }
  e.target.value = '';
});

/* ---------- start ---------- */
route(); renderRoles(); fillP(profile); fillS(); renderKit(); renderTracker(); buildBookmarklet(); checkKey();
})();
