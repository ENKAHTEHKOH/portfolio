export interface TrackNode {
  id: string;
  title: string;
  artist: string;
  album: string;
  genre: string;
  releaseYear: number | null;
  durationSec: number;
  previewUrl: string | null;
  artworkUrl: string | null;
  // Optional metadata (editable inline by the DJ in v1, or filled by DSP in v2)
  bpm: number | null;
  camelotCode: string | null;
  energyScore: number; // 0.0–1.0 proxy until DSP is added
}

export async function searchCandidateTracks(
  query: string,
  limit = 35
): Promise<TrackNode[]> {
  const trimmed = query.trim();
  if (!trimmed) return [];

  const response = await fetch(
    `/api/crate/discover?q=${encodeURIComponent(trimmed)}&limit=${limit}`
  );
  if (!response.ok) {
    throw new Error(`Discovery API returned HTTP ${response.status}`);
  }
  return response.json();
}

export const SAMPLE_QUERIES = [
  'Kabza De Small Amapiano',
  'Black Coffee Afro House',
  'Kaytranada Electronic',
  'Kendrick Lamar Hip Hop',
];