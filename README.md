# AniPulse

> **STREAM · DISCOVER · TRACK**

A sleek, high-performance anime streaming and tracking portal featuring a **Midnight Navy & Electric Cyan** theme, powered by **AniList GraphQL** and compatible with **ReAnime.to-API** (`walterwhite-69/ReAnime.to-API`) for HLS `.m3u8` episode streaming.

## Live Site

Hosted on GitHub Pages: `https://mrcuriousmind3-web.github.io/anipulse/`

## APIs Integrated

1. **AniList GraphQL (`https://graphql.anilist.co`)** — Works out-of-the-box on GitHub Pages for live trending charts, cover art, synopses, search, weekly airing schedules, and YouTube trailers.
2. **ReAnime.to-API / Anivexa-API (`api.js`)** — Built-in client + `HLS.js` video player for `/search`, `/episodes/{slug}`, `/servers/{slug}/{episode}`, and `/stream/from-link`. Configure your self-hosted backend URL in **Settings → Stream API**.
