import './style.css';
import { GravityField, type ForceMode } from './physics';
import { HeptapodLogogram } from './logogram';
import { TesseractEngine, TIMELINE_MILESTONES } from './tesseract';
import {
  inspectArrayBuffer,
  buildSyntheticTamperedPng,
  type BrowserForensicReport,
} from './forensics';
import { sound } from './audio';
import { PROFILE } from './data/profile';
import { PROJECTS, type ProjectArtifact } from './data/projects';
import {
  runCitationAudit,
  DEFAULT_RESEARCH_SOURCE,
  DEFAULT_DRAFT_TEXT,
} from './citations';

// 1. Detect Photosensitive / Reduced-Motion Preference (OS or Saved)
const osPrefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const savedMotionPref = localStorage.getItem('portfolio-reduced-motion');
let isReducedMotion = savedMotionPref !== null ? savedMotionPref === 'true' : osPrefersReduced;

// 2. Boot Physics Canvas, Arrival Logogram & 4D Tesseract
const field = new GravityField('gravity-canvas');
const logogram = new HeptapodLogogram('logogram-canvas', `${PROFILE.fullName} // ${PROFILE.headline}`);
const tesseract = new TesseractEngine('tesseract-canvas');
const logogramLabel = document.getElementById('logogram-label');

if (isReducedMotion) {
  document.body.classList.add('reduced-motion');
  field.setReducedMotion(true);
  logogram.setReducedMotion(true);
  tesseract.setReducedMotion(true);
}

window.addEventListener('pointerdown', (e) => {
  if (isReducedMotion) return;
  const target = e.target as HTMLElement;
  if (
    target.closest('button') ||
    target.closest('a') ||
    target.closest('input') ||
    target.closest('#project-modal') ||
    target.closest('#cmd-modal') ||
    target.closest('#forensic-dropzone')
  ) {
    return;
  }
  field.triggerShockwave(e.clientX, e.clientY, 26);
  sound.playShockwave();
});

// 3. Hydrate Personal CV Identity & Contact Controls
const navHandle = document.getElementById('nav-handle');
const heroTitle = document.getElementById('hero-title');
const profileHeadline = document.getElementById('profile-headline');
const profileLocation = document.getElementById('profile-location');
const profileBio = document.getElementById('profile-bio');
const profileAvailability = document.getElementById('profile-availability');
const btnDownloadCv = document.getElementById('btn-download-cv') as HTMLAnchorElement | null;
const btnCopyEmail = document.getElementById('btn-copy-email');

if (navHandle) navHandle.textContent = PROFILE.handle;
if (heroTitle) heroTitle.textContent = PROFILE.fullName;
if (profileHeadline) profileHeadline.textContent = PROFILE.headline;
if (profileLocation) profileLocation.textContent = PROFILE.location.toUpperCase();
if (profileBio) profileBio.textContent = PROFILE.bio;
if (profileAvailability) profileAvailability.textContent = PROFILE.availability;
if (btnDownloadCv) btnDownloadCv.href = PROFILE.contact.cvPdfPath;

// Bind social links in Hero & Footer
const linkMap: Record<string, string> = {
  'link-github': PROFILE.contact.github,
  'link-linkedin': PROFILE.contact.linkedin,
  'footer-github': PROFILE.contact.github,
  'footer-linkedin': PROFILE.contact.linkedin,
  'footer-x': PROFILE.contact.x,
};
Object.entries(linkMap).forEach(([id, url]) => {
  const el = document.getElementById(id) as HTMLAnchorElement | null;
  if (el) el.href = url;
});

// One-click email copy with tactile feedback
btnCopyEmail?.addEventListener('click', async () => {
  sound.playConfirm();
  try {
    await navigator.clipboard.writeText(PROFILE.contact.email);
    btnCopyEmail.textContent = `COPIED: ${PROFILE.contact.email}`;
    setTimeout(() => {
      btnCopyEmail.textContent = 'COPY EMAIL';
    }, 2600);
  } catch {
    btnCopyEmail.textContent = PROFILE.contact.email;
  }
});

// 4. Glyph-Scramble Text Decoder
const GLYPHS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789/#*+=-_';

