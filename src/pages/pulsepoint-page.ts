import '../style.css';
import {
  SAMPLE_PERSONAS,
  INITIAL_CHECKINS,
  validateCheckInInput,
  evaluateUserCheckIns,
  type DailyCheckIn,
} from '../sandboxes/pulsepoint';

const STORAGE_KEY = 'pulsepoint-checkins-v1';

function loadCheckIns(): DailyCheckIn[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return JSON.parse(raw) as DailyCheckIn[];
  } catch {
    // Fallback to initial seeded records
  }
  return [...INITIAL_CHECKINS];
}

function saveCheckIns(rows: DailyCheckIn[]): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(rows));
}

let checkIns = loadCheckIns();
let activeUserId = SAMPLE_PERSONAS[0].userId;

const personaSelect = document.getElementById('pulse-persona') as HTMLSelectElement | null;
const personaNote = document.getElementById('pulse-persona-note');
const form = document.getElementById('pulse-checkin-form') as HTMLFormElement | null;
const validationMsg = document.getElementById('pulse-validation-msg');
const dashboard = document.getElementById('pulse-dashboard');
const btnReset = document.getElementById('btn-pulse-reset');

if (personaSelect) {
  SAMPLE_PERSONAS.forEach((p) => {
    const opt = document.createElement('option');
    opt.value = String(p.userId);
    opt.textContent = p.displayName;
    personaSelect.appendChild(opt);
  });
}

function renderDashboard(): void {
  const persona = SAMPLE_PERSONAS.find((p) => p.userId === activeUserId) || SAMPLE_PERSONAS[0];
  if (personaNote) personaNote.textContent = persona.profileNote;
  if (!dashboard) return;

  const report = evaluateUserCheckIns(checkIns, activeUserId);
  const recentRows = checkIns
    .filter((r) => r.userId === activeUserId)
    .sort((a, b) => b.recordedAt.localeCompare(a.recordedAt) || b.checkinId - a.checkinId)
    .slice(0, 6);

  dashboard.innerHTML = `
    <div class="space-y-3 border-b border-white/15 pb-5">
      <div class="flex flex-wrap items-center justify-between gap-2 font-mono">
        <span class="px-2 py-0.5 ${
          report.status === 'STEADY BASELINE'
            ? 'bg-white text-black font-semibold'
            : 'border border-white/40 text-white'
        } text-[10px]">${report.status}</span>
        <span class="text-[11px] text-white/45">AUTOENCODER RECONSTRUCTION MSE: ${report.reconstructionError}</span>
      </div>
      <p class="text-sm text-white/90 leading-relaxed">${report.summary}</p>
    </div>

    <div class="grid grid-cols-3 gap-3 font-mono">
      <div class="border border-white/10 bg-black/40 p-3">
        <span class="block text-[10px] text-white/45">USUAL PULSE</span>
        <span class="text-base text-white">${report.avgHr} bpm</span>
      </div>
      <div class="border border-white/10 bg-black/40 p-3">
        <span class="block text-[10px] text-white/45">USUAL SLEEP</span>
        <span class="text-base text-white">${report.avgSleep} hrs</span>
      </div>
      <div class="border border-white/10 bg-black/40 p-3">
        <span class="block text-[10px] text-white/45">USUAL STEPS</span>
        <span class="text-base text-white">${report.avgSteps.toLocaleString()}</span>
      </div>
    </div>

    <div class="space-y-2">
      <span class="block font-mono text-[10px] uppercase text-white/45">Recent Logged Entries (daily_checkins)</span>
      <div class="border border-white/15 divide-y divide-white/10 font-mono text-[11px]">
        ${recentRows
          .map(
            (r) => `
            <div class="px-3 py-2 flex flex-wrap items-center justify-between gap-2">
              <span class="text-white/50">${r.recordedAt}</span>
              <span class="text-white">${r.restingHr} bpm &middot; ${r.sleepHours}h sleep &middot; ${r.stepCount.toLocaleString()} steps &middot; Energy ${r.energyScore}/5</span>
            </div>`
          )
          .join('')}
      </div>
    </div>

    <details class="border border-white/15 bg-black/40 p-3 font-mono text-[11px]">
      <summary class="cursor-pointer text-white/75 hover:text-white">UNDER THE BONNET: NORMALISED SQL QUERY &amp; INDEX</summary>
      <pre class="mt-2.5 text-white/60 overflow-x-auto leading-relaxed">${report.executedSql}</pre>
    </details>
  `;
}

personaSelect?.addEventListener('change', () => {
  activeUserId = Number(personaSelect.value);
  validationMsg?.classList.add('hidden');
  renderDashboard();
});

form?.addEventListener('submit', (e) => {
  e.preventDefault();
  const hr = Number((document.getElementById('input-hr') as HTMLInputElement).value);
  const sleep = Number((document.getElementById('input-sleep') as HTMLInputElement).value);
  const steps = Number((document.getElementById('input-steps') as HTMLInputElement).value);
  const energy = Number((document.getElementById('input-energy') as HTMLSelectElement).value);

  const error = validateCheckInInput(hr, sleep, steps, energy);
  if (error) {
    if (validationMsg) {
      validationMsg.textContent = error;
      validationMsg.classList.remove('hidden');
    }
    return;
  }

  validationMsg?.classList.add('hidden');
  const today = new Date().toISOString().slice(0, 10);
  checkIns.push({
    checkinId: Date.now(),
    userId: activeUserId,
    restingHr: hr,
    sleepHours: sleep,
    stepCount: steps,
    energyScore: energy,
    recordedAt: today,
  });
  saveCheckIns(checkIns);
  renderDashboard();
});

btnReset?.addEventListener('click', () => {
  checkIns = [...INITIAL_CHECKINS];
  saveCheckIns(checkIns);
  validationMsg?.classList.add('hidden');
  renderDashboard();
});

renderDashboard();