export interface BrowserFinding {
  severity: 'INFO' | 'WARN' | 'ANOMALY';
  category: string;
  message: string;
  offset?: number;
}

export interface BrowserForensicReport {
  filename: string;
  sizeBytes: number;
  sha256: string;
  detectedFormat: string;
  entropy: number;
  trailingBytes: number;
  metadata: Record<string, string | number>;
  findings: BrowserFinding[];
}

function computeShannonEntropy(bytes: Uint8Array): number {
  if (bytes.length === 0) return 0;
  const freq = new Uint32Array(256);
  for (let i = 0; i < bytes.length; i++) {
    freq[bytes[i]]++;
  }
  let entropy = 0;
  const len = bytes.length;
  for (let i = 0; i < 256; i++) {
    if (freq[i] > 0) {
      const p = freq[i] / len;
      entropy -= p * Math.log2(p);
    }
  }
  return Number(entropy.toFixed(4));
}

async function computeSha256(buffer: ArrayBuffer): Promise<string> {
  const hashBuffer = await crypto.subtle.digest('SHA-256', buffer);
  return Array.from(new Uint8Array(hashBuffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function startsWithBytes(bytes: Uint8Array, sig: number[]): boolean {
  if (bytes.length < sig.length) return false;
  for (let i = 0; i < sig.length; i++) {
    if (bytes[i] !== sig[i]) return false;
  }
  return true;
}

export async function inspectArrayBuffer(filename: string, buffer: ArrayBuffer): Promise<BrowserForensicReport> {
  const bytes = new Uint8Array(buffer);
  const view = new DataView(buffer);
  const sha256 = await computeSha256(buffer);
  const sampleSlice = bytes.subarray(0, Math.min(bytes.length, 1024 * 1024));
  const entropy = computeShannonEntropy(sampleSlice);

  let detectedFormat = 'UNKNOWN';
  if (startsWithBytes(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) detectedFormat = 'PNG';
  else if (startsWithBytes(bytes, [0xff, 0xd8, 0xff])) detectedFormat = 'JPEG';
  else if (startsWithBytes(bytes, [0x25, 0x50, 0x44, 0x46, 0x2d])) detectedFormat = 'PDF';
  else if (startsWithBytes(bytes, [0xd4, 0xc3, 0xb2, 0xa1])) detectedFormat = 'PCAP (LITTLE-ENDIAN)';
  else if (startsWithBytes(bytes, [0xa1, 0xb2, 0xc3, 0xd4])) detectedFormat = 'PCAP (BIG-ENDIAN)';
  else if (startsWithBytes(bytes, [0x50, 0x4b, 0x03, 0x04])) detectedFormat = 'ZIP / OOXML';

  const report: BrowserForensicReport = {
    filename,
    sizeBytes: bytes.length,
    sha256,
    detectedFormat,
    entropy,
    trailingBytes: 0,
    metadata: {},
    findings: [],
  };

  // Extension spoofing check
  const ext = filename.split('.').pop()?.toLowerCase() || '';
  const extExpected: Record<string, string> = { png: 'PNG', jpg: 'JPEG', jpeg: 'JPEG', pdf: 'PDF' };
  if (extExpected[ext] && detectedFormat !== 'UNKNOWN' && extExpected[ext] !== detectedFormat) {
    report.findings.push({
      severity: 'ANOMALY',
      category: 'EXTENSION_SPOOFING',
      message: `Extension .${ext} conflicts with binary magic header (${detectedFormat}).`,
      offset: 0,
    });
  }

  // PNG Big-Endian Chunk Parser
  if (detectedFormat === 'PNG') {
    let pos = 8;
    const decoder = new TextDecoder('utf-8', { fatal: false });
    while (pos + 12 <= bytes.length) {
      const length = view.getUint32(pos, false); // Big-Endian
      const type = String.fromCharCode(bytes[pos + 4], bytes[pos + 5], bytes[pos + 6], bytes[pos + 7]);
      const dataStart = pos + 8;
      const crcEnd = dataStart + length + 4;

      if (crcEnd > bytes.length) {
        report.findings.push({
          severity: 'ANOMALY',
          category: 'TRUNCATED_CHUNK',
          message: `PNG chunk '${type}' length (${length}) exceeds file boundary.`,
          offset: pos,
        });
        break;
      }

      if (type === 'tEXt' || type === 'iTXt') {
        const rawText = decoder.decode(bytes.subarray(dataStart, dataStart + length));
        const [k, v] = rawText.split('\0');
        if (k) report.metadata[`PNG:${k}`] = (v || '').slice(0, 80);
      }

      pos = crcEnd;
      if (type === 'IEND') {
        if (pos < bytes.length) {
          report.trailingBytes = bytes.length - pos;
          const tailEntropy = computeShannonEntropy(bytes.subarray(pos));
          report.findings.push({
            severity: 'ANOMALY',
            category: 'POST_EOF_PAYLOAD',
            message: `${report.trailingBytes} hidden bytes appended after IEND marker (entropy=${tailEntropy} bits/byte).`,
            offset: pos,
          });
        }
        break;
      }
    }
  }

  // PDF Structural Marker Scanner
  if (detectedFormat === 'PDF') {
    const ascii = new TextDecoder('latin1').decode(bytes);
    const eofMatches = [...ascii.matchAll(/%%EOF/g)];
    report.metadata['PDF:EOF_Markers'] = eofMatches.length;

    if (eofMatches.length > 1) {
      report.findings.push({
        severity: 'WARN',
        category: 'INCREMENTAL_REVISIONS',
        message: `Detected ${eofMatches.length} %%EOF markers (${eofMatches.length - 1} post-creation revisions).`,
      });
    }

    for (const tag of ['Author', 'Creator', 'Producer']) {
      const match = ascii.match(new RegExp(`/${tag}\\s*\\(([^)]{1,80})\\)`));
      if (match) report.metadata[`PDF:${tag}`] = match[1];
    }
  }

  // PCAP Packet Counter
  if (detectedFormat.startsWith('PCAP') && bytes.length >= 24) {
    const le = detectedFormat.includes('LITTLE');
    let pos = 24;
    let pkts = 0;
    while (pos + 16 <= bytes.length) {
      const inclLen = view.getUint32(pos + 8, le);
      if (pos + 16 + inclLen > bytes.length) break;
      pkts++;
      pos += 16 + inclLen;
    }
    report.metadata['PCAP:Packets'] = pkts;
  }

  if (report.findings.length === 0) {
    report.findings.push({
      severity: 'INFO',
      category: 'INTEGRITY_OK',
      message: 'No structural framing anomalies or post-EOF payloads detected.',
    });
  }

  return report;
}

// Generates a synthetic tampered PNG in memory so visitors can test with 1 click
export function buildSyntheticTamperedPng(): { filename: string; buffer: ArrayBuffer } {
  const magic = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  const textPayload = new TextEncoder().encode('Software\0GhostForge_v2.4');
  const textChunk = new Uint8Array(12 + textPayload.length);
  const tv = new DataView(textChunk.buffer);
  tv.setUint32(0, textPayload.length, false);
  textChunk.set([0x74, 0x45, 0x58, 0x74], 4); // "tEXt"
  textChunk.set(textPayload, 8);

  const iendChunk = new Uint8Array([0, 0, 0, 0, 0x49, 0x45, 0x4e, 0x44, 0xae, 0x42, 0x60, 0x82]);
  const hiddenTrailing = new Uint8Array(256);
  crypto.getRandomValues(hiddenTrailing);

  const total = new Uint8Array(magic.length + textChunk.length + iendChunk.length + hiddenTrailing.length);
  let offset = 0;
  total.set(magic, offset); offset += magic.length;
  total.set(textChunk, offset); offset += textChunk.length;
  total.set(iendChunk, offset); offset += iendChunk.length;
  total.set(hiddenTrailing, offset);

  return { filename: 'synthetic_suspect_artifact.png', buffer: total.buffer };
}