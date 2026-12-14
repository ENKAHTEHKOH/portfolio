import '../style.css';
import { CHRONOS_SCENARIOS, correlateArtifactBundle } from '../sandboxes/chronos';

const scenarioSelect = document.getElementById('chronos-scenario') as HTMLSelectElement | null;
const scenarioDesc = document.getElementById('chronos-scenario-desc');
const btnRun = document.getElementById('btn-run-chronos');
const output = document.getElementById('chronos-output');

if (scenarioSelect) {
  CHRONOS_SCENARIOS.forEach((sc, idx) => {
    const opt = document.createElement('option');
    opt.value = String(idx);
    opt.textContent = sc.name;
    scenarioSelect.appendChild(opt);
  });
}

function executeCorrelation(): void {
  const idx = Number(scenarioSelect?.value || 0);
  const bundle = CHRONOS_SCENARIOS[idx] || CHRONOS_SCENARIOS[0];
  if (scenarioDesc) scenarioDesc.textContent = bundle.description;
  if (!output) return;

  const { timeline, anomalies } = correlateArtifactBundle(bundle);

  output.innerHTML = `
    <!-- 1. Causal & Temporal Anomalies -->
    <div class="space-y-3">
      <div class="flex items-center justify-between font-mono border-b border-white/15 pb-2">
        <span class="text-white font-semibold">CAUSAL &amp; TEMPORAL INTEGRITY FINDINGS</span>
        <span class="text-white/60">${anomalies.length} ANOMAL${anomalies.length === 1 ? 'Y' : 'IES'} DETECTED</span>
      </div>

      ${
        anomalies.length === 0
          ? `<div class="border border-white/15 bg-black/40 p-4 text-white/80">
               No clock rollbacks, file timestamp backdating, or out-of-order executions detected across any log source.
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

    <!-- 2. Unified Nanosecond Timeline -->
    <div class="space-y-3">
      <div class="flex items-center justify-between font-mono border-b border-white/15 pb-2">
        <span class="text-white font-semibold">UNIFIED NANOSECOND UTC TIMELINE (${timeline.length} EVENTS)</span>
        <span class="text-white/45">SORTED BY NORMALISED UTC</span>
      </div>

      <div class="border border-white/15 divide-y divide-white/10 font-mono text-[11px]">
        ${timeline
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
          .join('')}
      </div>
    </div>
  `;
}

scenarioSelect?.addEventListener('change', executeCorrelation);
btnRun?.addEventListener('click', executeCorrelation);
executeCorrelation();