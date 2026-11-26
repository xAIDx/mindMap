export type LinkPreview = {
  url: string;
  site: string;
  title?: string;
  thumb?: string;
  author?: string;
};

// Достаёт первую ссылку из текста (TikTok при «Поделиться» присылает текст + ссылку)
export function extractUrl(text: string) {
  const m = text.match(/https?:\/\/[^\s]+/i);
  return m ? m[0] : null;
}

function hostOf(url: string) {
  const m = url.match(/^https?:\/\/([^/?#]+)/i);
  return (m?.[1] ?? '').replace(/^www\./, '').toLowerCase();
}

// Превью через oEmbed: TikTok и YouTube отдают название, автора и обложку
// Короткие ссылки TikTok (vt./vm.tiktok.com) превью не отдают — сначала узнаём полную ссылку
async function expandShortLink(url: string) {
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 6000);
    const res = await fetch(url, { signal: ctrl.signal });
    clearTimeout(timer);
    return res.url || url;
  } catch {
    return url;
  }
}

export async function fetchLinkPreview(raw: string): Promise<LinkPreview> {
  let url = raw.trim();
  if (/^https?:\/\/(vt|vm)\.tiktok\.com\//i.test(url)) {
    url = (await expandShortLink(url)).split('?')[0];
  }
  const site = hostOf(url);
  const base: LinkPreview = { url, site };

  let endpoint: string | null = null;
  if (site.endsWith('tiktok.com')) {
    endpoint = `https://www.tiktok.com/oembed?url=${encodeURIComponent(url)}`;
  } else if (site.endsWith('youtube.com') || site === 'youtu.be') {
    endpoint = `https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(url)}`;
  }
  if (!endpoint) return base;

  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 6000);
    const res = await fetch(endpoint, { signal: ctrl.signal });
    clearTimeout(timer);
    if (!res.ok) return base;
    const json = await res.json();
    return {
      ...base,
      title: json.title || undefined,
      thumb: json.thumbnail_url || undefined,
      author: json.author_name || undefined,
    };
  } catch {
    return base;
  }
}
