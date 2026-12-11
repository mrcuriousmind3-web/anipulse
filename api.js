(function () {
  const ANILIST_URL = "https://graphql.anilist.co";
  const REANIME_BASE = "https://reanime.to";

  // Fetch JSON from ReAnime.to with automatic CORS proxy fallback for browser static hosting
  async function fetchReAnimeJson(path) {
    const targetUrl = `${REANIME_BASE}${path}`;
    const attempts = [
      targetUrl,
      `https://corsproxy.io/?url=${encodeURIComponent(targetUrl)}`,
      `https://api.allorigins.win/raw?url=${encodeURIComponent(targetUrl)}`
    ];
    let lastErr;
    for (const url of attempts) {
      try {
        const res = await fetch(url, { headers: { Accept: "application/json" } });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return await res.json();
      } catch (err) {
        lastErr = err;
      }
    }
    throw lastErr || new Error("ReAnime API unreachable");
  }

  async function gql(query, variables = {}) {
    const res = await fetch(ANILIST_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ query, variables })
    });
    if (!res.ok) throw new Error(`AniList HTTP ${res.status}`);
    const json = await res.json();
    if (json.errors) throw new Error(json.errors[0]?.message || "AniList error");
    return json.data;
  }

  function stripHtml(html) {
    if (!html) return "No synopsis available.";
    return html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
  }

  function mapAniListMedia(m) {
    const score = m.averageScore ? (m.averageScore / 10).toFixed(1) : "8.2";
    const eps = m.episodes || m.nextAiringEpisode?.episode || 12;
    return {
      id: String(m.id),
      anilistId: m.id,
      slug: null,
      en: m.title?.english || m.title?.romaji || "Untitled",
      jp: m.title?.romaji || m.title?.native || m.title?.english || "Untitled",
      format: m.format || "TV",
      year: m.seasonYear || m.startDate?.year || 2026,
      season: m.season || "Fall",
      status: m.status === "RELEASING" ? "Releasing" : m.status === "NOT_YET_RELEASED" ? "Upcoming" : "Finished",
      rating: Number(score),
      ageRating: m.isAdult ? "18+" : "PG-13",
      sub: eps,
      dub: m.status === "NOT_YET_RELEASED" ? 0 : Math.max(0, eps - 2),
      total: m.episodes || eps,
      duration: m.duration ? `${m.duration}m` : "24m",
      genres: (m.genres || ["Anime"]).slice(0, 4),
      coverImage: m.coverImage?.extraLarge || m.coverImage?.large || "",
      bannerImage: m.bannerImage || m.coverImage?.extraLarge || "",
      trailer: m.trailer?.site === "youtube" ? m.trailer.id : null,
      palette: ["#dc2626", "#09090b"],
      synopsis: stripHtml(m.description)
    };
  }

  const MEDIA_FIELDS = `
    id
    title { romaji english native }
    format
    status
    season
    seasonYear
    startDate { year }
    episodes
    duration
    averageScore
    isAdult
    genres
    description(asHtml: false)
    coverImage { large extraLarge }
    bannerImage
    trailer { id site }
    nextAiringEpisode { episode airingAt }
  `;

  async function fetchHomeData() {
    const query = `
      query {
        trending: Page(page: 1, perPage: 10) {
          media(type: ANIME, sort: TRENDING_DESC, isAdult: false) { ${MEDIA_FIELDS} }
        }
        latest: Page(page: 1, perPage: 12) {
          media(type: ANIME, sort: POPULARITY_DESC, status: RELEASING, isAdult: false) { ${MEDIA_FIELDS} }
        }
        upcoming: Page(page: 1, perPage: 6) {
          media(type: ANIME, sort: POPULARITY_DESC, status: NOT_YET_RELEASED, isAdult: false) { ${MEDIA_FIELDS} }
        }
      }
    `;
    const data = await gql(query);
    return {
      trending: data.trending.media.map(mapAniListMedia),
      latest: data.latest.media.map(mapAniListMedia),
      upcoming: data.upcoming.media.map(mapAniListMedia)
    };
  }

  async function searchAnime({ q, genre, year, status, format, sort }) {
    const sortMap = {
      trending: ["TRENDING_DESC"],
      rating: ["SCORE_DESC"],
      year: ["START_DATE_DESC"]
    };
    const statusMap = {
      Releasing: "RELEASING",
      Finished: "FINISHED",
      Upcoming: "NOT_YET_RELEASED"
    };
    const variables = {
      search: q || undefined,
      genre: genre || undefined,
      seasonYear: year ? Number(year) : undefined,
      status: status ? statusMap[status] : undefined,
      format: format || undefined,
      sort: sortMap[sort] || ["TRENDING_DESC"]
    };
    const query = `
      query ($search: String, $genre: String, $seasonYear: Int, $status: MediaStatus, $format: MediaFormat, $sort: [MediaSort]) {
        Page(page: 1, perPage: 24) {
          media(type: ANIME, search: $search, genre: $genre, seasonYear: $seasonYear, status: $status, format: $format, sort: $sort, isAdult: false) {
            ${MEDIA_FIELDS}
          }
        }
      }
    `;
    const data = await gql(query, variables);
    return data.Page.media.map(mapAniListMedia);
  }

  async function fetchWeeklySchedule() {
    const now = Math.floor(Date.now() / 1000);
    const weekEnd = now + 7 * 24 * 3600;
    const query = `
      query ($start: Int, $end: Int) {
        Page(page: 1, perPage: 35) {
          airingSchedules(airingAt_greater: $start, airingAt_lesser: $end, sort: TIME) {
            airingAt
            episode
            media { ${MEDIA_FIELDS} }
          }
        }
      }
    `;
    const data = await gql(query, { start: now, end: weekEnd });
    const dayNames = ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"];
    const grouped = { MON: [], TUE: [], WED: [], THU: [], FRI: [], SAT: [], SUN: [] };
    data.Page.airingSchedules.forEach((s) => {
      if (!s.media || s.media.isAdult) return;
      const d = new Date(s.airingAt * 1000);
      const day = dayNames[d.getDay()];
      const time = d.toTimeString().slice(0, 5);
      grouped[day].push({
        media: mapAniListMedia(s.media),
        time,
        ep: `EP ${s.episode}`,
        audio: "Sub"
      });
    });
    return grouped;
  }

  // Automatic ReAnime API integration (mirrors walterwhite-69/ReAnime.to-API upstream routes)
  const ReAnimeAPI = {
    getCustomDecryptorUrl() {
      return (localStorage.getItem("kuroto_decryptor_api") || "").replace(/\/+$/, "");
    },
    setCustomDecryptorUrl(url) {
      const cleaned = (url || "").trim().replace(/\/+$/, "");
      if (cleaned) localStorage.setItem("kuroto_decryptor_api", cleaned);
      else localStorage.removeItem("kuroto_decryptor_api");
      return cleaned;
    },
    async search(query) {
      const data = await fetchReAnimeJson(`/api/search?q=${encodeURIComponent(query)}&limit=10`);
      return Array.isArray(data) ? data : (data.results || data.data || []);
    },
    async episodes(slug) {
      const data = await fetchReAnimeJson(`/api/episodes/${encodeURIComponent(slug)}`);
      return Array.isArray(data) ? data : (data.data || data.episodes || []);
    },
    async servers(slug, ep, anilistId) {
      const watch = await fetchReAnimeJson(`/api/watch/${encodeURIComponent(slug)}/${encodeURIComponent(ep)}`);
      let links = Array.isArray(watch.episode_links) ? [...watch.episode_links] : [];
      if (anilistId) {
        try {
          const flix = await fetchReAnimeJson(`/api/flix/${encodeURIComponent(anilistId)}/${encodeURIComponent(ep)}`);
          if (flix && flix.success && Array.isArray(flix.servers)) {
            const seen = new Set(links.map((s) => s.$id));
            flix.servers.forEach((s) => {
              if (!seen.has(s.$id)) links.push(s);
            });
          }
        } catch (_) {}
      }
      return {
        sub: links.filter((s) => s.dataType === "sub" || s.dataType === "s-sub"),
        dub: links.filter((s) => s.dataType === "dub" || s.dataType === "s-dub"),
        intro_start: watch.intro_start,
        intro_end: watch.intro_end
      };
    },
    async decryptStream(dataLink) {
      const base = this.getCustomDecryptorUrl();
      if (!base) return null;
      const res = await fetch(`${base}/stream/from-link?link=${encodeURIComponent(dataLink)}`);
      if (!res.ok) throw new Error(`Decryptor HTTP ${res.status}`);
      return res.json();
    }
  };

  window.KUROTO_API = {
    fetchHomeData,
    searchAnime,
    fetchWeeklySchedule,
    ReAnimeAPI
  };
})();