function scrambleText(el: HTMLElement | null, durationMs = 600): void {
  if (!el) return;
  const original = el.dataset.original || el.textContent?.trim() || '';
  el.dataset.original = original;

  if (isReducedMotion) {
    el.textContent = original;
    return;
  }

  const start = performance.now();

  function frame(now: number) {
    const progress = Math.min(1, (now - start) / durationMs);
    const revealCount = Math.floor(progress * original.length);

    let output = '';
    for (let i = 0; i < original.length; i++) {
      const char = original[i];
      if (char === ' ' || char === '\n') {
        output += char;
      } else if (i < revealCount) {
        output += char;
      } else {
        output += GLYPHS[Math.floor(Math.random() * GLYPHS.length)];
      }
    }
    el!.textContent = output;
    if (progress < 1) requestAnimationFrame(frame);
  }

  requestAnimationFrame(frame);
}

scrambleText(heroTitle, 750);
heroTitle?.addEventListener('mouseenter', () => {
  sound.playTick();
  scrambleText(heroTitle, 400);
});

// 5. Render Research & Publications
const publicationsList = document.getElementById('publications-list');
if (publicationsList) {
  PROFILE.publications.forEach((pub) => {
    const item = document.createElement('article');
    item.className =
      'border border-white/15 bg-[#050505] p-6 sm:p-8 space-y-3 hover:border-white/35 transition-colors';

    item.innerHTML = `
      <div class="flex flex-wrap items-center justify-between gap-2 font-mono text-xs">
        <span class="px-2 py-0.5 bg-white text-black font-semibold text-[10px]">${pub.venue} &middot; ${pub.type}</span>
        <span class="text-white/50">${pub.year}</span>
      </div>
      <h3 class="text-lg sm:text-xl font-medium text-white leading-snug">${pub.title}</h3>
      <p class="text-sm text-white/65 leading-relaxed">${pub.summary}</p>
      ${
        pub.url && pub.url !== '#'
          ? `<a href="${pub.url}" target="_blank" class="inline-block pt-1 font-mono text-xs text-white hover:underline">READ PAPER &nearr;</a>`
          : ''
      }
    `;
    item.addEventListener('mouseenter', () => {
      sound.playTick();
      logogram.setSeed(pub.title);
      if (logogramLabel) logogramLabel.textContent = `RESEARCH // ${pub.venue}`;
    });
    item.addEventListener('mouseleave', () => {
      logogram.setSeed(`${PROFILE.fullName} // ${PROFILE.headline}`);
      if (logogramLabel) logogramLabel.textContent = 'SEMANTIC // IDENTITY';
    });
    publicationsList.appendChild(item);
  });
}

// 6. Render Education, Experience & Certifications
const educationList = document.getElementById('education-list');
if (educationList) {
  PROFILE.education.forEach((edu) => {
    const row = document.createElement('div');
    row.className = 'p-5 space-y-1.5';
    row.innerHTML = `
      <div class="flex flex-wrap items-center justify-between gap-2 font-mono text-xs">
        <span class="text-white/50">${edu.period}</span>
        <span class="px-2 py-0.5 border border-white/20 text-[10px] text-white/80">${edu.status}</span>
      </div>
      <h4 class="text-base font-medium text-white">${edu.degree}</h4>
      <p class="font-mono text-xs text-white/60">${edu.institution}</p>
      ${edu.focus ? `<p class="text-xs text-white/50 pt-1">${edu.focus}</p>` : ''}
    `;
    educationList.appendChild(row);
  });
}

const experienceList = document.getElementById('experience-list');
if (experienceList) {
  PROFILE.experience.forEach((exp) => {
    const row = document.createElement('div');
    row.className = 'p-5 space-y-2';
    row.innerHTML = `
      <div class="flex flex-wrap items-center justify-between gap-2 font-mono text-xs">
        <span class="text-white/50">${exp.period}</span>
        <span class="text-white/50">${exp.location}</span>
      </div>
      <h4 class="text-base font-medium text-white">${exp.role}</h4>
      <p class="font-mono text-xs text-white/70">${exp.organisation}</p>
      <ul class="space-y-1.5 pt-2 text-xs text-white/60 list-disc list-inside leading-relaxed">
        ${exp.highlights.map((h) => `<li>${h}</li>`).join('')}
      </ul>
    `;
    experienceList.appendChild(row);
  });
}

