(function () {
  const ANILIST_URL = "https://graphql.anilist.co";

  async function gql(query, variables = {}) {
    const res = await fetch(ANILIST_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ query, variables })
    });
    if (!res.ok) throw new Error(`AniList HTTP ${res.status}`);
    const json = await res.json();
    if (json.errors) throw new Error(json.errors[0]?.message || "AniList GraphQL error");
    return json.data;
  }

  function stripHtml(html) {
    if (!html) return "No synopsis available.";
    return html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
  }

  function mapMedia(m) {
    const score = m.averageScore ? (m.averageScore / 10).toFixed(1) : "8.0";
    const eps = m.episodes || m.nextAiringEpisode?.episode || 12;
    return {
      id: String(m.id),
      anilistId: m.id,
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
      audio: ["Sub", "Dub"],
      origin: m.countryOfOrigin === "KR" ? "Korea" : "Japan",
      coverImage: m.coverImage?.extraLarge || m.coverImage?.large || "",
      bannerImage: m.bannerImage || m.coverImage?.extraLarge || "",
      trailer: m.trailer?.site === "youtube" ? m.trailer.id : null,
      palette: ["#0ea5e9", "#0f172a"],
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
    countryOfOrigin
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
        popular: Page(page: 1, perPage: 8) {
          media(type: ANIME, sort: POPULARITY_DESC, status: RELEASING, isAdult: false) { ${MEDIA_FIELDS} }
        }
        upcoming: Page(page: 1, perPage: 6) {
          media(type: ANIME, sort: POPULARITY_DESC, status: NOT_YET_RELEASED, isAdult: false) { ${MEDIA_FIELDS} }
        }
      }
    `;
    const data = await gql(query);
    return {
      trending: data.trending.media.map(mapMedia),
      latest: data.popular.media.map(mapMedia),
      upcoming: data.upcoming.media.map(mapMedia)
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
    return data.Page.media.map(mapMedia);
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
        media: mapMedia(s.media),
        time,
        ep: `EP ${s.episode}`,
        audio: "Sub"
      });
    });
    return grouped;
  }

  // ReAnime.to-API / Anivexa-API compatible stream client
  const StreamAPI = {
    getBaseUrl() {
      return (localStorage.getItem("anipulse_stream_api") || "").replace(/\/+$/, "");
    },
    setBaseUrl(url) {
      const cleaned = (url || "").trim().replace(/\/+$/, "");
      if (cleaned) localStorage.setItem("anipulse_stream_api", cleaned);
      else localStorage.removeItem("anipulse_stream_api");
      return cleaned;
    },
    async request(path) {
      const base = this.getBaseUrl();
      if (!base) throw new Error("NO_STREAM_API");
      const res = await fetch(`${base}${path}`);
      if (!res.ok) throw new Error(`Stream API HTTP ${res.status}`);
      return res.json();
    },
    search(query) {
      return this.request(`/search?q=${encodeURIComponent(query)}&limit=10`);
    },
    episodes(slug) {
      return this.request(`/episodes/${encodeURIComponent(slug)}`);
    },
    servers(slug, episode) {
      return this.request(`/servers/${encodeURIComponent(slug)}/${encodeURIComponent(episode)}`);
    },
    streamFromLink(link) {
      return this.request(`/stream/from-link?link=${encodeURIComponent(link)}`);
    }
  };

  window.ANIPULSE_API = {
    fetchHomeData,
    searchAnime,
    fetchWeeklySchedule,
    StreamAPI
  };
})();
