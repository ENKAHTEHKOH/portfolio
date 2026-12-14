import '../style.css';
import {
  CHRONOS_SCENARIOS,
  correlateArtifactBundle,
  parseWindowsEventViewerCsv,
  parseBrowserTakeoutJson,
  inspectLocalFilesForTimeline,
  type ChronosIncidentBundle,
  type UnifiedTimelineEvent,
} from '../sandboxes/chronos';

const scenarioSelect = document.getElementById('chronos-scenario') as HTMLSelectElement | null;
const scenarioDesc = document.getElementById('chronos-scenario-desc');
const inputRealFiles = document.getElementById('input-real-files') as HTMLInputElement | null;
const inputWinCsv = document.getElementById('input-win-csv') as HTMLInputElement | null;
const inputBrowserJson = document.getElementById('input-browser-json') as HTMLInputElement | null;
const btnScanFiles = document.getElementById('btn-scan-local-files');
const btnWinCsv = document.getElementById('btn-load-win-csv');
const btnBrowserJson = document.getElementById('btn-load-browser-json');
const btnExportCsv = document.getElementById('btn-export-chronos-csv');
const errorBox = document.getElementById('chronos-error');
const output = document.getElementById('chronos-output');

let activeBundle: ChronosIncidentBundle = structuredClone(CHRONOS_SCENARIOS[0]);
let latestTimeline: UnifiedTimelineEvent[] = [];

if (scenarioSelect) {
  CHRONOS_SCENARIOS.forEach((sc, idx) => {
    const opt = document.createElement('option');
    opt.value = String(idx);
    opt.textContent = sc.name;
    scenarioSelect.appendChild(opt);
  });
  const emptyOpt = document.createElement('option');
  emptyOpt.value = 'EMPTY';
  emptyOpt.textContent = 'Blank Workspace (Build From Your Own Files)';
  scenarioSelect.appendChild(emptyOpt);
}

function showError(msg: string | null): void {
  if (!errorBox) return;
  if (!msg) {
    errorBox.classList.add('hidden');
  } else {
    errorBox.textContent = msg;
    errorBox.classList.remove('hidden');
  }
}

function executeCorrelation(): void {
  if (scenarioDesc) scenarioDesc.textContent = activeBundle.description;
  if (!output) return;

  try {
    const { timeline, anomalies } = correlateArtifactBundle(activeBundle);
    latestTimeline = timeline;
    showError(null);

    output.innerHTML = `
      <div class="space-y-3">
        <div class="flex items-center justify-between font-mono border-b border-white/15 pb-2">
          <span class="text-white font-semibold">CAUSAL &amp; TEMPORAL INTEGRITY FINDINGS</span>
          <span class="text-white/60">${anomalies.length} ANOMAL${anomalies.length === 1 ? 'Y' : 'IES'} DETECTED</span>
        </div>

        ${
          anomalies.length === 0
            ? `<div class="border border-white/15 bg-black/40 p-4 text-white/80">
                 No clock rollbacks, file timestamp backdating, or out-of-order executions detected across ${timeline.length} correlated events.
               </div>`
            : `<div class="grid grid-cols-1 md:grid-cols-2 gap-3">
                ${anomalies
                  .map(
                    (a) => `
                    <div class="border border-white/25 bg-black/60 p-4 space-y-2">
                      <div class="flex items-center justify-between gap-2 font-mono text-[10px]">
                        <span class="px-1.5 py-0.5 bg-white text-black font-semibold">${a.severity}</span>
                        <span class="text-white/50">${a.ruleCode}</span>
                      </div>
                      <h3 class="text-sm font-medium text-white">${a.title}</h3>
                      <p class="text-white/80 leading-relaxed">${a.plainExplanation}</p>
                      <p class="font-mono text-[10px] text-white/50 border-t border-white/10 pt-2">
                        EVIDENCE: ${a.technicalEvidence}
                      </p>
                    </div>`
                  )
                  .join('')}
              </div>`
        }
      </div>

      <div class="space-y-3">
        <div class="flex items-center justify-between font-mono border-b border-white/15 pb-2">
          <span class="text-white font-semibold">UNIFIED NANOSECOND UTC TIMELINE (${timeline.length} EVENTS)</span>
          <span class="text-white/45">SORTED BY NORMALISED UTC</span>
        </div>

        <div class="border border-white/15 divide-y divide-white/10 font-mono text-[11px]">
          ${
            timeline.length === 0
              ? `<div class="p-4 text-white/45">No events loaded yet. Use the buttons above to ingest local files, a Windows Event CSV, or Browser History JSON.</div>`
              : timeline
                  .map(
                    (ev) => `
                    <div class="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 ${
                      ev.isFlagged ? 'bg-white/[0.06]' : 'bg-black/30'
                    }">
                      <div class="space-y-1">
                        <div class="flex flex-wrap items-center gap-2">
                          <span class="text-white font-medium">${ev.isoUtc}</span>
                          <span class="px-1.5 py-0.5 border border-white/20 text-[9px] text-white/75">${ev.source}</span>
                          <span class="text-white/45">[${ev.eventId}]</span>
                          ${
                            ev.isFlagged
                              ? '<span class="px-1.5 py-0.5 bg-white text-black font-semibold text-[9px]">FLAGGED</span>'
                              : ''
                          }
                        </div>
                        <div class="text-white/90 font-sans text-xs">${ev.entity}</div>
                      </div>
                      <div class="text-[10px] text-white/45 sm:text-right shrink-0">
                        ${ev.rawEpochNote}
                      </div>
                    </div>`
                  )
                  .join('')
          }
        </div>
      </div>
    `;
  } catch (err) {
    showError(`Timeline parsing error: ${err instanceof Error ? err.message : String(err)}`);
  }
}