const certificationsList = document.getElementById('certifications-list');
if (certificationsList) {
  PROFILE.certifications.forEach((cert) => {
    const badge = document.createElement('span');
    badge.className =
      'px-2.5 py-1 border border-white/15 bg-[#050505] text-white/75 hover:bg-white hover:text-black transition-colors cursor-default';
    badge.textContent = cert;
    badge.addEventListener('mouseenter', () => sound.playTick());
    certificationsList.appendChild(badge);
  });
}

// 7. Render Categorized Technical Stack Matrix
const skillsMatrix = document.getElementById('skills-matrix');
if (skillsMatrix) {
  PROFILE.skills.forEach((group) => {
    const col = document.createElement('div');
    col.className = 'bg-[#050505] p-6 space-y-4';
    col.innerHTML = `
      <h3 class="font-mono text-xs uppercase tracking-[0.15em] text-white/50 border-b border-white/10 pb-2">
        ${group.category}
      </h3>
      <div class="flex flex-wrap gap-2 font-mono text-xs">
        ${group.items
          .map(
            (skill) =>
              `<span class="px-2.5 py-1 border border-white/15 text-white/85 hover:bg-white hover:text-black transition-colors cursor-default skill-pill">${skill}</span>`
          )
          .join('')}
      </div>
    `;
    col.querySelectorAll('.skill-pill').forEach((pill) => {
      pill.addEventListener('mouseenter', () => sound.playTick());
    });
    skillsMatrix.appendChild(col);
  });
}

// 8. Render 3D Tactile Project Cards
const projectsGrid = document.getElementById('projects-grid');
const projectCount = document.getElementById('project-count');
if (projectCount) {
  projectCount.textContent = `${String(PROJECTS.length).padStart(2, '0')} INDEXED`;
}

if (projectsGrid) {
  PROJECTS.forEach((project) => {
    const card = document.createElement('article');
    card.className =
      'relative bg-[#050505] p-6 sm:p-8 flex flex-col justify-between gap-6 transition-transform duration-150 ease-out group cursor-pointer overflow-hidden';
    card.style.transformStyle = 'preserve-3d';

    card.innerHTML = `
      <div class="card-spotlight pointer-events-none absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity duration-200"></div>
      <div class="relative z-10 space-y-4">
        <div class="flex items-center justify-between font-mono text-xs">
          <span class="text-white/40">ARTIFACT // ${project.index}</span>
          <span class="px-2 py-0.5 border border-white/20 text-[10px] tracking-wider ${
            project.status === 'SHIPPED' ? 'bg-white text-black font-semibold' : 'text-white/60'
          }">${project.status}</span>
        </div>
        <h3 class="text-xl font-medium text-white group-hover:underline underline-offset-4">${project.title}</h3>
        <p class="text-sm text-white/60 leading-relaxed">${project.summary}</p>
      </div>

      <div class="relative z-10 space-y-4 pt-4 border-t border-white/10">
        <div class="flex flex-wrap gap-1.5 font-mono text-[11px] text-white/50">
          ${project.stack.map((tech) => `<span>[${tech}]</span>`).join(' ')}
        </div>
        <div class="font-mono text-xs text-white flex items-center justify-between">
          <span>INSPECT ARCHITECTURE</span>
          <span class="group-hover:translate-x-1 transition-transform">&rarr;</span>
        </div>
      </div>
    `;

    const spotlight = card.querySelector('.card-spotlight') as HTMLElement | null;

    card.addEventListener('mousemove', (e) => {
      if (isReducedMotion) return;
      const rect = card.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      const nx = (x / rect.width - 0.5) * 2;
      const ny = (y / rect.height - 0.5) * 2;

      card.style.transform = `perspective(900px) rotateX(${-ny * 4}deg) rotateY(${nx * 4}deg)`;
      if (spotlight) {
        spotlight.style.background = `radial-gradient(280px circle at ${x}px ${y}px, rgba(255,255,255,0.11), transparent 70%)`;
      }
    });

    card.addEventListener('mouseleave', () => {
      card.style.transform = 'perspective(900px) rotateX(0deg) rotateY(0deg)';
      logogram.setSeed(`${PROFILE.fullName} // ${PROFILE.headline}`);
      if (logogramLabel) logogramLabel.textContent = 'SEMANTIC // IDENTITY';
    });

    card.addEventListener('mouseenter', () => {
      sound.playTick();
      logogram.setSeed(`${project.title}-${project.stack.join('')}`);
      if (logogramLabel) logogramLabel.textContent = `ARTIFACT // ${project.index}`;
    });

    card.addEventListener('click', () => openProjectModal(project));
    projectsGrid.appendChild(card);
  });
}

