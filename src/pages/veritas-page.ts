import '../style.css';
import {
  checkSingleReference,
  SAMPLE_REFERENCE_LIST,
  type CheckedReference,
} from '../sandboxes/ref-checker';
import {
  analyzeDraftSections,
  type AnalyzedSentence,
  type RhetoricalSection,
} from '../sandboxes/citation-worthiness';
import { escapeHtml } from '../utils/escape';

const SAMPLE_DRAFT = [
  '## Introduction',
  'Prior work indicates that 42.3% of automated bibliographies contain formatting errors or hallucinated DOIs.',
  'Transformer architectures were introduced for sequence modelling (Vaswani et al., 2017).',
  '',
  '## Results',
  'In our experiment, the section-aware pipeline reduced false-positive alerts by 38.4% across 1,200 sentences.',
  '',
  '## Conclusion',
  'In this study, incorporating rhetorical context significantly improved citation-gap precision.',
].join('\n');

// Tab switching
const tabRefs = document.getElementById('tab-refs');
const tabMissing = document.getElementById('tab-missing');
const panelRefs = document.getElementById('panel-refs');
const panelMissing = document.getElementById('panel-missing');

function switchTab(active: 'refs' | 'missing'): void {
  const isRefs = active === 'refs';
  panelRefs?.classList.toggle('hidden', !isRefs);
  panelMissing?.classList.toggle('hidden', isRefs);
  if (tabRefs) {
    tabRefs.className = isRefs
      ? 'px-5 py-3 border-b-2 border-white text-white font-semibold cursor-pointer'
      : 'px-5 py-3 border-b-2 border-transparent text-white/50 hover:text-white cursor-pointer';
  }
  if (tabMissing) {
    tabMissing.className = !isRefs
      ? 'px-5 py-3 border-b-2 border-white text-white font-semibold cursor-pointer'
      : 'px-5 py-3 border-b-2 border-transparent text-white/50 hover:text-white cursor-pointer';
  }
}

tabRefs?.addEventListener('click', () => switchTab('refs'));
tabMissing?.addEventListener('click', () => switchTab('missing'));

// --- TAB 1: Reference Checker ---
const refInput = document.getElementById('ref-list-input') as HTMLTextAreaElement | null;
const btnSampleRefs = document.getElementById('btn-load-sample-refs');
const btnCheckRefs = document.getElementById('btn-check-refs') as HTMLButtonElement | null;
const refProgress = document.getElementById('ref-progress');
const refResults = document.getElementById('ref-results');

if (refInput) refInput.value = SAMPLE_REFERENCE_LIST;

