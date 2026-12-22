import type { TrackNode } from './crate-discovery';

export type EnergyCurve = 'WARM_UP' | 'PEAK_TIME' | 'ROLLERCOASTER' | 'COOL_DOWN';

export interface SequencedStep {
  track: TrackNode;
  position: number;
  targetEnergy: number;
  transitionCost: number;
  transitionNote: string;
}

export interface SequencerOptions {
  targetLength: number;
  curve: EnergyCurve;
  beamWidth?: number;
  maxBpmJumpPct?: number; // e.g., 0.04 for ±4%
}

// Parse a Camelot code like "11A" or "8B" into { num: 1..12, letter: 'A' | 'B' }
export function parseCamelot(code: string | null): { num: number; letter: 'A' | 'B' } | null {
  if (!code) return null;
  const match = code.trim().toUpperCase().match(/^(1[0-2]|[1-9])([AB])$/);
  if (!match) return null;
  return { num: Number(match[1]), letter: match[2] as 'A' | 'B' };
}

// Modular distance on the 12-hour Camelot Wheel
export function camelotTransition(
  fromCode: string | null,
  toCode: string | null
): { cost: number; note: string } {
  const a = parseCamelot(fromCode);
  const b = parseCamelot(toCode);

  if (!a || !b) {
    return { cost: 0.5, note: 'Key missing (unverified harmonic match)' };
  }

  const diff = Math.abs(a.num - b.num);
  const wheelDist = Math.min(diff, 12 - diff);
  const sameMode = a.letter === b.letter;

  if (wheelDist === 0 && sameMode) return { cost: 0.0, note: 'Same key (perfect blend)' };
  if (wheelDist === 0 && !sameMode) return { cost: 0.05, note: 'Relative major/minor switch' };
  if (wheelDist === 1 && sameMode) return { cost: 0.2, note: `Adjacent step (${fromCode} → ${toCode})` };
  if (wheelDist === 2 && sameMode) return { cost: 0.6, note: `Energy boost (+2 steps: ${fromCode} → ${toCode})` };
  return { cost: 2.5, note: `Key clash risk (${fromCode} → ${toCode})` };
}

// Target energy curve E(t) where t in [0, 1]
export function getTargetEnergy(curve: EnergyCurve, t: number): number {
  switch (curve) {
    case 'WARM_UP':
      return 0.3 + 0.5 * t;
    case 'PEAK_TIME':
      return 0.75 + 0.2 * Math.sin(Math.PI * t);
    case 'ROLLERCOASTER':
      return 0.55 + 0.3 * Math.sin(2 * Math.PI * t);
    case 'COOL_DOWN':
      return 0.8 - 0.55 * t;
  }
}

// Weighted edge cost between track u and track v at normalized set position t
function edgeCost(
  prev: TrackNode,
  next: TrackNode,
  targetEnergy: number,
  maxBpmJumpPct: number
): { total: number; note: string } {
  const harmonic = camelotTransition(prev.camelotCode, next.camelotCode);
  const energyDelta = Math.abs(next.energyScore - targetEnergy);

  let bpmPenalty = 0.2;
  let bpmNote = 'BPM missing';

  if (prev.bpm && next.bpm && prev.bpm > 0) {
    const pctDiff = Math.abs(next.bpm - prev.bpm) / prev.bpm;
    bpmNote = `${prev.bpm} → ${next.bpm} BPM (${pctDiff >= 0.01 ? `${(pctDiff * 100).toFixed(1)}%` : '<1%'})`;
    bpmPenalty = pctDiff <= maxBpmJumpPct ? pctDiff * 5 : 2.0 + pctDiff * 10;
  }

  const total = Math.round((harmonic.cost * 1.2 + bpmPenalty * 1.0 + energyDelta * 1.5) * 100) / 100;
  return { total, note: `${harmonic.note} | ${bpmNote}` };
}

// Beam Search Setlist Sequencer
export function sequenceCrate(
  candidates: TrackNode[],
  options: SequencerOptions
): SequencedStep[] {
  if (candidates.length === 0) return [];
  const k = Math.min(options.targetLength, candidates.length);
  const beamWidth = options.beamWidth ?? 5;
  const maxBpmJumpPct = options.maxBpmJumpPct ?? 0.04;

  type BeamPath = {
    steps: SequencedStep[];
    usedIds: Set<string>;
    cumulativeCost: number;
  };

  // Seed initial beam with tracks closest to the opening target energy
  const startEnergy = getTargetEnergy(options.curve, 0);
  let beam: BeamPath[] = candidates
    .map((track) => {
      const cost = Math.abs(track.energyScore - startEnergy);
      return {
        steps: [
          {
            track,
            position: 1,
            targetEnergy: Math.round(startEnergy * 100) / 100,
            transitionCost: Math.round(cost * 100) / 100,
            transitionNote: 'Opening track',
          },
        ],
        usedIds: new Set([track.id]),
        cumulativeCost: cost,
      };
    })
    .sort((a, b) => a.cumulativeCost - b.cumulativeCost)
    .slice(0, beamWidth);

  for (let stepIdx = 1; stepIdx < k; stepIdx++) {
    const t = k > 1 ? stepIdx / (k - 1) : 1;
    const targetEnergy = getTargetEnergy(options.curve, t);
    const nextBeam: BeamPath[] = [];

    for (const path of beam) {
      const prevTrack = path.steps[path.steps.length - 1].track;
      for (const candidate of candidates) {
        if (path.usedIds.has(candidate.id)) continue;

        const { total, note } = edgeCost(prevTrack, candidate, targetEnergy, maxBpmJumpPct);
        const usedIds = new Set(path.usedIds);
        usedIds.add(candidate.id);

        nextBeam.push({
          steps: [
            ...path.steps,
            {
              track: candidate,
              position: stepIdx + 1,
              targetEnergy: Math.round(targetEnergy * 100) / 100,
              transitionCost: total,
              transitionNote: note,
            },
          ],
          usedIds,
          cumulativeCost: path.cumulativeCost + total,
        });
      }
    }

    nextBeam.sort((a, b) => a.cumulativeCost - b.cumulativeCost);
    beam = nextBeam.slice(0, beamWidth);
  }

  return beam[0]?.steps || [];
}