// 9. Project Deep-Dive Modal
const modal = document.getElementById('project-modal');
const modalIndex = document.getElementById('modal-index');
const modalBody = document.getElementById('modal-body');
const modalClose = document.getElementById('modal-close');

function openProjectModal(project: ProjectArtifact): void {
  if (!modal || !modalIndex || !modalBody) return;
  sound.playConfirm();
  modalIndex.textContent = `ARTIFACT // ${project.index} — ${project.status}`;
  modalBody.innerHTML = `
    <h2 class="text-2xl font-medium text-white">${project.title}</h2>
    <p class="text-sm text-white/70 leading-relaxed">${project.summary}</p>
    
    <div class="border-t border-white/15 pt-4 space-y-2">
      <h4 class="font-mono text-xs uppercase tracking-wider text-white/50">Architecture &amp; Engineering</h4>
      <p class="text-sm text-white/80 leading-relaxed">${project.architectureNotes}</p>
    </div>

    <div class="border-t border-white/15 pt-4 space-y-2">
      <h4 class="font-mono text-xs uppercase tracking-wider text-white/50">Core CSIT Concepts</h4>
      <div class="flex flex-wrap gap-2 font-mono text-xs">
        ${project.csConcepts
          .map((c) => `<span class="px-2.5 py-1 border border-white/20 text-white">${c}</span>`)
          .join('')}
      </div>
    </div>
  `;
  modal.classList.remove('hidden');
}

modalClose?.addEventListener('click', () => {
  sound.playTick();
  modal?.classList.add('hidden');
});
modal?.addEventListener('click', (e) => {
  if (e.target === modal) modal.classList.add('hidden');
});

// 10. Header Controls (Force Mode, Motion, Sound, X-Ray)
const btnForce = document.getElementById('btn-force');
const modes: ForceMode[] = ['SINGULARITY', 'ORBIT', 'ATTRACT', 'REPEL'];
let modeIdx = 0;

function setForceMode(mode: ForceMode): void {
  field.forceMode = mode;
  modeIdx = modes.indexOf(mode);
  if (btnForce) {
    btnForce.textContent = `FIELD: ${mode}`;
  }
  sound.playTick();
}

btnForce?.addEventListener('click', () => {
  const next = modes[(modeIdx + 1) % modes.length];
  setForceMode(next);
});

const btnMotion = document.getElementById('btn-motion');

function syncMotionButton(): void {
  if (!btnMotion) return;
  btnMotion.textContent = isReducedMotion ? 'MOTION: OFF' : 'MOTION: ON';
  btnMotion.setAttribute('aria-pressed', String(isReducedMotion));
  btnMotion.classList.toggle('bg-white', isReducedMotion);
  btnMotion.classList.toggle('text-black', isReducedMotion);
}
syncMotionButton();

function toggleMotion(): boolean {
  isReducedMotion = !isReducedMotion;
  localStorage.setItem('portfolio-reduced-motion', String(isReducedMotion));
  document.body.classList.toggle('reduced-motion', isReducedMotion);
  field.setReducedMotion(isReducedMotion);
  logogram.setReducedMotion(isReducedMotion);
  tesseract.setReducedMotion(isReducedMotion);
  syncMotionButton();

  if (isReducedMotion) {
    document.querySelectorAll('#projects-grid article').forEach((card) => {
      (card as HTMLElement).style.transform = 'none';
    });
  }
  sound.playTick();
  return isReducedMotion;
}
btnMotion?.addEventListener('click', toggleMotion);