function renderRefCard(item: CheckedReference, idx: number): string {
  const badgeStyle =
    item.status === 'VERIFIED'
      ? 'bg-white text-black font-semibold'
      : item.status === 'REVIEW'
        ? 'border border-white/50 text-white'
        : 'border border-white/25 text-white/60';
  const badgeText =
    item.status === 'VERIFIED' ? 'VERIFIED' : item.status === 'REVIEW' ? 'DOUBLE-CHECK' : 'NOT FOUND';
  const safeApa = (item.apaCitation || '').replace(/"/g, '&quot;');
  const safeBib = (item.bibtex || '').replace(/"/g, '&quot;');

  return `
    <div class="border border-white/15 bg-black/50 p-4 space-y-2 text-xs">
      <div class="flex items-center justify-between gap-2 font-mono text-[10px]">
        <span class="px-2 py-0.5 ${badgeStyle}">${badgeText}</span>
        <span class="text-white/40">#${idx + 1}</span>
      </div>
      <p class="text-white/55 text-[11px] italic">&ldquo;${escapeHtml(item.raw)}&rdquo;</p>
      <p class="text-white font-medium">${item.headline}</p>
      <p class="text-white/70">${item.explanation}</p>
      ${
        item.canonicalTitle && item.status !== 'NOT_FOUND'
          ? `<div class="border-t border-white/10 pt-2 flex flex-wrap gap-2 font-mono text-[10px]">
              ${item.apaCitation ? `<button type="button" data-copy="${safeApa}" class="px-2.5 py-1 border border-white/25 text-white hover:bg-white hover:text-black cursor-pointer">COPY APA</button>` : ''}
              ${item.bibtex ? `<button type="button" data-copy="${safeBib}" class="px-2.5 py-1 border border-white/25 text-white hover:bg-white hover:text-black cursor-pointer">COPY BIBTEX</button>` : ''}
              ${item.doiUrl ? `<a href="${item.doiUrl}" target="_blank" rel="noopener noreferrer" class="px-2.5 py-1 border border-white/15 text-white/70 hover:text-white">VIEW PAPER &nearr;</a>` : ''}
            </div>`
          : ''
      }
    </div>`;
}

async function runRefCheck(): Promise<void> {
  if (!refInput || !refResults || !btnCheckRefs) return;
  const lines = refInput.value.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  if (lines.length === 0) return;

  btnCheckRefs.disabled = true;
  refResults.innerHTML = '';
  const results: CheckedReference[] = [];

  for (let i = 0; i < lines.length; i++) {
    if (refProgress) refProgress.textContent = `Checking ${i + 1} of ${lines.length}...`;
    results.push(await checkSingleReference(lines[i]));
    refResults.innerHTML = results.map((r, idx) => renderRefCard(r, idx)).join('');
  }

  if (refProgress) {
    const ok = results.filter((r) => r.status === 'VERIFIED').length;
    refProgress.textContent = `Done: ${ok} of ${results.length} verified.`;
  }
  btnCheckRefs.disabled = false;
}

refResults?.addEventListener('click', (e) => {
  const target = e.target as HTMLElement;
  const text = target.getAttribute('data-copy');
  if (!text) return;
  navigator.clipboard.writeText(text).then(() => {
    const orig = target.textContent;
    target.textContent = 'COPIED!';
    setTimeout(() => (target.textContent = orig), 1200);
  });
});

btnSampleRefs?.addEventListener('click', () => {
  if (refInput) refInput.value = SAMPLE_REFERENCE_LIST;
  runRefCheck();
});
btnCheckRefs?.addEventListener('click', runRefCheck);

// --- TAB 2: Missing Citation Finder (Section-Aware) ---
const sectionSelect = document.getElementById('section-select') as HTMLSelectElement | null;
const yearFromInput = document.getElementById('year-from') as HTMLInputElement | null;
const yearToInput = document.getElementById('year-to') as HTMLInputElement | null;
const draftInput = document.getElementById('draft-input') as HTMLTextAreaElement | null;
const btnSampleDraft = document.getElementById('btn-load-sample-draft');
const btnScanDraft = document.getElementById('btn-scan-draft');
const draftSummary = document.getElementById('draft-summary');
const draftResults = document.getElementById('draft-results');

if (draftInput) draftInput.value = SAMPLE_DRAFT;

function renderSentenceCard(s: AnalyzedSentence): string {
  const label =
    s.priority === 'HIGH'
      ? 'NEEDS CITATION'
      : s.priority === 'MEDIUM'
        ? 'CONSIDER CITING'
        : s.priority === 'ALREADY_CITED'
          ? 'ALREADY CITED'
          : 'PROBABLY FINE';
  const style =
    s.priority === 'HIGH'
      ? 'bg-white text-black font-semibold'
      : s.priority === 'MEDIUM'
        ? 'border border-white/50 text-white'
        : 'border border-white/20 text-white/55';
  const safeQuery = s.searchQuery.replace(/"/g, '&quot;');

  return `
    <div class="border border-white/15 bg-black/50 p-4 space-y-2 text-xs">
      <div class="flex flex-wrap items-center justify-between gap-2 font-mono text-[10px]">
        <div class="flex items-center gap-2">
          <span class="px-2 py-0.5 ${style}">${label}</span>
          <span class="text-white/45">${s.rawHeading}</span>
        </div>
        ${
          s.priority === 'HIGH' || s.priority === 'MEDIUM'
            ? `<button type="button" data-find-papers="${safeQuery}" data-target="cand-${s.id}" class="px-2.5 py-1 border border-white/30 text-white hover:bg-white hover:text-black cursor-pointer">FIND PAPERS</button>`
            : ''
        }
      </div>
      <p class="text-white/90 leading-relaxed">&ldquo;${escapeHtml(s.text)}&rdquo;</p>
      <p class="text-[11px] text-white/55">${s.reasonCode}</p>
      <div id="cand-${s.id}" class="hidden border-t border-white/10 pt-2 space-y-1.5 text-[11px]"></div>
    </div>`;
}

function runDraftScan(): void {
  if (!draftInput || !draftResults) return;
  const chosenSection = (sectionSelect?.value || 'AUTO') as RhetoricalSection | 'AUTO';
  const analyzed = analyzeDraftSections(draftInput.value, chosenSection);
  const flagged = analyzed.filter((s) => s.priority === 'HIGH' || s.priority === 'MEDIUM').length;
  if (draftSummary) {
    draftSummary.textContent = `Scanned ${analyzed.length} sentence(s) — ${flagged} may need a citation.`;
  }
  draftResults.innerHTML = analyzed.map(renderSentenceCard).join('');
}

draftResults?.addEventListener('click', async (e) => {
  const target = e.target as HTMLElement;
  const query = target.getAttribute('data-find-papers');
  const boxId = target.getAttribute('data-target');
  if (!query || !boxId) return;

  const box = document.getElementById(boxId);
  if (!box) return;
  box.classList.remove('hidden');
  box.innerHTML = `<span class="font-mono text-[10px] text-white/45">Searching published papers...</span>`;

  const rawFrom = Number(yearFromInput?.value || 1900);
  const rawTo = Number(yearToInput?.value || 2026);
  const minYear = Math.min(rawFrom, rawTo);
  const maxYear = Math.max(rawFrom, rawTo);

  try {
    const url = `https://api.openalex.org/works?search=${encodeURIComponent(query)}&filter=publication_year:${minYear}-${maxYear}&per-page=3`;
    const resp = await fetch(url);
    const data = await resp.json();
    const works = data.results || [];
    if (works.length === 0) {
      box.innerHTML = `<span class="text-white/50">No papers found between ${minYear} and ${maxYear}. Try widening the year range or rephrasing this claim.</span>`;
      return;
    }
    box.innerHTML = works
      .map((w: any) => {
        const year = w.publication_year ? ` (${w.publication_year})` : '';
        const link = w.doi || w.id;
        return `<div class="text-white/80">&bull; <a href="${link}" target="_blank" rel="noopener noreferrer" class="underline hover:text-white">${w.title}</a>${year}</div>`;
      })
      .join('');
  } catch {
    box.innerHTML = `<span class="text-white/50">Could not load suggestions right now.</span>`;
  }
});

btnSampleDraft?.addEventListener('click', () => {
  if (draftInput) draftInput.value = SAMPLE_DRAFT;
  if (sectionSelect) sectionSelect.value = 'AUTO';
  runDraftScan();
});
btnScanDraft?.addEventListener('click', runDraftScan);
sectionSelect?.addEventListener('change', runDraftScan);