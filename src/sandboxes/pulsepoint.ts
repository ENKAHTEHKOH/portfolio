export interface UserPersona {
  userId: number;
  displayName: string;
  profileNote: string;
}

export interface DailyCheckIn {
  checkinId: number;
  userId: number;
  restingHr: number;
  sleepHours: number;
  stepCount: number;
  energyScore: number; // 1 to 5
  recordedAt: string;
}

export interface PulsePointReport {
  status: 'STEADY BASELINE' | 'RECOVERY SHIFT' | 'BUILDING BASELINE';
  summary: string;
  avgHr: number;
  avgSleep: number;
  avgSteps: number;
  reconstructionError: number;
  executedSql: string;
}

export const SAMPLE_PERSONAS: UserPersona[] = [
  {
    userId: 1,
    displayName: 'Postgraduate Researcher',
    profileNote: 'Typical desk-heavy week followed by a late thesis deadline',
  },
  {
    userId: 2,
    displayName: 'Weekend Runner',
    profileNote: 'Consistent aerobic training with steady sleep habits',
  },
];

export const INITIAL_CHECKINS: DailyCheckIn[] = [
  // Persona 1: Researcher
  { checkinId: 101, userId: 1, restingHr: 61, sleepHours: 7.6, stepCount: 8400, energyScore: 4, recordedAt: '2026-12-08' },
  { checkinId: 102, userId: 1, restingHr: 60, sleepHours: 7.8, stepCount: 9100, energyScore: 5, recordedAt: '2026-12-09' },
  { checkinId: 103, userId: 1, restingHr: 63, sleepHours: 7.2, stepCount: 7600, energyScore: 4, recordedAt: '2026-12-10' },
  { checkinId: 104, userId: 1, restingHr: 62, sleepHours: 7.5, stepCount: 8100, energyScore: 4, recordedAt: '2026-12-11' },
  { checkinId: 105, userId: 1, restingHr: 76, sleepHours: 4.8, stepCount: 2900, energyScore: 2, recordedAt: '2026-12-12' },
  // Persona 2: Runner
  { checkinId: 201, userId: 2, restingHr: 52, sleepHours: 8.1, stepCount: 12400, energyScore: 5, recordedAt: '2026-12-09' },
  { checkinId: 202, userId: 2, restingHr: 51, sleepHours: 8.0, stepCount: 11800, energyScore: 5, recordedAt: '2026-12-10' },
  { checkinId: 203, userId: 2, restingHr: 53, sleepHours: 7.9, stepCount: 13200, energyScore: 4, recordedAt: '2026-12-11' },
  { checkinId: 204, userId: 2, restingHr: 52, sleepHours: 8.2, stepCount: 11500, energyScore: 5, recordedAt: '2026-12-12' },
];

// Validates domain rules matching the SQLite CHECK constraints
export function validateCheckInInput(
  restingHr: number,
  sleepHours: number,
  stepCount: number,
  energyScore: number
): string | null {
  if (!Number.isFinite(restingHr) || restingHr < 35 || restingHr > 200) {
    return 'Database CHECK constraint failed: Resting heart rate must be between 35 and 200 bpm.';
  }
  if (!Number.isFinite(sleepHours) || sleepHours < 0 || sleepHours > 24) {
    return 'Database CHECK constraint failed: Sleep hours must be between 0 and 24 hours.';
  }
  if (!Number.isFinite(stepCount) || stepCount < 0) {
    return 'Database CHECK constraint failed: Step count cannot be negative.';
  }
  if (!Number.isInteger(energyScore) || energyScore < 1 || energyScore > 5) {
    return 'Database CHECK constraint failed: Energy level must be between 1 and 5.';
  }
  return null;
}

