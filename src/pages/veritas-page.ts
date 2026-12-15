import '../style.css';
import {
  runCitationAudit,
  DEFAULT_RESEARCH_SOURCE,
  DEFAULT_DRAFT_TEXT,
} from '../sandboxes/citations';

const API_BASE = 'http://127.0.0.1:8000';
let isApiOnline = false;
let lastAnnotatedMarkdown = '';

const engineBadge = document.getElementById('veritas-engine-badge');
const btnReconnect = document.getElementById('btn-reconnect-api');
const backendCorpusPanel = document.getElementById('backend-corpus-panel');
const indexedDocsList = document.getElementById('indexed-docs-list');
const pdfUploadInput = document.getElementById('veritas-pdf-upload') as HTMLInputElement | null;
const btnUploadPdf = document.getElementById('btn-upload-pdf');

const scholarForm = document.getElementById('scholar-verify-form') as HTMLFormElement | null;
const scholarInput = document.getElementById('scholar-query-input') as HTMLInputElement | null;
const scholarOutput = document.getElementById('scholar-output');

const sourceInput = document.getElementById('citation-source-input') as HTMLTextAreaElement | null;
const draftInput = document.getElementById('citation-draft-input') as HTMLTextAreaElement | null;
const sourceFilesInput = document.getElementById('veritas-source-files') as HTMLInputElement | null;
const draftFileInput = document.getElementById('veritas-draft-file') as HTMLInputElement | null;
const btnUploadSources = document.getElementById('btn-upload-sources');
const btnUploadDraft = document.getElementById('btn-upload-draft');
const btnVerify = document.getElementById('btn-verify-citations');
const btnExportDraft = document.getElementById('btn-export-draft');
const btnReset = document.getElementById('btn-reset-citations');
const output = document.getElementById('citation-output');

if (sourceInput) sourceInput.value = DEFAULT_RESEARCH_SOURCE;
if (draftInput) draftInput.value = DEFAULT_DRAFT_TEXT;

async function refreshIndexedDocuments(): Promise<void> {
  if (!isApiOnline || !indexedDocsList) return;
  try {
    const res = await fetch(`${API_BASE}/api/documents`);
    const data = await res.json();
    const docs = data.documents || [];
    if (docs.length === 0) {
      indexedDocsList.textContent = 'No PDFs indexed yet. Click "+ INDEX PDF / NOTE" to add papers to SQLite FTS5.';
    } else {
      indexedDocsList.innerHTML = docs
        .map(
          (d: { filename: string; page_count: number; chunk_count: number }) =>
            `<div>&bull; <span class="text-white">${d.filename}</span> (${d.page_count}p &middot; ${d.chunk_count} chunks)</div>`
        )
        .join('');
    }
  } catch {
    // Ignore transient fetch errors
  }
}

async function probeLocalBackend(): Promise<void> {
  try {
    const res = await fetch(`${API_BASE}/api/health`, {
      signal: AbortSignal.timeout(1200),
    });
    if (res.ok) {
      isApiOnline = true;
      if (engineBadge) {
        engineBadge.textContent = 'BACKEND: FASTAPI + SQLITE FTS5 ONLINE';
        engineBadge.className = 'px-2.5 py-1 bg-white text-black font-semibold text-[10px]';
      }
      backendCorpusPanel?.classList.remove('hidden');
      await refreshIndexedDocuments();
      return;
    }
  } catch {
    // Backend not running locally; fall back cleanly to standalone browser engine
  }

  isApiOnline = false;
  if (engineBadge) {
    engineBadge.textContent = 'MODE: STANDALONE BROWSER SANDBOX';
    engineBadge.className = 'px-2.5 py-1 border border-white/25 text-[10px] text-white/75';
  }
  backendCorpusPanel?.classList.add('hidden');
}

