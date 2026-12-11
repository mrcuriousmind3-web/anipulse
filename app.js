(function () {
  const { animeList: fallbackList, schedule: fallbackSchedule, communityPosts, chatMessages } = window.ANIPULSE_DATA;
  const { fetchHomeData, searchAnime, fetchWeeklySchedule, StreamAPI } = window.ANIPULSE_API;

  const state = {
    lang: localStorage.getItem("anipulse_lang") || "en",
    snow: localStorage.getItem("anipulse_snow") === "1",
    heroIndex: 0,
    latestTab: "All",
    trendingTab: "Day",
    scheduleDay: "THU",
    scheduleAudio: "All",
    prefTab: "Stream API",
    chatIdx: 0,
    noticeDismissed: false,
    filtersExpanded: false,
    liveHome: null,
    liveSchedule: null,
    liveSearchResults: null,
    searchLoading: false,
    search: {
      q: "",
      genre: "",
      year: "",
      status: "",
      format: "",
      sort: "trending"
    }
  };

  let activeHls = null;
  const itemCache = new Map();
  fallbackList.forEach((a) => itemCache.set(a.id, a));

  const root = document.getElementById("app-root");
  const header = document.getElementById("app-header");
  const footer = document.getElementById("app-footer");
  const dock = document.getElementById("bottom-dock");

  function cacheItems(list) {
    list.forEach((item) => itemCache.set(item.id, item));
  }

  function titleOf(item) {
    return state.lang === "jp" ? item.jp : item.en;
  }

  function escapeHtml(str) {
    return String(str).replace(/[&<>"']/g, (m) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m]));
  }

  function posterStyle(item) {
    if (item.coverImage) {
      return `background-image: url('${item.coverImage}');`;
    }
    return `background: linear-gradient(155deg, ${item.palette[0]} 0%, ${item.palette[1]} 100%);`;
  }

  function renderAnimeCard(item) {
    return `
      <article class="anime-card" data-anime-id="${item.id}">
        <div class="anime-poster" style="${posterStyle(item)}">
          <div class="poster-top">
            <span class="badge badge-accent">★ ${item.rating}</span>
            <span class="badge">${item.ageRating}</span>
          </div>
          <div class="poster-bottom">
            <span class="badge">SUB ${item.sub}</span>
            ${item.dub > 0 ? `<span class="badge">DUB ${item.dub}</span>` : ""}
            <span class="badge">${item.format}</span>
          </div>
        </div>
        <div class="anime-card-body">
          <div class="anime-card-title">${escapeHtml(titleOf(item))}</div>
          <div class="anime-card-meta">
            <span>${item.year} · ${item.status}</span>
            <span>${item.duration}</span>
          </div>
        </div>
      </article>
    `;
  }

  function parseRoute() {
    const raw = window.location.hash.replace(/^#/, "") || "/";
    const [path, queryStr] = raw.split("?");
    const params = new URLSearchParams(queryStr || "");
    if (params.has("q")) {
      state.search.q = params.get("q");
      state.liveSearchResults = null;
    }
    if (params.has("status")) {
      state.search.status = params.get("status");
      state.liveSearchResults = null;
    }
    return path;
  }

  function renderLanding() {
    document.body.classList.add("landing-mode");
    header.classList.add("hidden");
    footer.classList.add("hidden");
    dock.classList.add("hidden");

    const suggestions = ["One Piece", "Solo Leveling", "Jujutsu Kaisen", "Oshi No Ko", "Mashle"];
    root.innerHTML = `
      <section class="landing-hero">
        <div class="landing-hero-backdrop"></div>
        <div class="landing-hero-inner">
          <div class="brand-logo landing-logo-lg">
            <div class="brand-logo-row">
              <div class="brand-mark">AP</div>
              <div class="brand-word">Ani<span>Pulse</span></div>
            </div>
            <div class="brand-tagline">STREAM · DISCOVER · TRACK</div>
          </div>

          <h1 class="landing-h1">Watch Free Anime Online</h1>

          <form id="landing-search-form" class="landing-search-box">
            <input id="landing-search-input" type="text" placeholder="Search anime" aria-label="Search anime" />
            <button type="submit" class="btn btn-primary">Filter</button>
          </form>

          <div class="landing-suggestions">
            <span>Suggestion:</span>
            ${suggestions.map((s) => `<a href="#/search?q=${encodeURIComponent(s)}">${escapeHtml(s)}</a>`).join("")}
          </div>

          <div class="landing-ctas">
            <a href="#/home" class="btn btn-primary">Watch now</a>
            <a href="#/schedule" class="btn btn-outline">View Schedule</a>
          </div>
        </div>
      </section>

      <section class="landing-section">
        <div>
          <div class="eyebrow">ABOUT ANIPULSE</div>
          <h2 class="section-h2">A quiet, high-performance portal that <span class="hl">respects the medium</span> and the viewer.</h2>
          <p class="section-p">Anime is a gateway to emotion, creativity, and unforgettable storytelling. Yet too many streaming sites have turned into loud minefields of pop-ups, trackers, and visual clutter.</p>
          <p class="section-p">AniPulse is powered by live AniList metadata and supports ReAnime.to-API / Anivexa-API HLS stream decryption—putting the show first with zero clutter.</p>
        </div>
        <div class="collage-stack">
          <div class="collage-card c1"><strong>Frieren</strong><span style="font-size:0.78rem;opacity:0.85;">Fantasy · 9.2★</span></div>
          <div class="collage-card c2"><strong>Solo Leveling</strong><span style="font-size:0.78rem;opacity:0.85;">Action · 8.7★</span></div>
          <div class="collage-card c3"><strong>Jujutsu Kaisen</strong><span style="font-size:0.78rem;opacity:0.85;">Supernatural · 8.8★</span></div>
        </div>
      </section>

      <section class="landing-section reverse">
        <div class="collage-stack">
          <div class="collage-card c1" style="background:linear-gradient(160deg,#0284c7,#090d16);"><strong>One Piece</strong><span style="font-size:0.78rem;opacity:0.85;">1080p AV1</span></div>
          <div class="collage-card c2" style="background:linear-gradient(160deg,#00d4ff,#1e1b4b);"><strong>DAN DA DAN</strong><span style="font-size:0.78rem;opacity:0.85;">Sub &amp; Dub</span></div>
          <div class="collage-badge">
            <strong>Top Rated</strong>
            <span>1080p HLS Quality</span>
          </div>
        </div>
        <div>
          <div class="eyebrow">WHY ANIPULSE?</div>
          <h2 class="section-h2">Engineered for <span class="hl">performance</span> and pure enjoyment.</h2>
          <div class="feature-list">
            <div class="feature-item">
              <div class="feature-icon">HLS</div>
              <div>
                <h3>HLS &amp; AV1 Playback</h3>
                <p>Built-in HLS.js player with multi-language subtitles and ReAnime.to-API stream support.</p>
              </div>
            </div>
            <div class="feature-item">
              <div class="feature-icon">API</div>
              <div>
                <h3>Live AniList GraphQL</h3>
                <p>Real-time trending charts, cover art, synopses, trailers, and weekly airing schedules.</p>
              </div>
            </div>
            <div class="feature-item">
              <div class="feature-icon">IDX</div>
              <div>
                <h3>Deep Index</h3>
                <p>Search thousands of titles across every genre, format, and era.</p>
              </div>
            </div>
            <div class="feature-item">
              <div class="feature-icon">HD</div>
              <div>
                <h3>HD Quality</h3>
                <p>Stream in pristine 1080p with minimal buffering on any device, anywhere.</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section class="landing-section">
        <div>
          <div class="eyebrow">INFINITE LIBRARY</div>
          <h2 class="section-h2">Every genre, every era. <span class="hl">All in one place.</span></h2>
          <p class="section-p">From the latest seasonal simulcasts airing in Japan to beloved 90s classics, explore thousands of live entries with instant filtering and dual EN/JP titles.</p>
          <a href="#/search" class="text-link-cta">Explore the Catalog →</a>
        </div>
        <div class="collage-stack">
          <div class="collage-card c1" style="background:linear-gradient(160deg,#38bdf8,#0f172a);"><strong>Oshi No Ko</strong><span style="font-size:0.78rem;opacity:0.85;">Drama · 8.6★</span></div>
          <div class="collage-card c2" style="background:linear-gradient(160deg,#818cf8,#090d16);"><strong>Overgeared</strong><span style="font-size:0.78rem;opacity:0.85;">Sci-Fi · 8.1★</span></div>
          <div class="collage-card c3" style="background:linear-gradient(160deg,#2dd4bf,#0f172a);"><strong>Mashle</strong><span style="font-size:0.78rem;opacity:0.85;">Comedy · 7.9★</span></div>
        </div>
      </section>
    `;

    document.getElementById("landing-search-form").addEventListener("submit", (e) => {
      e.preventDefault();
      const val = document.getElementById("landing-search-input").value.trim();
      window.location.hash = val ? `#/search?q=${encodeURIComponent(val)}` : "#/search";
    });
  }

  function enterAppShell(activeRoute) {
    document.body.classList.remove("landing-mode");
    header.classList.remove("hidden");
    footer.classList.remove("hidden");
    dock.classList.remove("hidden");
    document.querySelectorAll(".bottom-nav a").forEach((a) => {
      a.classList.toggle("active", a.dataset.route === activeRoute);
    });
  }

  async function ensureHomeData() {
    if (state.liveHome) return state.liveHome;
    try {
      const data = await fetchHomeData();
      cacheItems([...data.trending, ...data.latest, ...data.upcoming]);
      state.liveHome = data;
      return data;
    } catch (err) {
      console.warn("AniList fallback:", err);
      return {
        trending: fallbackList.slice(0, 10),
        latest: fallbackList.slice(0, 8),
        upcoming: fallbackList.filter((a) => a.isUpcoming)
      };
    }
  }

  async function renderHome() {
    enterAppShell("/home");
    if (!state.liveHome) {
      root.innerHTML = `<div class="app-container"><p style="color:var(--text-muted);">Loading live anime catalog from AniList...</p></div>`;
    }
    const home = await ensureHomeData();
    const heroSlides = home.trending.slice(0, 10);
    const slide = heroSlides[state.heroIndex % heroSlides.length];

    const latestItems = home.latest.filter((a) => {
      if (state.latestTab === "Sub") return a.sub > 0;
      if (state.latestTab === "Dub") return a.dub > 0;
      return true;
    });

    const streamConfigured = Boolean(StreamAPI.getBaseUrl());

    root.innerHTML = `
      <div class="app-container">
        <section class="hero-carousel">
          ${slide.bannerImage ? `<div class="hero-carousel-bg" style="background-image:url('${slide.bannerImage}');"></div>` : ""}
          <div class="hero-carousel-glow"></div>
          <div class="hero-carousel-content">
            <div class="pill-row">
              <span class="pill pill-accent">#${(state.heroIndex % heroSlides.length) + 1} Trending</span>
              <span class="pill">★ ${slide.rating}</span>
              <span class="pill">${slide.format}</span>
              <span class="pill">${slide.year}</span>
            </div>
            <h1 class="hero-slide-title">${escapeHtml(titleOf(slide))}</h1>
            <p class="hero-slide-synopsis">${escapeHtml(slide.synopsis)}</p>
            <div class="hero-slide-actions">
              <button class="btn btn-primary" data-anime-id="${slide.id}">WATCH NOW</button>
              <button class="btn btn-outline" data-anime-id="${slide.id}">DETAILS</button>
            </div>
          </div>
          <div class="carousel-controls">
            <div class="carousel-dots">
              ${heroSlides.map((_, idx) => `<button class="carousel-dot ${idx === state.heroIndex ? "active" : ""}" data-slide="${idx}" aria-label="Slide ${idx + 1}"></button>`).join("")}
            </div>
            <button id="hero-prev" class="icon-btn" aria-label="Previous slide">‹</button>
            <button id="hero-next" class="icon-btn" aria-label="Next slide">›</button>
          </div>
        </section>

        ${!state.noticeDismissed ? `
          <div class="notice-banner" id="notice-banner">
            <span>
              <strong>Live API Status:</strong> AniList GraphQL connected.
              ${streamConfigured
                ? `ReAnime Stream API connected (<code>${escapeHtml(StreamAPI.getBaseUrl())}</code>).`
                : `Click any anime to watch trailers, or connect a <strong>ReAnime.to-API</strong> URL in <a href="#/preferences" style="color:var(--accent);text-decoration:underline;">Settings</a> for full HLS episode streaming.`}
            </span>
            <button id="dismiss-notice" class="btn btn-outline btn-sm">Dismiss</button>
          </div>
        ` : ""}

        <div class="block-header">
          <h2 class="block-title">Currently Airing</h2>
          <div class="tab-group" id="latest-tabs">
            ${["All", "Sub", "Dub"].map((t) => `<button class="tab-btn ${state.latestTab === t ? "active" : ""}" data-tab="${t}">${t}</button>`).join("")}
          </div>
        </div>
        <div class="anime-grid">${latestItems.map(renderAnimeCard).join("")}</div>

        <div class="home-split">
          <div>
            <div class="block-header" style="margin-top:0;">
              <h2 class="block-title">Upcoming</h2>
            </div>
            <div class="anime-grid">${home.upcoming.map(renderAnimeCard).join("")}</div>

            <div class="block-header" id="community">
              <h2 class="block-title">Top Posts</h2>
            </div>
            <div style="display:grid; gap:10px;">
              ${communityPosts.map((p) => `
                <div class="panel" style="display:flex; justify-content:space-between; align-items:center; gap:12px;">
                  <div>
                    <span class="badge badge-accent">${escapeHtml(p.tag)}</span>
                    <div style="margin-top:6px; font-weight:600;">${escapeHtml(p.title)}</div>
                    <div style="margin-top:4px; font-size:0.78rem; color:var(--text-muted);">by ${escapeHtml(p.author)}</div>
                  </div>
                  <span class="pill">${p.replies} replies</span>
                </div>
              `).join("")}
            </div>
          </div>

          <aside>
            <div class="panel">
              <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:14px;">
                <h2 class="block-title" style="font-size:1.05rem;">Top Trending</h2>
                <div class="tab-group" id="trending-tabs">
                  ${["Day", "Week", "Month"].map((t) => `<button class="tab-btn ${state.trendingTab === t ? "active" : ""}" data-tab="${t}">${t}</button>`).join("")}
                </div>
              </div>
              <div class="trending-list">
                ${home.trending.map((item, idx) => `
                  <div class="trending-row" data-anime-id="${item.id}">
                    <div class="rank-num">#${idx + 1}</div>
                    <div style="flex:1; min-width:0;">
                      <div style="font-weight:600; font-size:0.88rem; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${escapeHtml(titleOf(item))}</div>
                      <div style="font-size:0.75rem; color:var(--text-muted);">${item.format} · ★ ${item.rating}</div>
                    </div>
                  </div>
                `).join("")}
              </div>
            </div>
          </aside>
        </div>
      </div>
    `;

    document.getElementById("hero-prev").onclick = () => {
      state.heroIndex = (state.heroIndex - 1 + heroSlides.length) % heroSlides.length;
      renderHome();
    };
    document.getElementById("hero-next").onclick = () => {
      state.heroIndex = (state.heroIndex + 1) % heroSlides.length;
      renderHome();
    };
    document.querySelectorAll(".carousel-dot").forEach((dot) => {
      dot.onclick = () => {
        state.heroIndex = Number(dot.dataset.slide);
        renderHome();
      };
    });
    const dismissBtn = document.getElementById("dismiss-notice");
    if (dismissBtn) {
      dismissBtn.onclick = () => {
        state.noticeDismissed = true;
        renderHome();
      };
    }
    document.querySelectorAll("#latest-tabs .tab-btn").forEach((btn) => {
      btn.onclick = () => {
        state.latestTab = btn.dataset.tab;
        renderHome();
      };
    });
    document.querySelectorAll("#trending-tabs .tab-btn").forEach((btn) => {
      btn.onclick = () => {
        state.trendingTab = btn.dataset.tab;
        renderHome();
      };
    });
  }

  async function runLiveSearch() {
    state.searchLoading = true;
    renderSearchView();
    try {
      const results = await searchAnime(state.search);
      cacheItems(results);
      state.liveSearchResults = results;
    } catch (err) {
      console.warn("Search fallback:", err);
      const q = state.search.q.toLowerCase();
      state.liveSearchResults = fallbackList.filter((a) => !q || a.en.toLowerCase().includes(q) || a.jp.toLowerCase().includes(q));
    } finally {
      state.searchLoading = false;
      renderSearchView();
    }
  }

  function renderSearchView() {
    enterAppShell("/search");
    const genres = ["Action", "Adventure", "Comedy", "Drama", "Fantasy", "Mystery", "Psychological", "Romance", "Sci-Fi", "Slice of Life", "Supernatural"];
    const years = [2026, 2025, 2024, 2023, 2022, 2021, 2020, 2019];
    const statuses = ["Releasing", "Finished", "Upcoming"];
    const formats = ["TV", "MOVIE", "ONA", "OVA"];
    const results = state.liveSearchResults || fallbackList;

    root.innerHTML = `
      <div class="app-container">
        <div class="block-header" style="margin-top:0;">
          <h2 class="block-title">Catalog Search</h2>
          <span class="pill pill-accent">${state.searchLoading ? "Searching AniList..." : `${results.length} results`}</span>
        </div>

        <form id="catalog-filter-form" class="filter-panel">
          <div class="filter-grid">
            <div class="filter-field">
              <label>Search</label>
              <input id="f-q" type="text" value="${escapeHtml(state.search.q)}" placeholder="Title..." />
            </div>
            <div class="filter-field">
              <label>Genres</label>
              <select id="f-genre">
                <option value="">All Genres</option>
                ${genres.map((g) => `<option value="${g}" ${state.search.genre === g ? "selected" : ""}>${g}</option>`).join("")}
              </select>
            </div>
            <div class="filter-field">
              <label>Year</label>
              <select id="f-year">
                <option value="">All Years</option>
                ${years.map((y) => `<option value="${y}" ${String(state.search.year) === String(y) ? "selected" : ""}>${y}</option>`).join("")}
              </select>
            </div>
            <div class="filter-field">
              <label>Status</label>
              <select id="f-status">
                <option value="">All Statuses</option>
                ${statuses.map((s) => `<option value="${s}" ${state.search.status === s ? "selected" : ""}>${s}</option>`).join("")}
              </select>
            </div>
            <div class="filter-field">
              <label>Format</label>
              <select id="f-format">
                <option value="">All Formats</option>
                ${formats.map((f) => `<option value="${f}" ${state.search.format === f ? "selected" : ""}>${f}</option>`).join("")}
              </select>
            </div>
            ${state.filtersExpanded ? `
              <div class="filter-field">
                <label>Sort by</label>
                <select id="f-sort">
                  <option value="trending" ${state.search.sort === "trending" ? "selected" : ""}>Trending</option>
                  <option value="rating" ${state.search.sort === "rating" ? "selected" : ""}>Highest Rated</option>
                  <option value="year" ${state.search.sort === "year" ? "selected" : ""}>Newest Year</option>
                </select>
              </div>
            ` : ""}
          </div>
          <div class="filter-actions">
            <button type="submit" class="btn btn-primary btn-sm">Apply</button>
            <button type="button" id="f-reset" class="btn btn-outline btn-sm">Reset</button>
            <button type="button" id="f-expand" class="btn btn-outline btn-sm">${state.filtersExpanded ? "Collapse" : "Expand"}</button>
          </div>
        </form>

        <div class="anime-grid">
          ${results.length ? results.map(renderAnimeCard).join("") : `<p style="color:var(--text-muted);">No matching anime found.</p>`}
        </div>
      </div>
    `;

    document.getElementById("catalog-filter-form").onsubmit = (e) => {
      e.preventDefault();
      state.search.q = document.getElementById("f-q").value.trim();
      state.search.genre = document.getElementById("f-genre").value;
      state.search.year = document.getElementById("f-year").value;
      state.search.status = document.getElementById("f-status").value;
      state.search.format = document.getElementById("f-format").value;
      const sortEl = document.getElementById("f-sort");
      if (sortEl) state.search.sort = sortEl.value;
      runLiveSearch();
    };
    document.getElementById("f-reset").onclick = () => {
      state.search = { q: "", genre: "", year: "", status: "", format: "", sort: "trending" };
      runLiveSearch();
    };
    document.getElementById("f-expand").onclick = () => {
      state.filtersExpanded = !state.filtersExpanded;
      renderSearchView();
    };
  }

  async function renderSchedule() {
    enterAppShell("/schedule");
    if (!state.liveSchedule) {
      root.innerHTML = `<div class="app-container"><p style="color:var(--text-muted);">Loading weekly airing schedule...</p></div>`;
      try {
        const grouped = await fetchWeeklySchedule();
        Object.values(grouped).flat().forEach((e) => itemCache.set(e.media.id, e.media));
        state.liveSchedule = grouped;
      } catch (err) {
        console.warn("Schedule fallback:", err);
        state.liveSchedule = {};
        Object.entries(fallbackSchedule).forEach(([day, arr]) => {
          state.liveSchedule[day] = arr.map((e) => ({
            media: itemCache.get(e.id),
            time: e.time,
            ep: e.ep,
            audio: e.audio
          })).filter((e) => e.media);
        });
      }
    }

    const days = ["MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"];
    const entries = (state.liveSchedule[state.scheduleDay] || []).filter((e) => state.scheduleAudio === "All" || e.audio === state.scheduleAudio);

    root.innerHTML = `
      <div class="app-container">
        <div class="block-header" style="margin-top:0;">
          <h2 class="block-title">Weekly Schedule</h2>
          <div class="tab-group" id="sched-audio-tabs">
            ${["All", "Sub", "Dub"].map((t) => `<button class="tab-btn ${state.scheduleAudio === t ? "active" : ""}" data-audio="${t}">${t}</button>`).join("")}
          </div>
        </div>

        <div class="tab-group" style="margin-bottom:20px; flex-wrap:wrap;" id="sched-day-tabs">
          ${days.map((d) => `<button class="tab-btn ${state.scheduleDay === d ? "active" : ""}" data-day="${d}">${d}</button>`).join("")}
        </div>

        <div class="schedule-list">
          ${entries.map((entry) => {
            const item = entry.media;
            return `
              <div class="schedule-card">
                <div class="schedule-time">${entry.time}</div>
                <div>
                  <div style="font-family:var(--font-display); font-weight:700; font-size:1.05rem;">${escapeHtml(titleOf(item))}</div>
                  <div style="margin-top:4px; font-size:0.84rem; color:var(--text-muted);">${escapeHtml(item.synopsis.slice(0, 160))}...</div>
                  <div class="pill-row" style="margin-top:10px; margin-bottom:0;">
                    <span class="pill pill-accent">${entry.ep}</span>
                    <span class="pill">${entry.audio}</span>
                    ${item.genres.map((g) => `<span class="pill">${g}</span>`).join("")}
                  </div>
                </div>
                <button class="btn btn-outline btn-sm" data-anime-id="${item.id}">Watch</button>
              </div>
            `;
          }).join("") || `<p style="color:var(--text-muted);">No releases scheduled for ${state.scheduleDay}.</p>`}
        </div>
      </div>
    `;

    document.querySelectorAll("#sched-day-tabs .tab-btn").forEach((btn) => {
      btn.onclick = () => { state.scheduleDay = btn.dataset.day; renderSchedule(); };
    });
    document.querySelectorAll("#sched-audio-tabs .tab-btn").forEach((btn) => {
      btn.onclick = () => { state.scheduleAudio = btn.dataset.audio; renderSchedule(); };
    });
  }

  function renderPreferences() {
    enterAppShell("/preferences");
    const tabs = ["Stream API", "Preferences", "Sync", "Security"];
    root.innerHTML = `
      <div class="app-container">
        <div class="block-header" style="margin-top:0;">
          <h2 class="block-title">Profile &amp; Preferences</h2>
          <div class="tab-group" id="pref-tabs">
            ${tabs.map((t) => `<button class="tab-btn ${state.prefTab === t ? "active" : ""}" data-tab="${t}">${t}</button>`).join("")}
          </div>
        </div>

        <div class="prefs-grid">
          ${state.prefTab === "Stream API" ? `
            <div class="panel">
              <h3 style="font-family:var(--font-display);">ReAnime.to-API / Anivexa-API Endpoint</h3>
              <p style="margin-top:6px; font-size:0.86rem; color:var(--text-muted); line-height:1.6;">
                GitHub Pages is a static frontend. Connect your self-hosted <code>ReAnime.to-API</code> (FastAPI + <code>decrypt.mjs</code>) URL below to unlock full episode lists, Sub/Dub servers (HD-1 / HD-2), and decrypted <code>.m3u8</code> HLS playback.
              </p>
              <form id="stream-api-form" style="margin-top:14px; display:flex; gap:10px; flex-wrap:wrap;">
                <input id="stream-api-input" type="url" value="${escapeHtml(StreamAPI.getBaseUrl())}" placeholder="https://your-reanime-api.up.railway.app" style="flex:1; min-width:240px; padding:10px 12px; border-radius:8px; background:var(--bg-card); border:1px solid var(--border-strong);" />
                <button type="submit" class="btn btn-primary btn-sm">Save Endpoint</button>
                <button type="button" id="stream-api-clear" class="btn btn-outline btn-sm">Clear</button>
              </form>
            </div>
          ` : state.prefTab === "Sync" ? `
            <div class="pref-row">
              <div><strong>AniList Sync</strong><div style="font-size:0.82rem; color:var(--text-muted);">Client-side encrypted token sync</div></div>
              <button class="btn btn-primary btn-sm" onclick="alert('AniList OAuth flow ready.')">Connect</button>
            </div>
            <div class="pref-row">
              <div><strong>Export Watchlist (JSON)</strong><div style="font-size:0.82rem; color:var(--text-muted);">Download your local preferences</div></div>
              <button id="export-json-btn" class="btn btn-outline btn-sm">Export</button>
            </div>
          ` : `
            <div class="pref-row">
              <div><strong>Title Language</strong><div style="font-size:0.82rem; color:var(--text-muted);">Switch between English and Japanese romaji</div></div>
              <button id="pref-lang-btn" class="btn btn-outline btn-sm">${state.lang.toUpperCase()}</button>
            </div>
            <div class="pref-row">
              <div><strong>Prefer HLS / AV1</strong><div style="font-size:0.82rem; color:var(--text-muted);">Use HLS.js adaptive streaming</div></div>
              <input type="checkbox" checked />
            </div>
            <div class="pref-row">
              <div><strong>Winter Look (Snowfall)</strong><div style="font-size:0.82rem; color:var(--text-muted);">Freeze the page and let it snow</div></div>
              <button id="pref-snow-btn" class="btn btn-outline btn-sm">${state.snow ? "Enabled" : "Disabled"}</button>
            </div>
          `}
        </div>
      </div>
    `;

    document.querySelectorAll("#pref-tabs .tab-btn").forEach((btn) => {
      btn.onclick = () => { state.prefTab = btn.dataset.tab; renderPreferences(); };
    });
    const apiForm = document.getElementById("stream-api-form");
    if (apiForm) {
      apiForm.onsubmit = (e) => {
        e.preventDefault();
        StreamAPI.setBaseUrl(document.getElementById("stream-api-input").value);
        alert("Stream API endpoint saved!");
      };
    }
    const apiClear = document.getElementById("stream-api-clear");
    if (apiClear) {
      apiClear.onclick = () => {
        StreamAPI.setBaseUrl("");
        renderPreferences();
      };
    }
    const prefLangBtn = document.getElementById("pref-lang-btn");
    if (prefLangBtn) prefLangBtn.onclick = () => setLang(state.lang === "en" ? "jp" : "en");
    const prefSnowBtn = document.getElementById("pref-snow-btn");
    if (prefSnowBtn) prefSnowBtn.onclick = () => toggleSnow();
    const exportBtn = document.getElementById("export-json-btn");
    if (exportBtn) {
      exportBtn.onclick = () => {
        const blob = new Blob([JSON.stringify({ app: "AniPulse", lang: state.lang, streamApi: StreamAPI.getBaseUrl() }, null, 2)], { type: "application/json" });
        const a = document.createElement("a");
        a.href = URL.createObjectURL(blob);
        a.download = "anipulse-preferences.json";
        a.click();
      };
    }
  }

  function destroyHls() {
    if (activeHls) {
      activeHls.destroy();
      activeHls = null;
    }
  }

  async function loadStreamIntoPlayer(stageEl, statusEl, slug, epNum, serverLink) {
    destroyHls();
    statusEl.textContent = "Decrypting flixcloud stream...";
    try {
      const stream = await StreamAPI.streamFromLink(serverLink);
      stageEl.innerHTML = `<video id="hls-video" controls autoplay playsinline crossorigin="anonymous"></video>`;
      const video = document.getElementById("hls-video");

      if (Array.isArray(stream.subtitles)) {
        stream.subtitles.forEach((sub) => {
          const track = document.createElement("track");
          track.kind = "subtitles";
          track.label = sub.language || "Subtitles";
          track.src = sub.url;
          if (sub.default) track.default = true;
          video.appendChild(track);
        });
      }

      if (window.Hls && window.Hls.isSupported()) {
        activeHls = new window.Hls();
        activeHls.loadSource(stream.url);
        activeHls.attachMedia(video);
      } else if (video.canPlayType("application/vnd.apple.mpegurl")) {
        video.src = stream.url;
      }
      statusEl.textContent = `Playing ${slug} · Episode ${epNum}`;
    } catch (err) {
      statusEl.textContent = `Stream error: ${err.message}`;
    }
  }

  async function openDetailModal(id) {
    const item = itemCache.get(id);
    if (!item) return;
    destroyHls();
    const modal = document.getElementById("detail-modal");
    const body = document.getElementById("detail-modal-body");
    const hasStreamApi = Boolean(StreamAPI.getBaseUrl());

    body.innerHTML = `
      <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:12px;">
        <div>
          <span class="pill pill-accent">★ ${item.rating} · ${item.format} · ${item.year}</span>
          <h2 style="margin-top:10px; font-family:var(--font-display);">${escapeHtml(titleOf(item))}</h2>
        </div>
        <button id="detail-close-btn" class="icon-btn">✕</button>
      </div>

      <div class="video-stage" id="video-stage">
        ${!hasStreamApi && item.trailer
          ? `<iframe src="https://www.youtube.com/embed/${item.trailer}?rel=0" allowfullscreen allow="autoplay; encrypted-media"></iframe>`
          : `<div style="padding:24px; text-align:center; color:var(--text-muted);">
               ${hasStreamApi ? "Connecting to ReAnime.to-API..." : "Connect a ReAnime.to-API endpoint in Settings to stream full episodes, or watch trailers when available."}
             </div>`}
      </div>

      <div id="player-status" style="margin-top:10px; font-family:var(--font-mono); font-size:0.78rem; color:var(--accent);"></div>
      <div id="server-bar" style="margin-top:10px; display:flex; flex-wrap:wrap; gap:8px;"></div>
      <div id="episode-bar" class="ep-grid"></div>

      <p style="margin-top:14px; color:var(--text-muted); line-height:1.6; font-size:0.9rem;">${escapeHtml(item.synopsis)}</p>
      <div class="pill-row" style="margin-top:12px;">
        <span class="pill">Sub: ${item.sub} eps</span>
        <span class="pill">Dub: ${item.dub} eps</span>
        <span class="pill">${item.duration}</span>
        ${item.genres.map((g) => `<span class="pill">${g}</span>`).join("")}
      </div>
    `;
    modal.classList.remove("hidden");
    document.getElementById("detail-close-btn").onclick = () => {
      destroyHls();
      modal.classList.add("hidden");
    };

    if (hasStreamApi) {
      const stageEl = document.getElementById("video-stage");
      const statusEl = document.getElementById("player-status");
      const serverBar = document.getElementById("server-bar");
      const epBar = document.getElementById("episode-bar");

      try {
        statusEl.textContent = `Searching ReAnime.to-API for "${item.en}"...`;
        const searchRes = await StreamAPI.search(item.en);
        const match = (searchRes.results || searchRes)[0];
        if (!match || !match.slug) {
          statusEl.textContent = "No matching slug found on your ReAnime.to-API instance.";
          return;
        }
        const slug = match.slug;
        const epsRes = await StreamAPI.episodes(slug);
        const episodes = epsRes.episodes || epsRes || [];
        epBar.innerHTML = episodes.slice(0, 60).map((ep, idx) => {
          const num = ep.number || ep.episode || idx + 1;
          return `<button class="ep-btn ${idx === 0 ? "active" : ""}" data-ep="${num}">EP ${num}</button>`;
        }).join("");

        async function selectEpisode(epNum) {
          statusEl.textContent = `Fetching servers for EP ${epNum}...`;
          const srv = await StreamAPI.servers(slug, epNum);
          const allServers = [
            ...(srv.sub || []).map((s) => ({ ...s, type: "SUB" })),
            ...(srv.dub || []).map((s) => ({ ...s, type: "DUB" }))
          ];
          serverBar.innerHTML = allServers.map((s, i) => `
            <button class="ep-btn ${i === 0 ? "active" : ""}" data-link="${escapeHtml(s.dataLink)}">${s.type} · ${escapeHtml(s.serverName)}</button>
          `).join("");
          serverBar.querySelectorAll("button").forEach((b) => {
            b.onclick = () => {
              serverBar.querySelectorAll("button").forEach((x) => x.classList.remove("active"));
              b.classList.add("active");
              loadStreamIntoPlayer(stageEl, statusEl, slug, epNum, b.dataset.link);
            };
          });
          if (allServers[0]) {
            loadStreamIntoPlayer(stageEl, statusEl, slug, epNum, allServers[0].dataLink);
          }
        }

        epBar.querySelectorAll("button").forEach((b) => {
          b.onclick = () => {
            epBar.querySelectorAll("button").forEach((x) => x.classList.remove("active"));
            b.classList.add("active");
            selectEpisode(b.dataset.ep);
          };
        });
        if (episodes.length) selectEpisode(episodes[0].number || episodes[0].episode || 1);
      } catch (err) {
        statusEl.textContent = `ReAnime.to-API error: ${err.message}`;
      }
    }
  }

  function route() {
    const path = parseRoute();
    if (path === "/" || path === "") renderLanding();
    else if (path === "/home") renderHome();
    else if (path === "/search") {
      if (!state.liveSearchResults) runLiveSearch();
      else renderSearchView();
    } else if (path === "/schedule") renderSchedule();
    else if (path === "/preferences") renderPreferences();
    else renderHome();
  }

  function setLang(lang) {
    state.lang = lang;
    localStorage.setItem("anipulse_lang", lang);
    document.getElementById("lang-en-btn").classList.toggle("active", lang === "en");
    document.getElementById("lang-jp-btn").classList.toggle("active", lang === "jp");
    route();
  }

  let snowAnim = null;
  function toggleSnow(force) {
    state.snow = typeof force === "boolean" ? force : !state.snow;
    localStorage.setItem("anipulse_snow", state.snow ? "1" : "0");
    const canvas = document.getElementById("snow-canvas");
    const btn = document.getElementById("snow-toggle-btn");
    btn.classList.toggle("active", state.snow);
    canvas.classList.toggle("hidden", !state.snow);
    if (!state.snow) {
      cancelAnimationFrame(snowAnim);
      return;
    }
    const ctx = canvas.getContext("2d");
    const resize = () => { canvas.width = window.innerWidth; canvas.height = window.innerHeight; };
    resize();
    const flakes = Array.from({ length: 70 }, () => ({
      x: Math.random() * canvas.width,
      y: Math.random() * canvas.height,
      r: Math.random() * 2.5 + 1,
      s: Math.random() * 1.1 + 0.4
    }));
    const tick = () => {
      if (!state.snow) return;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = "rgba(186, 230, 253, 0.75)";
      flakes.forEach((f) => {
        ctx.beginPath();
        ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
        ctx.fill();
        f.y += f.s;
        if (f.y > canvas.height) { f.y = -4; f.x = Math.random() * canvas.width; }
      });
      snowAnim = requestAnimationFrame(tick);
    };
    tick();
  }

  document.addEventListener("click", (e) => {
    const card = e.target.closest("[data-anime-id]");
    if (card) openDetailModal(card.dataset.animeId);
  });

  document.getElementById("lang-en-btn").onclick = () => setLang("en");
  document.getElementById("lang-jp-btn").onclick = () => setLang("jp");
  document.getElementById("snow-toggle-btn").onclick = () => toggleSnow();

  const drawer = document.getElementById("nav-drawer");
  const drawerBackdrop = document.getElementById("drawer-backdrop");
  const closeDrawer = () => { drawer.classList.add("hidden"); drawerBackdrop.classList.add("hidden"); };
  document.getElementById("drawer-open-btn").onclick = () => { drawer.classList.remove("hidden"); drawerBackdrop.classList.remove("hidden"); };
  document.getElementById("drawer-close-btn").onclick = closeDrawer;
  drawerBackdrop.onclick = closeDrawer;
  drawer.querySelectorAll("a").forEach((a) => a.addEventListener("click", closeDrawer));
  document.getElementById("drawer-random-btn").onclick = () => {
    closeDrawer();
    const all = Array.from(itemCache.values());
    const pick = all[Math.floor(Math.random() * all.length)];
    if (pick) openDetailModal(pick.id);
  };

  const qsModal = document.getElementById("quick-search-modal");
  const qsInput = document.getElementById("quick-search-input");
  const qsResults = document.getElementById("quick-search-results");
  function renderQuickResults(term) {
    const q = term.trim().toLowerCase();
    const matches = Array.from(itemCache.values()).filter((a) => a.en.toLowerCase().includes(q) || a.jp.toLowerCase().includes(q)).slice(0, 6);
    qsResults.innerHTML = matches.map((a) => `
      <div class="trending-row" data-anime-id="${a.id}">
        <span class="rank-num">★${a.rating}</span>
        <div>
          <div style="font-weight:600;">${escapeHtml(titleOf(a))}</div>
          <div style="font-size:0.76rem; color:var(--text-muted);">${a.format} · ${a.year}</div>
        </div>
      </div>
    `).join("");
  }
  function openQuickSearch() {
    qsModal.classList.remove("hidden");
    qsInput.value = "";
    renderQuickResults("");
    setTimeout(() => qsInput.focus(), 20);
  }
  document.getElementById("quick-search-btn").onclick = openQuickSearch;
  document.getElementById("quick-search-close").onclick = () => qsModal.classList.add("hidden");
  qsInput.oninput = (e) => renderQuickResults(e.target.value);

  const signModal = document.getElementById("signin-modal");
  document.getElementById("signin-open-btn").onclick = () => signModal.classList.remove("hidden");
  document.getElementById("signin-close-btn").onclick = () => signModal.classList.add("hidden");
  document.getElementById("signin-form").onsubmit = (e) => {
    e.preventDefault();
    signModal.classList.add("hidden");
    alert("Signed in to AniPulse!");
  };

  window.addEventListener("keydown", (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "s") {
      e.preventDefault();
      openQuickSearch();
    } else if (e.key === "Escape") {
      qsModal.classList.add("hidden");
      destroyHls();
      document.getElementById("detail-modal").classList.add("hidden");
      signModal.classList.add("hidden");
      closeDrawer();
    }
  });

  function updateChatTicker() {
    const msg = chatMessages[state.chatIdx % chatMessages.length];
    document.getElementById("chat-ticker-msg").innerHTML = `<strong>${escapeHtml(msg.user)}:</strong> ${escapeHtml(msg.text)}`;
  }
  document.getElementById("chat-next-btn").onclick = () => {
    state.chatIdx++;
    updateChatTicker();
  };
  updateChatTicker();
  setInterval(() => { state.chatIdx++; updateChatTicker(); }, 6000);

  window.addEventListener("hashchange", route);
  setLang(state.lang);
  if (state.snow) toggleSnow(true);
  route();
})();
