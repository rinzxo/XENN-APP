import { describe, expect, it } from "vitest";
import {
  collectDramasFromRsc,
  extractBalancedJson,
  extractDramaSlugsFromSitemap,
  extractEpisodeListFromRsc,
} from "./drama.server";

describe("Melolo drama RSC parser", () => {
  it("extracts balanced JSON objects with escaped quotes", () => {
    const raw = 'prefix {"a":"hello \\"world\\"","b":[1,2]} suffix';
    expect(extractBalancedJson(raw, 7)).toEqual({ a: 'hello "world"', b: [1, 2] });
  });

  it("collects dramas and filters out novels", () => {
    const rsc = [
      '1:{"series_slug":"ceo-muda","name":"CEO Muda","cover_url":"https://cdn.example/c1.jpg","episode_num":60,"genre_list":[{"name":"Romance"}],"episode_list":[{"episode_id":1,"url":"https://vid.example/1.mp4"}]}',
      '2:{"novels_slug":"novel-1","name":"Novel Saja","cover_url":"https://cdn.example/n1.jpg"}',
    ].join("\n");
    const list = collectDramasFromRsc(rsc);
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({
      slug: "ceo-muda",
      name: "CEO Muda",
      total_episodes: 60,
      genres: ["Romance"],
    });
    expect(list[0]?.episodes).toEqual([{ episode: 1, url: "https://vid.example/1.mp4" }]);
  });

  it("extracts the longest valid episode list from RSC", () => {
    const rsc =
      '"episode_list":[{"episode_id":1,"url":"https://vid.example/1.mp4"}] ' +
      '"episode_list":[{"episode_id":1,"url":"https://vid.example/1.mp4"},{"episode_id":2,"url":"https://vid.example/2.mp4"}]';
    expect(extractEpisodeListFromRsc(rsc)).toEqual([
      { episode: 1, url: "https://vid.example/1.mp4" },
      { episode: 2, url: "https://vid.example/2.mp4" },
    ]);
  });

  it("extracts language-scoped drama slugs from Melolo movie.xml sitemap", () => {
    const xml = `
      <loc>https://melolo.com/id/dramas/bos-dingin</loc>
      <loc>https://melolo.com/id/dramas/cinta-ceo</loc>
      <loc>https://melolo.com/dramas/english-only</loc>
    `;
    expect(extractDramaSlugsFromSitemap(xml, "id")).toEqual(["bos-dingin", "cinta-ceo"]);
    expect(extractDramaSlugsFromSitemap(xml, "en")).toEqual(["english-only"]);
  });
});
