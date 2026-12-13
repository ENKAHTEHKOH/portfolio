import '../style.css';
import {
  inspectArrayBuffer,
  buildSyntheticTamperedPng,
  type BrowserForensicReport,
} from '../sandboxes/forensics';

const dropzone = document.getElementById('forensic-dropzone');
const fileInput = document.getElementById('forensic-file-input') as HTMLInputElement | null;
const btnSelectFile = document.getElementById('btn-select-file');
const btnRunSynthetic = document.getElementById('btn-run-synthetic');
const forensicOutput = document.getElementById('forensic-output');

function renderForensicReport(report: BrowserForensicReport): void {
  if (!forensicOutput) return;
  const metaEntries = Object.entries(report.metadata);

  forensicOutput.innerHTML = `
    <div class="flex flex-wrap items-center justify-between gap-2 border-b border-white/15 pb-3">
      <span class="text-white font-semibold">${report.filename}</span>
      <span class="px-2 py-0.5 bg-white text-black font-semibold text-[10px]">${report.detectedFormat}</span>
    </div>

    <div class="grid grid-cols-2 sm:grid-cols-3 gap-3 text-[11px]">
      <div><span class="block text-white/40">SIZE</span><span class="text-white">${report.sizeBytes.toLocaleString()} B</span></div>
      <div><span class="block text-white/40">RANDOMNESS (ENTROPY)</span><span class="text-white">${report.entropy} / 8.0</span></div>
      <div><span class="block text-white/40">TRAILING BYTES</span><span class="text-white">${report.trailingBytes} B</span></div>
    </div>

    <div class="text-[11px] break-all text-white/50">
      SHA-256 FINGERPRINT: <span class="text-white/80">${report.sha256}</span>
    </div>

    ${
      metaEntries.length > 0
        ? `<div class="border-t border-white/10 pt-3 space-y-1">
            <div class="text-[10px] text-white/40 uppercase">Extracted Internal Metadata</div>
            ${metaEntries
              .map(([k, v]) => `<div class="text-[11px]"><span class="text-white/50">${k}:</span> <span class="text-white">${v}</span></div>`)
              .join('')}
          </div>`
        : ''
    }

    <div class="border-t border-white/10 pt-3 space-y-1.5">
      <div class="text-[10px] text-white/40 uppercase">Inspection Findings (${report.findings.length})</div>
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

dropzone?.addEventListener('dragleave', () => dropzone.classList.remove('border-white'));

dropzone?.addEventListener('drop', (e) => {
  e.preventDefault();
  dropzone.classList.remove('border-white');
  const file = e.dataTransfer?.files?.[0];
  if (file) handleSelectedFile(file);
});