const btnSound = document.getElementById('btn-sound');
function toggleSound(): boolean {
  const isOn = sound.toggle();
  if (btnSound) {
    btnSound.textContent = `SOUND: ${isOn ? 'ON' : 'OFF'}`;
    btnSound.classList.toggle('bg-white', isOn);
    btnSound.classList.toggle('text-black', isOn);
  }
  return isOn;
}
btnSound?.addEventListener('click', toggleSound);

const btnXray = document.getElementById('btn-xray');
const telemetryHud = document.getElementById('telemetry-hud');
const hudFps = document.getElementById('hud-fps');
const hudCoords = document.getElementById('hud-coords');
const hudDilation = document.getElementById('hud-dilation');
const hudHorizon = document.getElementById('hud-horizon');
const hudNodes = document.getElementById('hud-nodes');
const headerDilation = document.getElementById('header-dilation');

function toggleXray(): boolean {
  sound.playConfirm();
  field.xrayMode = !field.xrayMode;
  document.body.classList.toggle('xray-active', field.xrayMode);
  telemetryHud?.classList.toggle('hidden', !field.xrayMode);
  if (btnXray) {
    btnXray.textContent = `X-RAY: ${field.xrayMode ? 'ON' : 'OFF'}`;
    btnXray.classList.toggle('bg-white', field.xrayMode);
    btnXray.classList.toggle('text-black', field.xrayMode);
  }
  return field.xrayMode;
}
btnXray?.addEventListener('click', toggleXray);

window.addEventListener('mousemove', (e) => {
  if (field.xrayMode && hudCoords) {
    hudCoords.textContent = `${e.clientX}, ${e.clientY}`;
  }
});

setInterval(() => {
  const ratio = isReducedMotion ? '1.00x' : `${field.dilationFactor.toFixed(2)}x`;
  if (headerDilation) {
    headerDilation.textContent = `Δτ/Δt: ${ratio}`;
  }

  if (field.xrayMode) {
    if (hudFps) hudFps.textContent = `${field.currentFps}`;
    if (hudDilation) hudDilation.textContent = ratio;
    if (hudHorizon) hudHorizon.textContent = `${(field.horizonElapsedMs / 1000).toFixed(1)}s`;
    if (hudNodes) hudNodes.textContent = `${field.getNodeCount()}`;
  }
}, 120);

// 11. Interactive Shell / Command Palette (Ctrl+K)
const cmdModal = document.getElementById('cmd-modal');
const cmdInput = document.getElementById('cmd-input') as HTMLInputElement | null;
const cmdOutput = document.getElementById('cmd-output');
const btnCmd = document.getElementById('btn-cmd');

function openCmd(): void {
  if (!cmdModal || !cmdInput) return;
  sound.playConfirm();
  cmdModal.classList.remove('hidden');
  cmdInput.value = '';
  cmdInput.focus();
}

function logCmd(text: string, bright = false): void {
  if (!cmdOutput) return;
  const line = document.createElement('div');
  line.className = bright ? 'text-white' : 'text-white/60';
  line.textContent = text;
  cmdOutput.appendChild(line);
  cmdOutput.scrollTop = cmdOutput.scrollHeight;
}

btnCmd?.addEventListener('click', openCmd);
cmdModal?.addEventListener('click', (e) => {
  if (e.target === cmdModal) cmdModal.classList.add('hidden');
});

window.addEventListener('keydown', (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
    e.preventDefault();
    if (!cmdModal) return;
    cmdModal.classList.contains('hidden') ? openCmd() : cmdModal.classList.add('hidden');
  } else if (e.key === 'Escape') {
    modal?.classList.add('hidden');
    cmdModal?.classList.add('hidden');
  }
});

