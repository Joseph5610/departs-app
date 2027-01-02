---
---

# Overview

departs.app is a real-time public transport app for Czech and Slovak cities. It shows live departures and vehicles on a map and installs as a PWA.

**Live:** [departs.app](https://departs.app) · **Source:** [GitHub](https://github.com/Joseph5610/departs-app) · **License:** MIT

## Networks

| Network | Region | `city` slug | Status |
| ------- | ------ | ----------- | ------ |
| PID | Prague and Central Bohemia | `prague` | Live |
| IDS JMK | Brno and South Moravia | `brno` | Beta |
| DPMP | Prešov city transport | `presov` | Beta |
| DÚK | Ústí nad Labem region | `duk` | Beta |
| IDZK | Zlín region | `idzk` | Beta |
| DPMJ | Jihlava city transport | `jihlava` | Hidden: open by its URL only |

## Features

- **Departure boards** with live delays, platforms, connections and a full-screen board mode.
- **Live map** of every vehicle, with its delay, route shape and stop timeline.
- **My trips**: take a trip and get a notification before it leaves your stop and one stop before your exit, even with the screen locked.
- **Disruption notifications** for the lines you pinned.
- **Favourites, search and nearby stops**, with walking distance to each stop.
- **Installable PWA** on iOS, Android and desktop, in Czech, Slovak and English.
- **Remote MCP server**, so AI assistants can query departures, vehicles and service alerts.

## How it fits together

```mermaid
flowchart LR
    data["departs-data<br/>(GitHub Actions)"] -->|daily build| cdn["data.departs.app<br/>static JSON"]
    browser["Browser<br/>React PWA"] --> pages["Cloudflare Pages"]
    browser --> cdn
    pages --> api["Pages Functions<br/>/api/*"]
    api --> feeds["Each network's<br/>realtime feeds"]
    api --> push["departs-ride-push Worker<br/>Durable Objects"]
    push -->|Web Push| browser
```

- **Static data** (stops, routes, shapes, timetables) is built daily by the [departs-data](https://github.com/Joseph5610/departs-data) repository and served from `data.departs.app`.
- **The app** is a Vite + React 19 PWA on Cloudflare Pages. Its **Pages Functions** fetch, normalise and cache each network's [realtime feeds](./data-sources.md#live-feeds-by-network).
- **[Push notifications](./ride-notifications.md)** come from a separate Worker with Durable Objects.

Everything runs on free plans: Cloudflare for the app, GitHub Pages for the data.

## Stack

| Area | Technology |
| ---- | ---------- |
| Frontend | React 19, TypeScript, Vite, Tailwind CSS 4, shadcn/ui (Base UI), Zustand, TanStack Query |
| Map | MapLibre GL JS, react-map-gl |
| Backend | Cloudflare Pages Functions, Workers, Durable Objects, KV |
| Tests | Vitest (unit), Playwright (end-to-end) |

## Guides

- [Local development](./local-development.md): run the app on your machine.
- [Production deployment](./deployment.md): set up the app on Cloudflare, step by step.
- [Push deployment](./ride-push-deployment.md): add Web Push for My trips and disruptions.
- [Edge settings](./edge-settings.md): caching, rate limiting and redirects on your zone.
- [Remote MCP server](./mcp-server.md): connect AI assistants to live transit data.
- [Push notifications](./ride-notifications.md): how My trips and disruption pushes work inside.
- [Data sources and licences](./data-sources.md): where the data comes from and on what terms.
