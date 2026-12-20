/**
 * Melolo Drama Scraper adapter (based on Melolo RSC scraper by IzzXd).
 * Base: https://melolo.com
 */
import { cached } from "./shared-cache.server";

const BASE_URL = "https://melolo.com";
const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

export type DramaEpisode = {
  episode: number;
  url: string;
};

export type DramaItem = {
  slug: string;
  name: string;
  cover: string;
  rating: string | number | null;
  total_episodes: number | null;
  genres: string[];
  short_desc: string;
  episodes?: DramaEpisode[];
};

export function extractBalancedJson(str: string, startIdx: number): unknown {
  const open = str[startIdx];
  if (open !== "{" && open !== "[") return null;
  const close = open === "{" ? "}" : "]";
  let depth = 0;
  let inString = false;
  let escape = false;
  for (let i = startIdx; i < str.length; i++) {
    const ch = str[i];
    if (escape) {
      escape = false;
      continue;
    }
    if (ch === "\\") {
      escape = true;
      continue;
    }
    if (ch === '"') {
      inString = !inString;
      continue;
    }
    if (inString) continue;
    if (ch === open) depth++;
    else if (ch === close) {
      depth--;
      if (depth === 0) {
        try {
          return JSON.parse(str.slice(startIdx, i + 1));
        } catch {
          return null;
        }
      }
    }
  }
  return null;
}

function mapDrama(raw: unknown): DramaItem | null {
  if (!raw || typeof raw !== "object") return null;
  const item = raw as Record<string, unknown>;
  const isDrama = Boolean(item["series_slug"] || item["type"] === "series" || item["episode_list"]);
  if (!isDrama) return null;
  const slug = typeof item["series_slug"] === "string" ? item["series_slug"].trim() : "";
  const name = typeof item["name"] === "string" ? item["name"].trim() : "";
  if (!slug || !name) return null;

  const epListRaw = Array.isArray(item["episode_list"]) ? item["episode_list"] : [];
  const episodes: DramaEpisode[] = [];
  for (const ep of epListRaw) {
    if (!ep || typeof ep !== "object") continue;
    const e = ep as Record<string, unknown>;
    const num = Number(e["episode_id"]);
    const url = typeof e["url"] === "string" ? e["url"].trim() : "";
    if (Number.isFinite(num) && num > 0 && /^https?:\/\//i.test(url)) {
      episodes.push({ episode: num, url });
    }
  }

  const genres = Array.isArray(item["genre_list"])
    ? item["genre_list"]
        .map((g) => (g && typeof g === "object" && typeof (g as Record<string, unknown>)["name"] === "string" ? String((g as Record<string, unknown>)["name"]).trim() : ""))
        .filter(Boolean)
    : [];

  return {
    slug,
    name,
    cover: typeof item["cover_url"] === "string" ? item["cover_url"] : "",
    rating: typeof item["rating"] === "string" || typeof item["rating"] === "number" ? item["rating"] : null,
    total_episodes:
      typeof item["episode_num"] === "number"
        ? item["episode_num"]
        : episodes.length > 0
          ? episodes.length
          : null,
    genres,
    short_desc:
      typeof item["short_desc"] === "string"
        ? item["short_desc"]
        : typeof item["desc"] === "string"
          ? item["desc"]
          : "",
    ...(episodes.length > 0 ? { episodes } : {}),
  };
}

export function extractEpisodeListFromRsc(rsc: string): DramaEpisode[] {
  const marker = '"episode_list":[';
  const allLists: DramaEpisode[][] = [];
  let pos = 0;
  while (true) {
    const idx = rsc.indexOf(marker, pos);
    if (idx === -1) break;
    const arr = extractBalancedJson(rsc, idx + '"episode_list":'.length);
    if (Array.isArray(arr) && arr.length > 0) {
      const eps: DramaEpisode[] = [];
      for (const ep of arr) {
        if (!ep || typeof ep !== "object") continue;
        const e = ep as Record<string, unknown>;
        const num = Number(e["episode_id"]);
        const url = typeof e["url"] === "string" ? e["url"].trim() : "";
        if (Number.isFinite(num) && num > 0 && /^https?:\/\//i.test(url)) {
          eps.push({ episode: num, url });
        }
      }
      if (eps.length > 0) allLists.push(eps);
    }
    pos = idx + marker.length;
  }
  if (!allLists.length) return [];
  allLists.sort((a, b) => b.length - a.length);
  return allLists[0]!;
}