// 1. Live OpenAlex Scholarly Reference Resolver
scholarForm?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const query = scholarInput?.value.trim();
  if (!query || !scholarOutput) return;

  scholarOutput.classList.remove('hidden');
  if (!isApiOnline) {
    scholarOutput.innerHTML = `
      <div class="font-mono text-white/80">
        LOCAL FASTAPI SERVER OFFLINE — Start <code class="text-white">uvicorn veritas_api:app --port 8000</code> in <code class="text-white">artifact-02-veritas</code> and click <strong>RECONNECT</strong> to query live OpenAlex metadata &amp; generate BibTeX.
      </div>`;
    return;
  }

  scholarOutput.innerHTML = `<div class="font-mono text-white/50">QUERYING OPENALEX WORKS API &amp; SQLITE CACHE...</div>`;

  try {
    const res = await fetch(`${API_BASE}/api/scholar/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ reference_query: query }),
    });
    const data = await res.json();

    if (data.status !== 'VERIFIED_SCHOLARLY_WORK') {
      scholarOutput.innerHTML = `
        <div class="space-y-1.5">
          <span class="px-2 py-0.5 border border-white/30 font-mono text-[10px] text-white">${data.status}</span>
          <p class="text-white/85">${data.message}</p>
          ${data.closest_match ? `<p class="font-mono text-[11px] text-white/50">Closest match: ${data.closest_match} (Similarity: ${data.similarity})</p>` : ''}
        </div>`;
      return;
    }

    scholarOutput.innerHTML = `
      <div class="space-y-3">
        <div class="flex flex-wrap items-center justify-between gap-2 font-mono text-[10px]">
          <span class="px-2 py-0.5 bg-white text-black font-semibold">VERIFIED SCHOLARLY WORK</span>
          <span class="text-white/55">CITATIONS: ${data.cited_by_count.toLocaleString()} &middot; ${data.from_cache ? 'SQLITE CACHE HIT' : 'LIVE OPENALEX API'}</span>
        </div>
        <div>
          <h3 class="text-sm font-medium text-white">${data.title}</h3>
          <p class="text-white/65 mt-0.5">${(data.authors || []).join(', ')} (${data.year}) &mdash; <em>${data.venue}</em></p>
        </div>
        <div class="space-y-1">
          <span class="block font-mono text-[10px] text-white/45">AUTO-GENERATED BIBTEX</span>
          <pre class="bg-black border border-white/15 p-3 font-mono text-[11px] text-white/85 overflow-x-auto">${data.bibtex}</pre>
        </div>
      </div>`;
  } catch (err) {
    scholarOutput.innerHTML = `<div class="font-mono text-white/75">Request failed: ${err instanceof Error ? err.message : String(err)}</div>`;
  }
});

// 2. Upload Real PDFs / Notes to Persistent SQLite FTS5 Library
btnUploadPdf?.addEventListener('click', () => pdfUploadInput?.click());
pdfUploadInput?.addEventListener('change', async () => {
  if (!pdfUploadInput.files || pdfUploadInput.files.length === 0 || !isApiOnline) return;
  for (const file of Array.from(pdfUploadInput.files)) {
    const formData = new FormData();
    formData.append('file', file);
    await fetch(`${API_BASE}/api/documents/upload`, {
      method: 'POST',
      body: formData,
    });
  }
  await refreshIndexedDocuments();
});

// 3. Hybrid Claim Verification (SQLite BM25 when online, Browser TF-IDF when offline)
async function executeAudit(): Promise<void> {
  if (!draftInput || !output) return;
  const draftText = draftInput.value;

  if (isApiOnline) {
    try {
      const res = await fetch(`${API_BASE}/api/verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ draft_text: draftText }),
      });
      const data = await res.json();
      const results = data.results || [];
      btnExportDraft?.classList.remove('hidden');

      lastAnnotatedMarkdown = results
        .map((r: { claim: string; citation: string }) => `${r.claim} ${r.citation}`)
        .join(' ');

      output.innerHTML = `
        <div class="flex flex-wrap items-center justify-between gap-2 border-b border-white/15 pb-3 font-mono">
          <span class="text-white font-semibold">SQLITE FTS5 / BM25 AUDIT</span>
          <span class="text-[11px] text-white/70">${results.length} CLAIMS ANALYSED</span>
        </div>
        <div class="space-y-3">
          ${results
            .map(
              (r: { status: string; citation: string; bm25_score: number; claim: string; explanation?: string; evidence: string }) => `
              <div class="border border-white/10 bg-black/40 p-3 space-y-1.5">
                <div class="flex flex-wrap items-center justify-between gap-2 font-mono text-[10px]">
                  <span class="px-1.5 py-0.5 ${
                    r.status === 'VERIFIED' ? 'bg-white text-black font-semibold' : 'border border-white/30 text-white/85'
                  }">${r.status}</span>
                  <span class="text-white/50">${r.citation} &middot; BM25: ${r.bm25_score}</span>
                </div>
                <p class="text-white/90 leading-relaxed">&ldquo;${r.claim}&rdquo;</p>
                <p class="text-[11px] text-white/60">${r.explanation || ''}</p>
                <p class="text-[10px] text-white/45 border-t border-white/10 pt-1.5">PASSAGE: ${r.evidence}</p>
              </div>`
            )
            .join('')}
        </div>`;
      return;
    } catch {
      // Fall through to browser mode if backend dropped mid-session
    }
  }

  // Standalone Browser Fallback
  if (!sourceInput) return;
  const report = runCitationAudit(sourceInput.value, draftText);
  lastAnnotatedMarkdown = report.annotatedDraft;
  btnExportDraft?.classList.remove('hidden');

  output.innerHTML = `
    <div class="flex flex-wrap items-center justify-between gap-2 border-b border-white/15 pb-3 font-mono">
      <span class="text-white font-semibold">BROWSER SANDBOX AUDIT</span>
      <span class="text-[11px] text-white/70">${report.verifiedCount} VERIFIED &middot; ${report.flaggedCount} FLAGGED</span>
    </div>
    <div class="space-y-3">
      ${report.results
        .map(
          (r) => `
          <div class="border border-white/10 bg-black/40 p-3 space-y-1.5">
            <div class="flex flex-wrap items-center justify-between gap-2 font-mono text-[10px]">
              <span class="px-1.5 py-0.5 ${
                r.status === 'VERIFIED' ? 'bg-white text-black font-semibold' : 'border border-white/30 text-white/85'
              }">${r.status}</span>
              <span class="text-white/50">${r.citationTag}</span>
            </div>
            <p class="text-white/90 leading-relaxed">&ldquo;${r.claim}&rdquo;</p>
            <p class="text-[11px] text-white/55">${r.explanation}</p>
          </div>`
        )
        .join('')}
    </div>`;
}

