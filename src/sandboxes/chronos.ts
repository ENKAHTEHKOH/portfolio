export interface RawEvtxInput {
  EventRecordID: number;
  EventID: number;
  TimeCreated: string;
  SubjectUserName: string;
  TargetProcess?: string;
}

export interface RawBrowserInput {
  url: string;
  visitTimeWebkit: string; // 64-bit WebKit microseconds since 1601-01-01
  downloadedFile?: string;
}

export interface RawNtfsInput {
  mftEntry: number;
  filename: string;
  siCreatedFiletime: string; // 64-bit NTFS 100ns intervals since 1601-01-01
  fnCreatedFiletime: string;
}

export interface ChronosIncidentBundle {
  name: string;
  description: string;
  evtx: RawEvtxInput[];
  browser: RawBrowserInput[];
  ntfs: RawNtfsInput[];
}

export interface UnifiedTimelineEvent {
  eventId: string;
  timestampNs: bigint;
  isoUtc: string;
  source: 'WINDOWS EVTX' | 'BROWSER HISTORY' | 'NTFS FILE SYSTEM';
  category: 'AUTH' | 'PROCESS' | 'DOWNLOAD' | 'WEB_VISIT' | 'FILE_CREATE' | 'AUDIT_WIPE';
  entity: string;
  actor: string;
  recordNum?: number;
  rawEpochNote: string;
  isFlagged: boolean;
}

export interface CausalAnomaly {
  severity: 'CRITICAL' | 'HIGH' | 'MEDIUM';
  ruleCode: string;
  title: string;
  plainExplanation: string;
  technicalEvidence: string;
  involvedIds: string[];
}

export interface ChronosAuditResult {
  timeline: UnifiedTimelineEvent[];
  anomalies: CausalAnomaly[];
}

// 1601-01-01 to 1970-01-01 offset in nanoseconds (11,644,473,600 seconds)
const EPOCH_1601_TO_1970_NS = 11_644_473_600n * 1_000_000_000n;

function isoToNs(isoStr: string): bigint {
  const d = new Date(isoStr);
  const ms = BigInt(d.getTime());
  // Preserve sub-millisecond fractional digits if present in ISO string
  const fracMatch = isoStr.match(/\.(\d+)/);
  let subMsNs = 0n;
  if (fracMatch) {
    const padded = fracMatch[1].padEnd(9, '0').slice(0, 9);
    subMsNs = BigInt(padded) % 1_000_000n;
  }
  return ms * 1_000_000n + subMsNs;
}

function webkitToNs(webkitMicrosec: string): bigint {
  return BigInt(webkitMicrosec) * 1_000n - EPOCH_1601_TO_1970_NS;
}

function filetimeToNs(filetime100Ns: string): bigint {
  return BigInt(filetime100Ns) * 100n - EPOCH_1601_TO_1970_NS;
}

function nsToIso(ns: bigint): string {
  const ms = Number(ns / 1_000_000n);
  const remNs = Number(ns % 1_000_000_000n);
  const d = new Date(ms);
  const base = d.toISOString().slice(0, 19);
  const nanoStr = String(Math.abs(remNs)).padStart(9, '0');
  return `${base}.${nanoStr}Z`;
}