export function collectDramasFromRsc(rsc: string): DramaItem[] {
  const map = new Map<string, DramaItem>();
  const re = /"cover_url":"https?:\/\/[^"]+"/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(rsc)) !== null) {
    const braceIdx = rsc.lastIndexOf("{", m.index);
    if (braceIdx === -1 || m.index - braceIdx > 250) continue;
    const obj = extractBalancedJson(rsc, braceIdx);
    const mapped = mapDrama(obj);
    if (mapped) {
      const prev = map.get(mapped.slug);
      if (!prev || (mapped.episodes?.length ?? 0) > (prev.episodes?.length ?? 0)) {
        map.set(mapped.slug, mapped);
      }
    }
  }
  return [...map.values()];
}

async function fetchRsc(pathWithQuery: string, lang: "id" | "en"): Promise<string> {
  const prefix = lang === "id" ? "/id" : "";
  const sep = pathWithQuery.includes("?") ? "&" : "?";
  const cleanPath = pathWithQuery.startsWith("/") ? pathWithQuery : `/${pathWithQuery}`;
  const url = `${BASE_URL}${prefix}${cleanPath}${sep}_rsc`;
  const res = await fetch(url, {
    headers: {
      "User-Agent": UA,
      RSC: "1",
      Accept: "text/x-component, */*",
      Referer: `${BASE_URL}/`,
    },
    signal: AbortSignal.timeout(20_000),
  });
  if (!res.ok) throw new Error(`Melolo upstream HTTP ${res.status}`);
  return await res.text();
}

function slugToTitle(slug: string): string {
  return slug
    .replace(/[-_]+/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase())
    .trim();
}

export function extractDramaSlugsFromSitemap(xml: string, lang: "id" | "en"): string[] {
  const re =
    lang === "id"
      ? /<loc>https:\/\/melolo\.com\/id\/dramas\/([a-zA-Z0-9_-]+)<\/loc>/g
      : /<loc>https:\/\/melolo\.com\/dramas\/([a-zA-Z0-9_-]+)<\/loc>/g;
  const seen = new Set<string>();
  const out: string[] = [];
  let m: RegExpExecArray | null;
  while ((m = re.exec(xml)) !== null) {
    const slug = m[1]!;
    if (!seen.has(slug)) {
      seen.add(slug);
      out.push(slug);
    }
  }
  return out;
}

async function meloloSitemapSlugs(lang: "id" | "en"): Promise<string[]> {
  return cached(`drama:melolo:sitemap:${lang}`, 30 * 60_000, async () => {
    const res = await fetch(`${BASE_URL}/sitemap/movie.xml`, {
      headers: { "User-Agent": UA },
      signal: AbortSignal.timeout(20_000),
    });
    if (!res.ok) return [];
    return extractDramaSlugsFromSitemap(await res.text(), lang);
  });
}

export async function meloloHome(lang: "id" | "en" = "id"): Promise<DramaItem[]> {
  return cached(`drama:melolo:home:${lang}`, 10 * 60_000, async () => {
    const [rsc, sitemapSlugs] = await Promise.all([
      fetchRsc("/", lang).catch(() => ""),
      meloloSitemapSlugs(lang).catch(() => []),
    ]);
    const featured = rsc ? collectDramasFromRsc(rsc) : [];
    const seen = new Set(featured.map((d) => d.slug));

    // Hydrate 12 additional dramas from sitemap in parallel so Home has rich covers + 50+ browseable titles
    const extraSlugs = sitemapSlugs.filter((s) => !seen.has(s)).slice(0, 53);
    const toHydrate = extraSlugs.slice(0, 12);
    const hydrated = await Promise.all(
      toHydrate.map((slug) => meloloDetail(slug, lang).catch(() => null)),
    );
    const out: DramaItem[] = [...featured];
    for (let i = 0; i < extraSlugs.length; i++) {
      const slug = extraSlugs[i]!;
      const detail = i < hydrated.length ? hydrated[i] : null;
      if (detail) {
        // Strip episode list from home payload to keep response lightweight
        const { episodes: _eps, ...summary } = detail;
        out.push(summary);
      } else {
        out.push({
          slug,
          name: slugToTitle(slug),
          cover: "",
          rating: null,
          total_episodes: null,
          genres: [],
          short_desc: "",
        });
      }
    }
    return out;
  });
}

