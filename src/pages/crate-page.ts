import '../style.css';
import { searchCandidateTracks, type TrackNode } from '../sandboxes/crate-discovery';
import {
  sequenceCrate,
  type EnergyCurve,
  type SequencedStep,
} from '../sandboxes/crate-sequencer';

const queryInput = document.getElementById('crate-query') as HTMLInputElement | null;
const curveSelect = document.getElementById('crate-curve') as HTMLSelectElement | null;
const btnSearch = document.getElementById('btn-search-crate') as HTMLButtonElement | null;
const btnResequence = document.getElementById('btn-resequence') as HTMLButtonElement | null;
const statusEl = document.getElementById('crate-status');
const exportBar = document.getElementById('export-bar');
const resultsEl = document.getElementById('crate-results');

let candidates: TrackNode[] = [];
let currentSet: SequencedStep[] = [];

function triggerDownload(filename: string, content: string, mime: string): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function renderSetlist(): void {
  if (!resultsEl) return;
  if (currentSet.length === 0) {
    resultsEl.innerHTML = `<div class="text-xs text-white/50">No tracks found. Try another artist, track, or genre.</div>`;
    exportBar?.classList.add('hidden');
    return;
  }

  exportBar?.classList.remove('hidden');
  resultsEl.innerHTML = currentSet
    .map((step) => {
      const t = step.track;
      const bpmVal = t.bpm ?? '';
      const keyVal = t.camelotCode ?? '';
      return `
        <div class="border border-white/15 bg-black/50 p-4 space-y-3 text-xs">
          <div class="flex flex-wrap items-start justify-between gap-3">
            <div class="flex items-start gap-3">
              ${
                t.artworkUrl
                  ? `<img src="${t.artworkUrl}" alt="" class="w-12 h-12 object-cover border border-white/15 shrink-0" />`
                  : `<div class="w-12 h-12 border border-white/15 bg-white/5 shrink-0"></div>`
              }
              <div class="space-y-0.5">
                <div class="font-mono text-[10px] text-white/45">#${String(step.position).padStart(2, '0')} &middot; ${t.genre}${t.releaseYear ? ` &middot; ${t.releaseYear}` : ''}</div>
                <div class="text-white font-medium text-sm">${t.title}</div>
                <div class="text-white/65">${t.artist}</div>
              </div>
            </div>

            <div class="flex items-center gap-2 font-mono text-[10px]">
              <label class="text-white/45">BPM
                <input data-id="${t.id}" data-field="bpm" type="number" min="40" max="220" value="${bpmVal}" placeholder="—" class="ml-1 w-14 bg-black border border-white/25 px-1.5 py-1 text-white" />
              </label>
              <label class="text-white/45">KEY
                <input data-id="${t.id}" data-field="camelotCode" type="text" maxlength="3" value="${keyVal}" placeholder="8A" class="ml-1 w-12 bg-black border border-white/25 px-1.5 py-1 text-white uppercase" />
              </label>
            </div>
          </div>

          <div class="flex flex-wrap items-center justify-between gap-2 text-[11px] text-white/55">
            <span>${step.transitionNote}</span>
            <span class="font-mono text-[10px] text-white/40">Target Energy: ${Math.round(step.targetEnergy * 100)}%</span>
          </div>

          ${
            t.previewUrl
              ? `<audio controls preload="none" src="${t.previewUrl}" class="w-full h-8 opacity-85"></audio>`
              : `<div class="font-mono text-[10px] text-white/40">Metadata only — no 30s preview available</div>`
          }
        </div>`;
    })
    .join('');
}

function runSequence(): void {
  const curve = (curveSelect?.value || 'WARM_UP') as EnergyCurve;
  currentSet = sequenceCrate(candidates, {
    targetLength: 10,
    curve,
    beamWidth: 5,
    maxBpmJumpPct: 0.04,
  });
  renderSetlist();
}

async function runSearch(): Promise<void> {
  const q = queryInput?.value.trim() || '';
  if (!q || !btnSearch) return;
  btnSearch.disabled = true;
  if (statusEl) statusEl.textContent = 'Searching catalog...';

  try {
    candidates = await searchCandidateTracks(q, 35);
    runSequence();
    if (statusEl) statusEl.textContent = `Found ${candidates.length} tracks — sequenced top ${currentSet.length}.`;
  } catch {
    if (statusEl) statusEl.textContent = 'Could not reach discovery API right now.';
  } finally {
    btnSearch.disabled = false;
  }
}

// Inline BPM & Camelot edits update the TrackNode in place
resultsEl?.addEventListener('change', (e) => {
  const target = e.target as HTMLInputElement;
  const id = target.getAttribute('data-id');
  const field = target.getAttribute('data-field');
  if (!id || !field) return;
  const track = candidates.find((c) => c.id === id);
  if (!track) return;

  if (field === 'bpm') {
    const val = Number(target.value);
    track.bpm = Number.isFinite(val) && val > 0 ? val : null;
  } else if (field === 'camelotCode') {
    track.camelotCode = target.value.trim().toUpperCase() || null;
  }
});

// Exporters
document.getElementById('btn-export-csv')?.addEventListener('click', () => {
  const rows = [
    ['Position', 'Artist', 'Title', 'BPM', 'Camelot', 'Genre', 'Year', 'Search Link'].join(','),
    ...currentSet.map((s) => {
      const q = encodeURIComponent(`${s.track.artist} ${s.track.title}`);
      return [
        s.position,
        `"${s.track.artist.replace(/"/g, '""')}"`,
        `"${s.track.title.replace(/"/g, '""')}"`,
        s.track.bpm ?? '',
        s.track.camelotCode ?? '',
        `"${s.track.genre}"`,
        s.track.releaseYear ?? '',
        `"https://www.youtube.com/results?search_query=${q}"`,
      ].join(',');
    }),
  ].join('\n');
  triggerDownload('crate-dig-sheet.csv', rows, 'text/csv;charset=utf-8');
});

document.getElementById('btn-export-m3u8')?.addEventListener('click', () => {
  const lines = [
    '#EXTM3U',
    ...currentSet.map(
      (s) =>
        `#EXTINF:${s.track.durationSec},${s.track.artist} - ${s.track.title}\n${s.track.previewUrl || `# metadata-only: ${s.track.artist} - ${s.track.title}`}`
    ),
  ].join('\n');
  triggerDownload('crate-setlist.m3u8', lines, 'audio/x-mpegurl');
});

document.getElementById('btn-export-json')?.addEventListener('click', () => {
  triggerDownload('crate-setlist.json', JSON.stringify(currentSet, null, 2), 'application/json');
});

btnSearch?.addEventListener('click', runSearch);
btnResequence?.addEventListener('click', runSequence);
curveSelect?.addEventListener('change', () => {
  if (candidates.length > 0) runSequence();
});