export function correlateArtifactBundle(bundle: ChronosIncidentBundle): ChronosAuditResult {
  const events: UnifiedTimelineEvent[] = [];
  const anomalies: CausalAnomaly[] = [];
  const flaggedIds = new Set<string>();

  // 1. Parse Windows Event Logs
  for (const item of bundle.evtx) {
    const ns = isoToNs(item.TimeCreated);
    let category: UnifiedTimelineEvent['category'] = 'AUTH';
    let entity = `Event ID ${item.EventID}`;

    if (item.EventID === 4624) {
      category = 'AUTH';
      entity = `Interactive User Logon (${item.SubjectUserName})`;
    } else if (item.EventID === 4688) {
      category = 'PROCESS';
      entity = item.TargetProcess || 'Unknown Process';
    } else if (item.EventID === 1102) {
      category = 'AUDIT_WIPE';
      entity = 'Security Audit Log Cleared (Event 1102)';
    }

    events.push({
      eventId: `EVTX-${item.EventRecordID}`,
      timestampNs: ns,
      isoUtc: nsToIso(ns),
      source: 'WINDOWS EVTX',
      category,
      entity,
      actor: item.SubjectUserName,
      recordNum: item.EventRecordID,
      rawEpochNote: `ISO-8601 (${item.TimeCreated})`,
      isFlagged: false,
    });
  }

  // 2. Parse Browser History (WebKit 64-bit Epoch)
  bundle.browser.forEach((item, idx) => {
    const ns = webkitToNs(item.visitTimeWebkit);
    events.push({
      eventId: `WEB-${String(idx + 1).padStart(3, '0')}`,
      timestampNs: ns,
      isoUtc: nsToIso(ns),
      source: 'BROWSER HISTORY',
      category: item.downloadedFile ? 'DOWNLOAD' : 'WEB_VISIT',
      entity: item.downloadedFile || item.url,
      actor: 'Browser Profile',
      rawEpochNote: `WebKit μs: ${item.visitTimeWebkit}`,
      isFlagged: false,
    });
  });

  // 3. Parse NTFS Master File Table ($SI vs $FN 100ns FILETIME)
  const ntfsMap = new Map<string, { siNs: bigint; fnNs: bigint; eventId: string }>();
  for (const item of bundle.ntfs) {
    const siNs = filetimeToNs(item.siCreatedFiletime);
    const fnNs = filetimeToNs(item.fnCreatedFiletime);
    const eventId = `MFT-${item.mftEntry}`;
    ntfsMap.set(eventId, { siNs, fnNs, eventId });

    events.push({
      eventId,
      timestampNs: siNs,
      isoUtc: nsToIso(siNs),
      source: 'NTFS FILE SYSTEM',
      category: 'FILE_CREATE',
      entity: item.filename,
      actor: 'NTFS Kernel',
      recordNum: item.mftEntry,
      rawEpochNote: `FILETIME: ${item.siCreatedFiletime}`,
      isFlagged: false,
    });
  }

  // Rule A: Windows EventRecordID Monotonicity & Sequence Gaps
  const evtxSorted = events
    .filter((e) => e.source === 'WINDOWS EVTX' && e.recordNum !== undefined)
    .sort((a, b) => (a.recordNum || 0) - (b.recordNum || 0));

  for (let i = 1; i < evtxSorted.length; i++) {
    const prev = evtxSorted[i - 1];
    const curr = evtxSorted[i];
    const gap = (curr.recordNum || 0) - (prev.recordNum || 0) - 1;

    if (gap > 0) {
      flaggedIds.add(prev.eventId);
      flaggedIds.add(curr.eventId);
      anomalies.push({
        severity: 'HIGH',
        ruleCode: 'LOG_SEQUENCE_GAP',
        title: `${gap} Missing Windows Log Record(s)`,
        plainExplanation: `Sequential Windows log numbers jumped from #${prev.recordNum} to #${curr.recordNum}, showing that ${gap} intermediate record(s) are missing.`,
        technicalEvidence: `EventRecordID discontinuity: ${prev.recordNum} -> ${curr.recordNum}.`,
        involvedIds: [prev.eventId, curr.eventId],
      });
    }

    if (curr.timestampNs < prev.timestampNs) {
      const diffSec = Number(prev.timestampNs - curr.timestampNs) / 1_000_000_000;
      flaggedIds.add(prev.eventId);
      flaggedIds.add(curr.eventId);
      anomalies.push({
        severity: 'CRITICAL',
        ruleCode: 'CLOCK_ROLLBACK',
        title: 'System Clock Turned Backward',
        plainExplanation: `A newer Windows log entry (#${curr.recordNum}) carries a timestamp ${diffSec.toFixed(1)} seconds earlier than an older entry (#${prev.recordNum}), proving the system clock was rolled back.`,
        technicalEvidence: `${curr.eventId} (${curr.isoUtc}) < ${prev.eventId} (${prev.isoUtc}).`,
        involvedIds: [prev.eventId, curr.eventId],
      });
    }
  }

  // Rule B: NTFS Timestomp Detection ($STANDARD_INFORMATION vs $FILE_NAME)
  ntfsMap.forEach(({ siNs, fnNs, eventId }) => {
    const ev = events.find((e) => e.eventId === eventId);
    if (!ev) return;
    if (siNs < fnNs) {
      const hoursBackdated = Number(fnNs - siNs) / 3_600_000_000_000;
      flaggedIds.add(eventId);
      anomalies.push({
        severity: 'CRITICAL',
        ruleCode: 'NTFS_TIMESTOMP',
        title: `Backdated File Creation Timestamp (${ev.entity})`,
        plainExplanation: `The user-visible creation date of '${ev.entity}' was backdated by ${hoursBackdated.toFixed(1)} hours compared to the Windows kernel's protected internal record.`,
        technicalEvidence: `$SI Created (${nsToIso(siNs)}) precedes $FN Created (${nsToIso(fnNs)}).`,
        involvedIds: [eventId],
      });
    }
  });

  // Rule C: Audit Log Wipe (Event 1102)
  for (const ev of events) {
    if (ev.category === 'AUDIT_WIPE') {
      flaggedIds.add(ev.eventId);
      anomalies.push({
        severity: 'CRITICAL',
        ruleCode: 'AUDIT_LOG_CLEARED',
        title: 'Security Audit Log Explicitly Cleared',
        plainExplanation: `Account '${ev.actor}' cleared the Windows Security log—a frequent post-intrusion step used to erase activity traces.`,
        technicalEvidence: `${ev.eventId} (Event ID 1102) at ${ev.isoUtc}.`,
        involvedIds: [ev.eventId],
      });
    }
  }

  // Rule D: Causal Inversion (Process Executed Before Browser Finished Downloading It)
  const downloads = new Map<string, UnifiedTimelineEvent>();
  events
    .filter((e) => e.category === 'DOWNLOAD')
    .forEach((d) => downloads.set(d.entity.toLowerCase(), d));

  for (const proc of events.filter((e) => e.category === 'PROCESS')) {
    const baseName = proc.entity.split(/[\\/]/).pop()?.toLowerCase() || '';
    const matchedDl = downloads.get(baseName);
    if (matchedDl && proc.timestampNs < matchedDl.timestampNs) {
      const diffSec = Number(matchedDl.timestampNs - proc.timestampNs) / 1_000_000_000;
      flaggedIds.add(proc.eventId);
      flaggedIds.add(matchedDl.eventId);
      anomalies.push({
        severity: 'CRITICAL',
        ruleCode: 'CAUSAL_INVERSION',
        title: `Impossible Event Order: Executed Before Download (${baseName})`,
        plainExplanation: `'${baseName}' appears to have launched ${diffSec.toFixed(1)} seconds before the browser finished downloading it—violating cause-and-effect order.`,
        technicalEvidence: `${proc.eventId} (${proc.isoUtc}) < ${matchedDl.eventId} (${matchedDl.isoUtc}).`,
        involvedIds: [matchedDl.eventId, proc.eventId],
      });
    }
  }

  const sortedTimeline = [...events]
    .map((e) => ({ ...e, isFlagged: flaggedIds.has(e.eventId) }))
    .sort((a, b) => (a.timestampNs < b.timestampNs ? -1 : a.timestampNs > b.timestampNs ? 1 : 0));

  return { timeline: sortedTimeline, anomalies };
}

