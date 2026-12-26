import type { TrackNode } from './crate-discovery';

export type EnergyCurve = 'WARM_UP' | 'PEAK_TIME' | 'ROLLERCOASTER' | 'COOL_DOWN';

export interface SequenceOptions {
  targetLength?: number;
  curve?: EnergyCurve;
  beamWidth?: number;
  maxBpmJumpPct?: number; // e.g., 0.04 = 4%
}

export interface SequencedStep {
  position: number;
  track: TrackNode;
  targetEnergy: number;
  transitionCost: number;
  transitionNote: string;
}

interface ParsedCamelot {
  num: number; // 1–12
  letter: 'A' | 'B';
}

interface BeamState {
  steps: SequencedStep[];
  usedIds: Set<string>;
  totalCost: number;
}

/**
 * Folds a raw BPM into the target octave range using powers of 2
 * to correct half-time (0.5x) and double-time (2x) detection errors.
 *
 * Example: normalizeBpm(56.5, 80, 160) -> 113
 * Example: normalizeBpm(226, 80, 160)  -> 113
 */
export function normalizeBpm(
  bpm: number | null,
  minBpm = 80,
  maxBpm = 160
): number | null {
  if (bpm === null || !Number.isFinite(bpm) || bpm <= 0) return null;

  let folded = bpm;
  while (folded < minBpm) {
    folded *= 2;
  }
  while (folded > maxBpm) {
    folded /= 2;
  }

  return Math.round(folded * 10) / 10;
}

function parseCamelot(code: string | null): ParsedCamelot | null {
  if (!code) return null;
  const match = code.trim().toUpperCase().match(/^(1[0-2]|[1-9])([AB])$/);
  if (!match) return null;
  return { num: Number(match[1]), letter: match[2] as 'A' | 'B' };
}

/**
 * Computes shortest circular distance on the 12-hour Camelot Wheel (Z₁₂).
 */
function camelotDistance(a: ParsedCamelot, b: ParsedCamelot): number {
  const diff = Math.abs(a.num - b.num);
  return Math.min(diff, 12 - diff);
}

function getTargetEnergy(stepIndex: number, totalSteps: number, curve: EnergyCurve): number {
  const t = totalSteps <= 1 ? 0 : stepIndex / (totalSteps - 1);

  switch (curve) {
    case 'WARM_UP':
      return 0.25 + 0.65 * t;
    case 'PEAK_TIME':
      return 0.75 + 0.2 * Math.sin(t * Math.PI);
    case 'ROLLERCOASTER':
      return 0.5 + 0.35 * Math.sin(t * Math.PI * 2);
    case 'COOL_DOWN':
      return 0.85 - 0.6 * t;
  }
}

function evaluateTransition(
  prev: TrackNode | null,
  next: TrackNode,
  targetEnergy: number,
  maxBpmJumpPct: number
): { cost: number; note: string } {
  const energyDelta = Math.abs(next.energyScore - targetEnergy);
  const energyCost = energyDelta * 1.5;

  if (!prev) {
    return { cost: energyCost, note: 'Opening track' };
  }

  let cost = energyCost;
  const notes: string[] = [];

  // 1. Harmonic Camelot Wheel check
  const a = parseCamelot(prev.camelotCode);
  const b = parseCamelot(next.camelotCode);

  if (!a || !b) {
    cost += 0.5;
    notes.push('Key missing');
  } else {
    const dist = camelotDistance(a, b);
    const sameMode = a.letter === b.letter;

    if (dist === 0 && sameMode) {
      notes.push(`Same key (${b.num}${b.letter})`);
    } else if ((dist === 1 && sameMode) || (dist === 0 && !sameMode)) {
      cost += 0.15;
      notes.push(`Smooth shift (${a.num}${a.letter}→${b.num}${b.letter})`);
    } else if (dist === 2 && sameMode) {
      cost += 0.6;
      notes.push(`Energy boost +2 (${a.num}${a.letter}→${b.num}${b.letter})`);
    } else {
      cost += 1.6;
      notes.push(`Key clash (${a.num}${a.letter}→${b.num}${b.letter})`);
    }
  }

  // 2. Octave-normalized BPM jump check
  const prevBpm = normalizeBpm(prev.bpm);
  const nextBpm = normalizeBpm(next.bpm);

  if (prevBpm !== null && nextBpm !== null) {
    const jumpPct = Math.abs(nextBpm - prevBpm) / prevBpm;
    if (jumpPct <= maxBpmJumpPct) {
      notes.push(`${(jumpPct * 100).toFixed(1)}% BPM`);
    } else {
      cost += (jumpPct - maxBpmJumpPct) * 20;
      notes.push(`BPM jump ${(jumpPct * 100).toFixed(1)}%`);
    }
  }

  return { cost, note: notes.join(' · ') };
}

/**
 * Sequences tracks along a target energy curve using width-k Beam Search.
 */
export function sequenceCrate(
  candidates: TrackNode[],
  options: SequenceOptions = {}
): SequencedStep[] {
  if (candidates.length === 0) return [];

  const targetLength = Math.min(options.targetLength ?? 10, candidates.length);
  const curve = options.curve ?? 'WARM_UP';
  const beamWidth = Math.max(1, options.beamWidth ?? 5);
  const maxBpmJumpPct = options.maxBpmJumpPct ?? 0.04;

  // Initialize beam with each candidate as a possible opening track
  let beams: BeamState[] = candidates.map((track) => {
    const targetEnergy = getTargetEnergy(0, targetLength, curve);
    const { cost, note } = evaluateTransition(null, track, targetEnergy, maxBpmJumpPct);
    return {
      steps: [{ position: 1, track, targetEnergy, transitionCost: cost, transitionNote: note }],
      usedIds: new Set([track.id]),
      totalCost: cost,
    };
  });

  beams.sort((a, b) => a.totalCost - b.totalCost);
  beams = beams.slice(0, beamWidth);

  // Expand the beam step-by-step
  for (let i = 1; i < targetLength; i++) {
    const targetEnergy = getTargetEnergy(i, targetLength, curve);
    const nextBeams: BeamState[] = [];

    for (const beam of beams) {
      const prevTrack = beam.steps[beam.steps.length - 1].track;

      for (const candidate of candidates) {
        if (beam.usedIds.has(candidate.id)) continue;

        const { cost, note } = evaluateTransition(
          prevTrack,
          candidate,
          targetEnergy,
          maxBpmJumpPct
        );

        const nextUsed = new Set(beam.usedIds);
        nextUsed.add(candidate.id);

        nextBeams.push({
          steps: [
            ...beam.steps,
            {
              position: i + 1,
              track: candidate,
              targetEnergy,
              transitionCost: cost,
              transitionNote: note,
            },
          ],
          usedIds: nextUsed,
          totalCost: beam.totalCost + cost,
        });
      }
    }

    if (nextBeams.length === 0) break;
    nextBeams.sort((a, b) => a.totalCost - b.totalCost);
    beams = nextBeams.slice(0, beamWidth);
  }

  return beams[0]?.steps ?? [];
}