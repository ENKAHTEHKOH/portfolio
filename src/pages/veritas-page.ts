import '../style.css';
import {
  runCitationAudit,
  DEFAULT_RESEARCH_SOURCE,
  DEFAULT_DRAFT_TEXT,
} from '../sandboxes/citations';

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

let lastAnnotatedMarkdown = '';

if (sourceInput) sourceInput.value = DEFAULT_RESEARCH_SOURCE;
if (draftInput) draftInput.value = DEFAULT_DRAFT_TEXT;

function executeAudit(): void {
  if (!sourceInput || !draftInput || !output) return;
  const report = runCitationAudit(sourceInput.value, draftInput.value);
  lastAnnotatedMarkdown = report.annotatedDraft;
  btnExportDraft?.classList.remove('hidden');

  output.innerHTML = `
    <div class="flex flex-wrap items-center justify-between gap-2 border-b border-white/15 pb-3 font-mono">
      <span class="text-white font-semibold">AUDIT SUMMARY</span>
      <span class="text-[11px] text-white/70">${report.verifiedCount} VERIFIED &middot; ${report.flaggedCount} FLAGGED (${report.indexedPassages} PASSAGES)</span>
    </div>

    <div class="space-y-3">
      ${report.results
        .map(
          (r) => `
          <div class="border border-white/10 bg-black/40 p-3 space-y-1.5">
            <div class="flex flex-wrap items-center justify-between gap-2 font-mono text-[10px]">
              <span class="px-1.5 py-0.5 ${
                r.status === 'VERIFIED'
                  ? 'bg-white text-black font-semibold'
                  : 'border border-white/30 text-white/85'
              }">${r.status}</span>
              <span class="text-white/50">${r.citationTag}</span>
            </div>
            <p class="text-white/90 leading-relaxed">&ldquo;${r.claim}&rdquo;</p>
            <p class="text-[11px] text-white/55">${r.explanation}</p>
          </div>`
        )
        .join('')}
    </div>

    <div class="border-t border-white/15 pt-3 space-y-1">
      <span class="block font-mono text-[10px] uppercase text-white/45">Annotated Draft With Inline Citations</span>
      <p class="text-[11px] text-white/80 leading-relaxed bg-black/50 p-3 border border-white/10">
        ${report.annotatedDraft}
      </p>
    </div>
  `;
}

btnUploadSources?.addEventListener('click', () => sourceFilesInput?.click());
sourceFilesInput?.addEventListener('change', async () => {
  if (!sourceFilesInput.files || sourceFilesInput.files.length === 0 || !sourceInput) return;
  const chunks: string[] = [];
  for (const file of Array.from(sourceFilesInput.files)) {
    const content = await file.text();
    chunks.push(`[Source: ${file.name}]\n${content.trim()}`);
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

executeAudit();