export const CHRONOS_SCENARIOS: ChronosIncidentBundle[] = [
  {
    name: 'Scenario A: Timestomped Dropper & Clock Rollback (Intrusion)',
    description:
      'Simulates a suspicious executable downloaded via browser, manually backdated by 72 hours on NTFS, executed after rolling back the Windows clock, and followed by clearing the security audit log.',
    evtx: [
      { EventRecordID: 9001, EventID: 4624, TimeCreated: '2026-12-14T13:58:10.114000Z', SubjectUserName: 'B.Mongwe' },
      {
        EventRecordID: 9002,
        EventID: 4688,
        TimeCreated: '2026-12-14T14:01:15.000000Z',
        SubjectUserName: 'B.Mongwe',
        TargetProcess: 'C:\\Users\\Public\\payload_sync.exe',
      },
      { EventRecordID: 9005, EventID: 1102, TimeCreated: '2026-12-14T14:04:30.892000Z', SubjectUserName: 'B.Mongwe' },
    ],
    browser: [
      { url: 'https://portal.university.ac.za/research', visitTimeWebkit: '13410194295000000' },
      {
        url: 'https://cdn-update-mirror.net/payload_sync.exe',
        visitTimeWebkit: '13410194520400000', // 14:02:00.400Z
        downloadedFile: 'payload_sync.exe',
      },
    ],
    ntfs: [
      {
        mftEntry: 48210,
        filename: 'payload_sync.exe',
        siCreatedFiletime: '133842745208000000', // Backdated 72 hours earlier
        fnCreatedFiletime: '134101945208000000', // Real kernel timestamp: 14:02:00.800Z
      },
    ],
  },
  {
    name: 'Scenario B: Normal Verified Research Session (Clean Baseline)',
    description:
      'A standard chronological sequence: user logon, browser download of a dataset archive, consistent NTFS kernel/user timestamps, and normal script execution.',
    evtx: [
      { EventRecordID: 4110, EventID: 4624, TimeCreated: '2026-12-14T09:00:05.210000Z', SubjectUserName: 'B.Mongwe' },
      {
        EventRecordID: 4111,
        EventID: 4688,
        TimeCreated: '2026-12-14T09:03:12.450000Z',
        SubjectUserName: 'B.Mongwe',
        TargetProcess: 'C:\\Tools\\analyse_corpus.exe',
      },
    ],
    browser: [
      {
        url: 'https://archive.research.org/analyse_corpus.exe',
        visitTimeWebkit: '13410176520100000', // 09:02:00.100Z
        downloadedFile: 'analyse_corpus.exe',
      },
    ],
    ntfs: [
      {
        mftEntry: 19204,
        filename: 'analyse_corpus.exe',
        siCreatedFiletime: '134101765205000000', // 09:02:00.500Z
        fnCreatedFiletime: '134101765205000000',
      },
    ],
  },
];