scenarioSelect?.addEventListener('change', () => {
  if (scenarioSelect.value === 'EMPTY') {
    activeBundle = {
      name: 'Custom Device Investigation',
      description: 'Ingesting real files, Windows Event CSVs, and browser exports from your device.',
      evtx: [],
      browser: [],
      ntfs: [],
    };
  } else {
    const idx = Number(scenarioSelect.value || 0);
    activeBundle = structuredClone(CHRONOS_SCENARIOS[idx] || CHRONOS_SCENARIOS[0]);
  }
  executeCorrelation();
});

btnScanFiles?.addEventListener('click', () => inputRealFiles?.click());
inputRealFiles?.addEventListener('change', () => {
  if (!inputRealFiles.files || inputRealFiles.files.length === 0) return;
  const added = inspectLocalFilesForTimeline(inputRealFiles.files);
  activeBundle.ntfs.push(...added);
  executeCorrelation();
});

btnWinCsv?.addEventListener('click', () => inputWinCsv?.click());
inputWinCsv?.addEventListener('change', async () => {
  const file = inputWinCsv.files?.[0];
  if (!file) return;
  const parsed = parseWindowsEventViewerCsv(await file.text());
  if (parsed.length === 0) {
    showError('No valid Windows Event rows found. Ensure the CSV includes Date/Time and Event ID columns.');
    return;
  }
  activeBundle.evtx.push(...parsed);
  executeCorrelation();
});

btnBrowserJson?.addEventListener('click', () => inputBrowserJson?.click());
inputBrowserJson?.addEventListener('change', async () => {
  const file = inputBrowserJson.files?.[0];
  if (!file) return;
  try {
    const parsed = parseBrowserTakeoutJson(await file.text());
    if (parsed.length === 0) {
      showError('No browser history URLs with valid timestamps found in that JSON file.');
      return;
    }
    activeBundle.browser.push(...parsed);
    executeCorrelation();
  } catch (err) {
    showError(`Could not parse browser JSON: ${err instanceof Error ? err.message : String(err)}`);
  }
});

btnExportCsv?.addEventListener('click', () => {
  if (latestTimeline.length === 0) return;
  const header = 'iso_utc,source,event_id,category,entity,flagged,raw_epoch';
  const rows = latestTimeline.map(
    (e) =>
      `${e.isoUtc},"${e.source}",${e.eventId},${e.category},"${e.entity.replace(/"/g, '""')}",${e.isFlagged},"${e.rawEpochNote.replace(/"/g, '""')}"`
  );
  const blob = new Blob([[header, ...rows].join('\n')], { type: 'text/csv' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `chronos-timeline-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
});

executeCorrelation();