export async function meloloSearch(query: string, lang: "id" | "en" = "id"): Promise<DramaItem[]> {
  const q = query.trim();
  if (!q) return [];
  return cached(`drama:melolo:search:${lang}:${q.toLowerCase()}`, 120_000, async () => {
    const [rsc, sitemapSlugs] = await Promise.all([
      fetchRsc(`/search?q=${encodeURIComponent(q)}`, lang).catch(() => ""),
      meloloSitemapSlugs(lang).catch(() => []),
    ]);
    let fromRsc: DramaItem[] = [];
    if (rsc) {
      const pdIdx = rsc.indexOf('"page_data":[');
      if (pdIdx !== -1) {
        const arr = extractBalancedJson(rsc, pdIdx + '"page_data":'.length);
        if (Array.isArray(arr)) {
          fromRsc = arr.map((x) => mapDrama(x)).filter((x): x is DramaItem => Boolean(x));
        }
      }
      if (!fromRsc.length) fromRsc = collectDramasFromRsc(rsc);
    }

    const qLower = q.toLowerCase();
    const tokens = qLower.split(/\s+/).filter(Boolean);
    const map = new Map<string, DramaItem>();
    for (const d of fromRsc) {
      const hay = `${d.name} ${d.slug}`.toLowerCase();
      if (tokens.every((t) => hay.includes(t))) map.set(d.slug, d);
    }
    const matchedSlugs = sitemapSlugs
      .filter((s) => !map.has(s) && tokens.every((t) => s.toLowerCase().includes(t)))
      .slice(0, 40);
    // Hydrate top 8 search matches with covers
    const hydrated = await Promise.all(
      matchedSlugs.slice(0, 8).map((slug) => meloloDetail(slug, lang).catch(() => null)),
    );
    for (let i = 0; i < matchedSlugs.length; i++) {
      const slug = matchedSlugs[i]!;
      const detail = i < hydrated.length ? hydrated[i] : null;
      if (detail) {
        const { episodes: _eps, ...summary } = detail;
        map.set(slug, summary);
      } else {
        map.set(slug, {
          slug,
          name: slugToTitle(slug),
          cover: "",
          rating: null,
          total_episodes: null,
          genres: [],
          short_desc: "",
        });
      }
    }
    return [...map.values()].slice(0, 50);
  });
}

export async function meloloDetail(slug: string, lang: "id" | "en" = "id"): Promise<DramaItem | null> {
  const clean = slug.trim().replace(/[^a-zA-Z0-9_-]/g, "");
  if (!clean) return null;
  return cached(`drama:melolo:detail:${lang}:${clean}`, 120_000, async () => {
    const rsc = await fetchRsc(`/dramas/${clean}`, lang);
    const items = collectDramasFromRsc(rsc);
    const target = items.find((x) => x.slug === clean) ?? items[0] ?? null;
    const episodes = target?.episodes?.length ? target.episodes : extractEpisodeListFromRsc(rsc);
    if (!target && !episodes.length) return null;
    return {
      slug: target?.slug || clean,
      name: target?.name || clean,
      cover: target?.cover || "",
      rating: target?.rating ?? null,
      total_episodes: target?.total_episodes ?? (episodes.length || null),
      genres: target?.genres ?? [],
      short_desc: target?.short_desc ?? "",
      episodes,
    };
  });
}