cmdInput?.addEventListener('keydown', (e) => {
  if (e.key !== 'Enter') return;
  const raw = cmdInput.value.trim().toLowerCase();
  cmdInput.value = '';
  if (!raw) return;

  logCmd(`$ ${raw}`, true);

  if (raw === 'help') {
    logCmd('COMMANDS: education | publications | email | singularity | shockwave | orbit | repel | attract | motion | xray | sound | ls | inspect 00 | inspect 01 | clear');
  } else if (raw === 'education') {
    PROFILE.education.forEach((ed) => logCmd(`[${ed.period}] ${ed.degree} (${ed.status})`));
  } else if (raw === 'publications') {
    PROFILE.publications.forEach((p) => logCmd(`[${p.venue} · ${p.year}] ${p.title}`));
  } else if (raw === 'email') {
    logCmd(`CONTACT: ${PROFILE.contact.email}`);
  } else if (raw === 'shockwave') {
    field.triggerShockwave(window.innerWidth / 2, window.innerHeight / 2, 34);
    sound.playShockwave();
    logCmd('IMPULSE DETONATED AT VIEWPORT ORIGIN.');
  } else if (raw === 'singularity' || raw === 'orbit' || raw === 'repel' || raw === 'attract') {
    setForceMode(raw.toUpperCase() as ForceMode);
    logCmd(`PHYSICS VECTOR MODE SET TO [${raw.toUpperCase()}].`);
  } else if (raw === 'motion') {
    const reduced = toggleMotion();
    logCmd(`MOTION ENGINE: ${reduced ? 'DISABLED (SAFE MODE)' : 'ACTIVE'}.`);
  } else if (raw === 'xray') {
    const state = toggleXray();
    logCmd(`X-RAY TELEMETRY: ${state ? 'ENABLED' : 'DISABLED'}.`);
  } else if (raw === 'sound') {
    const state = toggleSound();
    logCmd(`WEB AUDIO SYNTH: ${state ? 'ONLINE' : 'MUTED'}.`);
  } else if (raw === 'ls') {
    PROJECTS.forEach((p) => logCmd(`[${p.index}] ${p.title} (${p.status})`));
  } else if (raw.startsWith('inspect')) {
    const idx = raw.split(' ')[1];
    const found = PROJECTS.find((p) => p.index === idx);
    if (found) {
      cmdModal?.classList.add('hidden');
      openProjectModal(found);
    } else {
      logCmd(`ARTIFACT '${idx || ''}' NOT FOUND.`);
    }
  } else if (raw === 'clear') {
    if (cmdOutput) cmdOutput.innerHTML = '';
  } else {
    logCmd(`UNKNOWN COMMAND: '${raw}'. TYPE 'help'.`);
  }
});

// 12. Arrival Semantic Synthesizer & Programmatic SVG Export
const logogramInput = document.getElementById('logogram-input') as HTMLInputElement | null;
const btnExportSvg = document.getElementById('btn-export-svg');

logogramInput?.addEventListener('input', () => {
  const val = logogramInput.value.trim();
  const seed = val.length > 0 ? val.toUpperCase() : `${PROFILE.fullName} // ${PROFILE.headline}`;
  logogram.setSeed(seed);
  if (logogramLabel) {
    logogramLabel.textContent = val.length > 0 ? `GLYPH // ${seed.slice(0, 14)}` : 'SEMANTIC // IDENTITY';
  }
  sound.playTick();
});

btnExportSvg?.addEventListener('click', () => {
  sound.playConfirm();
  const label = logogramInput?.value.trim() || 'semantic-identity';
  logogram.exportSvg(label);
});

const btnLogogramInfo = document.getElementById('btn-logogram-info');
const logogramSpec = document.getElementById('logogram-spec');

btnLogogramInfo?.addEventListener('click', () => {
  if (!logogramSpec || !btnLogogramInfo) return;
  sound.playTick();
  const isHidden = logogramSpec.classList.toggle('hidden');
  btnLogogramInfo.setAttribute('aria-expanded', String(!isHidden));
  btnLogogramInfo.classList.toggle('bg-white', !isHidden);
  btnLogogramInfo.classList.toggle('text-black', !isHidden);
});

