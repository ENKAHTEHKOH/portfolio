import '../style.css';
import {
  inspectArrayBuffer,
  buildSyntheticTamperedPng,
  type BrowserForensicReport,
} from '../sandboxes/forensics';
import { escapeHtml } from '../utils/escape';

const dropzone = document.getElementById('forensic-dropzone');
const fileInput = document.getElementById('forensic-file-input') as HTMLInputElement | null;
const btnSelectFile = document.getElementById('btn-select-file');
const btnRunSynthetic = document.getElementById('btn-run-synthetic');
const btnExport = document.getElementById('btn-export-forensics');
const forensicOutput = document.getElementById('forensic-output');

let latestReports: BrowserForensicReport[] = [];

function renderReports(reports: BrowserForensicReport[]): void {
  latestReports = reports;
  if (!forensicOutput) return;
  btnExport?.classList.toggle('hidden', reports.length === 0);

  forensicOutput.innerHTML = reports
    .map((report) => {
      const metaEntries = Object.entries(report.metadata);
      return `
        <div class="border border-white/15 bg-black/40 p-4 space-y-3">
          <div class="flex flex-wrap items-center justify-between gap-2 border-b border-white/15 pb-2.5">
            <span class="text-white font-semibold">${escapeHtml(report.filename)}</span>
            <span class="px-2 py-0.5 bg-white text-black font-semibold text-[10px]">${escapeHtml(report.detectedFormat)}</span>
          </div>

          <div class="grid grid-cols-3 gap-2 text-[11px]">
            <div><span class="block text-white/40">SIZE</span><span class="text-white">${report.sizeBytes.toLocaleString()} B</span></div>
            <div><span class="block text-white/40">ENTROPY</span><span class="text-white">${report.entropy} / 8.0</span></div>
            <div><span class="block text-white/40">TRAILING</span><span class="text-white">${report.trailingBytes} B</span></div>
          </div>

          <div class="text-[10px] break-all text-white/50">
            SHA-256: <span class="text-white/85">${report.sha256}</span>
          </div>

          ${
            metaEntries.length > 0
              ? `<div class="border-t border-white/10 pt-2 space-y-1">
                  ${metaEntries
                    .map(([k, v]) => `<div class="text-[11px]"><span class="text-white/50">${escapeHtml(k)}:</span> <span class="text-white">${escapeHtml(v)}</span></div>`)
                    .join('')}
                </div>`
              : ''
          }

          <div class="border-t border-white/10 pt-2 space-y-1.5">
            ${report.findings
              .map(
                (f) =>
                  `<div class="text-[11px] leading-relaxed">
                    <span class="px-1.5 py-0.5 border border-white/25 text-[9px] mr-1.5 ${
                      f.severity === 'ANOMALY' ? 'bg-white text-black font-semibold' : 'text-white/80'
                    }">${escapeHtml(f.severity)}</span>
                    <span class="text-white/90">[${escapeHtml(f.category)}]</span> ${escapeHtml(f.message)}
                  </div>`
              )
              .join('')}
          </div>
        </div>
      `;
    })
    .join('');
}

async function handleFiles(files: FileList | File[]): Promise<void> {
  const reports: BrowserForensicReport[] = [];
  for (const file of Array.from(files)) {
    const buffer = await file.arrayBuffer();
    reports.push(await inspectArrayBuffer(file.name, buffer));
  }
  renderReports(reports);
}

btnSelectFile?.addEventListener('click', (e) => {
  e.stopPropagation();
  fileInput?.click();
});

fileInput?.addEventListener('change', () => {
  if (fileInput.files && fileInput.files.length > 0) {
    handleFiles(fileInput.files);
  }
});

btnRunSynthetic?.addEventListener('click', async (e) => {
  e.stopPropagation();
  const { filename, buffer } = buildSyntheticTamperedPng();
  const report = await inspectArrayBuffer(filename, buffer);
  renderReports([report]);
});

btnExport?.addEventListener('click', (e) => {
  e.stopPropagation();
  if (latestReports.length === 0) return;
  const payload = {
    generatedAtUtc: new Date().toISOString(),
    tool: 'Provenance // Digital File & Metadata Authenticity Inspector',
    inspectedCount: latestReports.length,
    reports: latestReports,
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `provenance-audit-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(url);
});

dropzone?.addEventListener('dragover', (e) => {
  e.preventDefault();
  dropzone.classList.add('border-white');
});
dropzone?.addEventListener('dragleave', () => dropzone.classList.remove('border-white'));
dropzone?.addEventListener('drop', (e) => {
  e.preventDefault();
  dropzone.classList.remove('border-white');
  if (e.dataTransfer?.files && e.dataTransfer.files.length > 0) {
    handleFiles(e.dataTransfer.files);
  }
});