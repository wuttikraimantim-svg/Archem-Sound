/**
 * Lightweight YouTube metadata resolver via public oEmbed endpoints.
 * Automatically fills the real song title & channel name when users paste a YouTube link
 * without manually typing the title. Fails gracefully within 3 seconds.
 */
export async function fetchYouTubeMetadata(
  videoId: string
): Promise<{ title: string; author: string } | null> {
  if (!videoId || !/^[a-zA-Z0-9_-]{11}$/.test(videoId)) return null;

  const watchUrl = `https://www.youtube.com/watch?v=${videoId}`;
  const endpoints = [
    `https://noembed.com/embed?url=${encodeURIComponent(watchUrl)}`,
    `https://www.youtube.com/oembed?url=${encodeURIComponent(watchUrl)}&format=json`,
  ];

  for (const endpoint of endpoints) {
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 2800);
    try {
      const res = await fetch(endpoint, { signal: controller.signal });
      if (!res.ok) continue;
      const data = (await res.json()) as { title?: unknown; author_name?: unknown };
      const title = typeof data.title === 'string' ? data.title.trim() : '';
      const author = typeof data.author_name === 'string' ? data.author_name.trim() : '';
      if (title) {
        return { title, author };
      }
    } catch {
      // Try next endpoint or fail silently
    } finally {
      window.clearTimeout(timeoutId);
    }
  }

  return null;
}