// 13. 4D Tesseract Timeline Scrubber & Pretoria SAST Telemetry Beacon
const scrubber = document.getElementById('tesseract-scrubber') as HTMLInputElement | null;
const epochPhase = document.getElementById('epoch-phase');
const epochAngle = document.getElementById('epoch-angle');
const epochTitle = document.getElementById('epoch-title');
const epochDetail = document.getElementById('epoch-detail');

scrubber?.addEventListener('input', () => {
  const rad = Number(scrubber.value) / 100;
  tesseract.scrubToAngle(rad);
  if (epochAngle) epochAngle.textContent = `θw = ${rad.toFixed(2)} rad`;

  let closest = TIMELINE_MILESTONES[0];
  let minDiff = Infinity;
  for (const m of TIMELINE_MILESTONES) {
    const diff = Math.abs(rad - m.angleW);
    if (diff < minDiff) {
      minDiff = diff;
      closest = m;
    }
  }

  if (epochPhase) epochPhase.textContent = closest.phase;
  if (epochTitle) epochTitle.textContent = closest.label;
  if (epochDetail) epochDetail.textContent = closest.detail;
});

const beaconClock = document.getElementById('beacon-clock');
const beaconUptime = document.getElementById('beacon-uptime');
const bootTimestamp = Date.now();

setInterval(() => {
  if (beaconClock) {
    const nowStr = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Africa/Johannesburg',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    }).format(new Date());
    beaconClock.textContent = `PRETORIA // SAST ${nowStr}`;
  }

  if (beaconUptime) {
    const elapsedSec = Math.floor((Date.now() - bootTimestamp) / 1000);
    const mins = String(Math.floor(elapsedSec / 60)).padStart(2, '0');
    const secs = String(elapsedSec % 60).padStart(2, '0');
    beaconUptime.textContent = `${mins}m ${secs}s`;
  }
}, 1000);

// 14. Live Client-Side Binary Forensic Sandbox (Artifact // 01)
const dropzone = document.getElementById('forensic-dropzone');
const fileInput = document.getElementById('forensic-file-input') as HTMLInputElement | null;
const btnSelectFile = document.getElementById('btn-select-file');
const btnRunSynthetic = document.getElementById('btn-run-synthetic');
const forensicOutput = document.getElementById('forensic-output');

function renderForensicReport(report: BrowserForensicReport): void {
  if (!forensicOutput) return;
  sound.playConfirm();
  logogram.setSeed(`${report.filename}-${report.sha256.slice(0, 12)}`);
  if (logogramLabel) logogramLabel.textContent = `HASH // ${report.sha256.slice(0, 10).toUpperCase()}`;

  const metaEntries = Object.entries(report.metadata);
  forensicOutput.innerHTML = `
    <div class="flex flex-wrap items-center justify-between gap-2 border-b border-white/15 pb-3">
      <span class="text-white font-semibold">${report.filename}</span>
      <span class="px-2 py-0.5 bg-white text-black font-semibold text-[10px]">${report.detectedFormat}</span>
    </div>

    <div class="grid grid-cols-2 sm:grid-cols-3 gap-3 text-[11px]">
      <div><span class="block text-white/40">SIZE</span><span class="text-white">${report.sizeBytes.toLocaleString()} B</span></div>
      <div><span class="block text-white/40">ENTROPY</span><span class="text-white">${report.entropy} / 8.0</span></div>
      <div><span class="block text-white/40">POST-EOF</span><span class="text-white">${report.trailingBytes} B</span></div>
    </div>

    <div class="text-[11px] break-all text-white/50">
      SHA-256: <span class="text-white/80">${report.sha256}</span>
    </div>

    ${
      metaEntries.length > 0
        ? `<div class="border-t border-white/10 pt-3 space-y-1">
            <div class="text-[10px] text-white/40 uppercase">Extracted Structural Metadata</div>
            ${metaEntries
              .map(([k, v]) => `<div class="text-[11px]"><span class="text-white/50">${k}:</span> <span class="text-white">${v}</span></div>`)
              .join('')}
          </div>`
        : ''
    }

    <div class="border-t border-white/10 pt-3 space-y-1.5">
      <div class="text-[10px] text-white/40 uppercase">Forensic Findings (${report.findings.length})</div>
      ${report.findings
        .map(
          (f) =>
            `<div class="text-[11px] leading-relaxed">
              <span class="px-1.5 py-0.5 border border-white/25 text-[9px] mr-1.5 ${
                f.severity === 'ANOMALY' ? 'bg-white text-black font-semibold' : 'text-white/80'
              }">${f.severity}</span>
              <span class="text-white/90">[${f.category}]</span> ${f.message}
            </div>`
        )
        .join('')}
    </div>
  `;
}