// Compact 4 -> 2 -> 4 Autoencoder trained on user's prior baseline entries
function computeAutoencoderMse(baseline: DailyCheckIn[], latest: DailyCheckIn): number {
  const norm = (r: DailyCheckIn): number[] => [
    Math.min(1, Math.max(0, (r.restingHr - 40) / 100)),
    Math.min(1, Math.max(0, r.sleepHours / 12)),
    Math.min(1, Math.max(0, r.stepCount / 15000)),
    Math.min(1, Math.max(0, (r.energyScore - 1) / 4)),
  ];
  const sigmoid = (x: number): number => 1 / (1 + Math.exp(-Math.max(-20, Math.min(20, x))));

  const w1 = [
    [0.25, -0.3, -0.2, -0.25],
    [-0.2, 0.35, 0.25, 0.3],
  ];
  const b1 = [0, 0];
  const w2 = [
    [0.3, -0.25],
    [-0.25, 0.35],
    [-0.2, 0.3],
    [-0.3, 0.35],
  ];
  const b2 = [0, 0, 0, 0];

  const forward = (x: number[]) => {
    const h = [0, 1].map((j) => sigmoid(w1[j].reduce((acc, w, i) => acc + w * x[i], b1[j])));
    const out = [0, 1, 2, 3].map((o) => sigmoid(w2[o].reduce((acc, w, j) => acc + w * h[j], b2[o])));
    return { h, out };
  };

  const dataset = baseline.map(norm);
  const lr = 0.25;
  for (let epoch = 0; epoch < 200; epoch++) {
    for (const x of dataset) {
      const { h, out } = forward(x);
      const dOut = out.map((oVal, o) => (oVal - x[o]) * oVal * (1 - oVal));
      const dHid = [0, 1].map((j) => dOut.reduce((acc, d, o) => acc + d * w2[o][j], 0) * h[j] * (1 - h[j]));
      for (let o = 0; o < 4; o++) {
        for (let j = 0; j < 2; j++) w2[o][j] -= lr * dOut[o] * h[j];
        b2[o] -= lr * dOut[o];
      }
      for (let j = 0; j < 2; j++) {
        for (let i = 0; i < 4; i++) w1[j][i] -= lr * dHid[j] * x[i];
        b1[j] -= lr * dHid[j];
      }
    }
  }

  const target = norm(latest);
  const { out } = forward(target);
  const mse = target.reduce((sum, val, i) => sum + (val - out[i]) ** 2, 0) / 4;
  return Number(mse.toFixed(5));
}

export function evaluateUserCheckIns(records: DailyCheckIn[], userId: number): PulsePointReport {
  const userRows = [...records]
    .filter((r) => r.userId === userId)
    .sort((a, b) => b.recordedAt.localeCompare(a.recordedAt) || b.checkinId - a.checkinId);

  const executedSql = `SELECT resting_hr, sleep_hours, step_count, energy_score, recorded_at\nFROM daily_checkins\nWHERE user_id = ${userId}\nORDER BY recorded_at DESC LIMIT 30;`;

  if (userRows.length < 2) {
    const only = userRows[0];
    return {
      status: 'BUILDING BASELINE',
      summary: 'Log at least two daily check-ins so PulsePoint can learn your personal resting baseline.',
      avgHr: only ? only.restingHr : 0,
      avgSleep: only ? only.sleepHours : 0,
      avgSteps: only ? only.stepCount : 0,
      reconstructionError: 0,
      executedSql,
    };
  }

  const latest = userRows[0];
  const prior = userRows.slice(1);

  const meanStd = (vals: number[]): [number, number] => {
    const mu = vals.reduce((a, b) => a + b, 0) / vals.length;
    const variance = vals.reduce((a, b) => a + (b - mu) ** 2, 0) / vals.length;
    return [mu, Math.max(0.5, Math.sqrt(variance))];
  };

  const [hrMu, hrSd] = meanStd(prior.map((r) => r.restingHr));
  const [slMu, slSd] = meanStd(prior.map((r) => r.sleepHours));
  const avgSteps = Math.round(prior.reduce((a, r) => a + r.stepCount, 0) / prior.length);

  const hrZ = (latest.restingHr - hrMu) / hrSd;
  const slZ = (latest.sleepHours - slMu) / slSd;
  const mse = computeAutoencoderMse(prior, latest);

  const observations: string[] = [];
  if (hrZ >= 1.8) {
    observations.push(
      `Your latest resting pulse (${latest.restingHr} bpm) is noticeably higher than your usual ${Math.round(hrMu)} bpm baseline.`
    );
  }
  if (slZ <= -1.5) {
    observations.push(
      `Sleep (${latest.sleepHours.toFixed(1)} hrs) dropped well below your ${slMu.toFixed(1)}-hour average.`
    );
  }
  if (latest.energyScore <= 2 && observations.length > 0) {
    observations.push('Combined with low reported energy, this pattern suggests prioritising rest today.');
  }

  if (observations.length === 0) {
    return {
      status: 'STEADY BASELINE',
      summary: `Your latest check-in sits comfortably within your personal baseline (around ${Math.round(hrMu)} bpm resting pulse and ${slMu.toFixed(1)} hours of sleep).`,
      avgHr: Math.round(hrMu),
      avgSleep: Number(slMu.toFixed(1)),
      avgSteps,
      reconstructionError: mse,
      executedSql,
    };
  }

  return {
    status: 'RECOVERY SHIFT',
    summary: observations.join(' '),
    avgHr: Math.round(hrMu),
    avgSleep: Number(slMu.toFixed(1)),
    avgSteps,
    reconstructionError: mse,
    executedSql,
  };
}