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

function normalizeKey(artist: string, title: string): string {
  const cleanTitle = title.toLowerCase().replace(/\(.*?\)|\[.*?\]/g, '').trim();
  return `${artist.toLowerCase().trim()}::${cleanTitle}`;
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
        const deezerUrl = `https://api.deezer.com/search?q=${encodeURIComponent(q)}&limit=${limit}`;
        const upstream = await fetch(deezerUrl);
        if (!upstream.ok) {
          return new Response(
            JSON.stringify({ error: `Upstream Deezer error: HTTP ${upstream.status}` }),
            { status: 502, headers: { 'Content-Type': 'application/json' } }
          );
        }

        const data: any = await upstream.json();
        const seen = new Set<string>();
        const nodes: TrackNode[] = [];

        for (const item of data.data || []) {
          const artist = item.artist?.name || 'Unknown Artist';
          const title = item.title || 'Untitled Track';
          const dedupeKey = normalizeKey(artist, title);
          if (seen.has(dedupeKey)) continue;
          seen.add(dedupeKey);

          nodes.push({
            id: String(item.id ?? dedupeKey),
            title,
            artist,
            album: item.album?.title || 'Single',
            genre: q,
            releaseYear: null,
            durationSec: Number(item.duration || 0),
            previewUrl: item.preview || null,
            artworkUrl: item.album?.cover_medium || null,
            bpm: item.bpm ? Number(item.bpm) : null,
            camelotCode: null,
            energyScore: 0.5,
          });
        }

        return new Response(JSON.stringify(nodes), {
          headers: {
            'Content-Type': 'application/json',
            'Cache-Control': 'public, max-age=300', // Edge-cache for 5 minutes
          },
        });
      } catch (err) {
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