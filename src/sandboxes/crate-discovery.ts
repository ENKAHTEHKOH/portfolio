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

const ITUNES_SEARCH_URL = 'https://itunes.apple.com/search';

function normalizeKey(artist: string, title: string): string {
  return `${artist.toLowerCase().trim()}::${title
    .toLowerCase()
    .replace(/\(.*?\)|\[.*?\]/g, '') // Strip "(Radio Edit)", "[Extended Mix]", etc.
    .trim()}`;
}

export async function searchCandidateTracks(
  query: string,
  limit = 40
): Promise<TrackNode[]> {
  const trimmed = query.trim();
  if (!trimmed) return [];

  const url = `${ITUNES_SEARCH_URL}?term=${encodeURIComponent(
    trimmed
  )}&media=music&entity=song&limit=${Math.min(limit, 100)}`;

  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Discovery API returned HTTP ${response.status}`);
  }

  const data = await response.json();
  const rawResults: any[] = data.results || [];

  const seen = new Set<string>();
  const nodes: TrackNode[] = [];

  for (const item of rawResults) {
    const artist = item.artistName || 'Unknown Artist';
    const title = item.trackName || 'Untitled Track';
    const dedupeKey = normalizeKey(artist, title);

    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);

    const releaseYear = item.releaseDate
      ? new Date(item.releaseDate).getFullYear()
      : null;

    nodes.push({
      id: String(item.trackId || dedupeKey),
      title,
      artist,
      album: item.collectionName || 'Single',
      genre: item.primaryGenreName || 'Unknown',
      releaseYear: Number.isFinite(releaseYear) ? releaseYear : null,
      durationSec: item.trackTimeMillis
        ? Math.round(item.trackTimeMillis / 1000)
        : 0,
      previewUrl: item.previewUrl || null,
      artworkUrl: item.artworkUrl100 || null,
      bpm: null,
      camelotCode: null,
      // Simple proxy energy (0.5 default) — will be driven by curve/metadata in Milestone 2
      energyScore: 0.5,
    });
  }

  return nodes;
}

export const SAMPLE_QUERIES = [
  'Kabza De Small Amapiano',
  'Black Coffee Afro House',
  'Kaytranada Electronic',
  'Kendrick Lamar Hip Hop',
];