async function handleSelectedFile(file: File): Promise<void> {
  const buffer = await file.arrayBuffer();
  const report = await inspectArrayBuffer(file.name, buffer);
  renderForensicReport(report);
}

btnSelectFile?.addEventListener('click', (e) => {
  e.stopPropagation();
  fileInput?.click();
});

fileInput?.addEventListener('change', () => {
  const file = fileInput.files?.[0];
  if (file) handleSelectedFile(file);
});

btnRunSynthetic?.addEventListener('click', async (e) => {
  e.stopPropagation();
  const { filename, buffer } = buildSyntheticTamperedPng();
  const report = await inspectArrayBuffer(filename, buffer);
  renderForensicReport(report);
});

dropzone?.addEventListener('dragover', (e) => {
  e.preventDefault();
  dropzone.classList.add('border-white');
});

dropzone?.addEventListener('dragleave', () => {
  dropzone.classList.remove('border-white');
});

dropzone?.addEventListener('drop', (e) => {
  e.preventDefault();
  dropzone.classList.remove('border-white');
  const file = e.dataTransfer?.files?.[0];
  if (file) handleSelectedFile(file);
});

// 14B. Live Local-First Research & Citation Checker (Artifact // 02)
const citationSourceInput = document.getElementById('citation-source-input') as HTMLTextAreaElement | null;
const citationDraftInput = document.getElementById('citation-draft-input') as HTMLTextAreaElement | null;
const btnVerifyCitations = document.getElementById('btn-verify-citations');
const btnResetCitations = document.getElementById('btn-reset-citations');
const citationOutput = document.getElementById('citation-output');

if (citationSourceInput) citationSourceInput.value = DEFAULT_RESEARCH_SOURCE;
if (citationDraftInput) citationDraftInput.value = DEFAULT_DRAFT_TEXT;

function executeCitationAudit(): void {
  if (!citationSourceInput || !citationDraftInput || !citationOutput) return;
  sound.playConfirm();

  const report = runCitationAudit(citationSourceInput.value, citationDraftInput.value);
  logogram.setSeed(`veritas-${report.verifiedCount}-${report.flaggedCount}`);
  if (logogramLabel) logogramLabel.textContent = `VERITAS // ${report.verifiedCount} VERIFIED`;

  citationOutput.innerHTML = `
    <div class="flex flex-wrap items-center justify-between gap-2 border-b border-white/15 pb-3 font-mono">
      <span class="text-white font-semibold">AUDIT SUMMARY</span>
      <span class="text-[11px] text-white/70">${report.verifiedCount} VERIFIED &middot; ${report.flaggedCount} FLAGGED (${report.indexedPassages} PASSAGES INDEXED)</span>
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
      <span class="block font-mono text-[10px] uppercase text-white/45">Annotated Output With Inline Citations</span>
      <p class="text-[11px] text-white/80 leading-relaxed bg-black/50 p-3 border border-white/10">
        ${report.annotatedDraft}
      </p>
    </div>
  `;
}

btnVerifyCitations?.addEventListener('click', executeCitationAudit);
btnResetCitations?.addEventListener('click', () => {
  if (citationSourceInput) citationSourceInput.value = DEFAULT_RESEARCH_SOURCE;
  if (citationDraftInput) citationDraftInput.value = DEFAULT_DRAFT_TEXT;
  executeCitationAudit();
});

// 15. Footer Hover Ticks
document.querySelectorAll('.interactive-tick').forEach((el) => {
  el.addEventListener('mouseenter', () => sound.playTick());
});