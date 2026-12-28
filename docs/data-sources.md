---
---

# Data sources and licences

The code is under the [MIT License](https://github.com/Joseph5610/departs-app/blob/master/LICENSE). The transit data it shows keeps each source's own terms.

Every source, its credit and its licence are listed in the app on [Data sources & licences](https://departs.app/licenses), built from the same configuration the app runs on.

departs.app changes this data before showing it: timetables are converted, filtered and matched to stops and platforms, and combined with the live feeds. The processed static data is published in [departs-data](https://github.com/Joseph5610/departs-data#-license), whose README lists for each network the changes made and the terms it is republished under. The providers do not endorse departs.app.

## Live feeds by network

| Network | Realtime source | Fetched by |
| ------- | --------------- | ---------- |
| Prague (PID) | [Golemio API](https://api.golemio.cz/) (needs an API key) | Pages Functions |
| Brno (IDS JMK) | KORDIS GTFS-RT; the daily gis.brno.cz diversions layer (alert dates, upcoming closures); the gis.brno.cz vehicle stream | Pages Functions; the browser (vehicle stream) |
| Prešov (DPMP) | DPMP on-line vehicle positions (CSV) | Pages Functions |
| Jihlava (DPMJ) | The city's ArcGIS layers of DPMJ vehicle positions and of closures | Pages Functions |
| Zlínský kraj (IDZK) | IDZK GTFS-RT vehicle positions, trip updates and service alerts; the IDZK exclusions RSS (exclusions the alerts leave out) | Pages Functions |
| Ústecký kraj (DÚK) | Portabo departure boards and vehicle positions | Pages Functions |

Static timetables, stops and route shapes for every network come from [departs-data](https://github.com/Joseph5610/departs-data), rebuilt daily.