btnReconnect?.addEventListener('click', probeLocalBackend);

btnUploadSources?.addEventListener('click', () => sourceFilesInput?.click());
sourceFilesInput?.addEventListener('change', async () => {
  if (!sourceFilesInput.files || sourceFilesInput.files.length === 0 || !sourceInput) return;
  const chunks: string[] = [];
  for (const file of Array.from(sourceFilesInput.files)) {
    chunks.push(`\n${(await file.text()).trim()}`);
  }
  sourceInput.value = chunks.join('\n\n');
  executeAudit();
});

btnUploadDraft?.addEventListener('click', () => draftFileInput?.click());
draftFileInput?.addEventListener('change', async () => {
  const file = draftFileInput.files?.[0];
  if (!file || !draftInput) return;
  draftInput.value = await file.text();
  executeAudit();
});

btnExportDraft?.addEventListener('click', () => {
  if (!lastAnnotatedMarkdown) return;
  const blob = new Blob([lastAnnotatedMarkdown], { type: 'text/markdown' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `verified-draft-${new Date().toISOString().slice(0, 10)}.md`;
  a.click();
  URL.revokeObjectURL(url);
});

btnVerify?.addEventListener('click', executeAudit);
btnReset?.addEventListener('click', () => {
  if (sourceInput) sourceInput.value = DEFAULT_RESEARCH_SOURCE;
  if (draftInput) draftInput.value = DEFAULT_DRAFT_TEXT;
  executeAudit();
});

probeLocalBackend().then(() => executeAudit());