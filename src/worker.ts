export interface Env {
  ASSETS: { fetch: (request: Request) => Promise<Response> };
}

interface TrackNode {
  id: string;
  title: string;
  artist: string;
  album: string;
  genre: string;
  releaseYear: number | null;
  durationSec: number;
  previewUrl: string | null;
  artworkUrl: string | null;
  bpm: number | null;
  camelotCode: string | null;
  energyScore: number;
}

interface DeezerTrack {
  id?: number | string;
  title?: string;
  duration?: number;
  preview?: string;
  bpm?: number;
  artist?: { name?: string };
  album?: { title?: string; cover_medium?: string };
}

function normalizeKey(artist: string, title: string): string {
  const cleanTitle = title.toLowerCase().replace(/\(.*?\)|\[.*?\]/g, '').trim();
  return `${artist.toLowerCase().trim()}::${cleanTitle}`;
}

function toTrackNode(item: DeezerTrack, genreLabel: string): { key: string; node: TrackNode } {
  const artist = item.artist?.name || 'Unknown Artist';
  const title = item.title || 'Untitled Track';
  const key = normalizeKey(artist, title);

  return {
    key,
    node: {
      id: String(item.id ?? key),
      title,
      artist,
      album: item.album?.title || 'Single',
      genre: genreLabel,
      releaseYear: null,
      durationSec: Number(item.duration || 0),
      previewUrl: item.preview || null,
      artworkUrl: item.album?.cover_medium || null,
      bpm: item.bpm ? Number(item.bpm) : null,
      camelotCode: null,
      energyScore: 0.5,
    },
  };
}

async function fetchRelatedArtistCrate(q: string, limit: number): Promise<DeezerTrack[]> {
  // 1. Find the seed artist node
  const artistRes = await fetch(
    `https://api.deezer.com/search/artist?q=${encodeURIComponent(q)}&limit=1`
  );
  if (!artistRes.ok) return [];
  const artistData: any = await artistRes.json();
  const seed = artistData.data?.[0];
  if (!seed?.id) return [];

  // 2. Fetch adjacent artists in Deezer's similarity graph
  const relatedRes = await fetch(`https://api.deezer.com/artist/${seed.id}/related?limit=6`);
  const relatedData: any = relatedRes.ok ? await relatedRes.json() : { data: [] };
  const artistIds: number[] = [
    seed.id,
    ...(relatedData.data || []).map((a: any) => a.id).filter(Boolean),
  ];

  // 3. Fan out concurrently to pull top tracks from each artist node
  const settled = await Promise.allSettled(
    artistIds.map((id) =>
      fetch(`https://api.deezer.com/artist/${id}/top?limit=5`).then((r) =>
        r.ok ? r.json() : { data: [] }
      )
    )
  );

  const tracks: DeezerTrack[] = [];
  for (const res of settled) {
    if (res.status === 'fulfilled') {
      tracks.push(...((res.value as any).data || []));
    }
  }
  return tracks.slice(0, limit);
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    // Intercept API route for DJ Crate Discovery
    if (url.pathname === '/api/crate/discover') {
      const q = (url.searchParams.get('q') || '').trim();
      const limit = Math.min(Number(url.searchParams.get('limit') || 30), 50);

      if (!q) {
        return new Response(JSON.stringify({ error: 'Missing query parameter q' }), {
          status: 400,
          headers: { 'Content-Type': 'application/json' },
        });
      }

      try {
        // Try related-artist graph first; fall back to keyword search
        let rawTracks = await fetchRelatedArtistCrate(q, limit);
        if (rawTracks.length === 0) {
          const fallback = await fetch(
            `https://api.deezer.com/search?q=${encodeURIComponent(q)}&limit=${limit}`
          );
          if (!fallback.ok) {
            return new Response(
              JSON.stringify({ error: `Upstream Deezer error: HTTP ${fallback.status}` }),
              { status: 502, headers: { 'Content-Type': 'application/json' } }
            );
          }
          const data: any = await fallback.json();
          rawTracks = data.data || [];
        }

        const seen = new Set<string>();
        const nodes: TrackNode[] = [];
        for (const item of rawTracks) {
          const { key, node } = toTrackNode(item, q);
          if (seen.has(key)) continue;
          seen.add(key);
          nodes.push(node);
        }

        return new Response(JSON.stringify(nodes), {
          headers: {
            'Content-Type': 'application/json',
            'Cache-Control': 'public, max-age=300', // Edge-cache for 5 minutes
          },
        });
      } catch {
        return new Response(JSON.stringify({ error: 'Failed to reach Deezer API' }), {
          status: 502,
          headers: { 'Content-Type': 'application/json' },
        });
      }
    }

    // All other routes serve your static Vite portfolio assets
    return env.ASSETS.fetch(request);
  },
};