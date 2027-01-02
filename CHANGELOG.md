# Changelog

All notable changes to `departs.app` will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/).

## [0.117.15] - 2027-01-02

### Fixed

- A vehicle whose trip is not in the timetable says so even when none of its stops are known.

## [0.117.14] - 2026-12-30

### Fixed

- Times over an hour read "1 h 49 min" on the trip bar, in shared stop texts and in the board's leave hint, as on the departure board.

## [0.117.13] - 2026-12-30

### Fixed

- My trip no longer offers a walk reminder for a stop too far to walk to.

## [0.117.12] - 2026-12-29

### Fixed

- The board names an active vehicle filter even when every departure passes it.

## [0.117.11] - 2026-12-29

### Changed

- Feedback and crash reports have a size limit; long crash details are shortened.
- My trip notifications have a daily limit of new trips per network, as disruption notifications do.
- My trip and disruption pushes share one endpoint handler, one Durable Object base and one daily quota (`PushQuota`, migration `v3` of the ride-push Worker).

## [0.117.10] - 2026-12-29

### Changed

- Service alerts and stop notices are downloaded again only when they change, about 24 KB less per refresh in Prague.

## [0.117.9] - 2026-12-29

### Changed

- Live positions download less on every refresh, about a fifth less in Brno.

## [0.117.8] - 2026-12-29

### Changed

- Station floor plans and platform outlines are kept by the service worker, so they are downloaded again only when new ones are published.

## [0.117.7] - 2026-12-28

### Changed

- Neighbouring networks' stops are downloaded only once the map shows one the selected city lacks or the search opens, about 300 KB less at a launch in Prague.

## [0.117.6] - 2026-12-28

### Changed

- The Content-Security-Policy is enforced instead of report-only, so the browser blocks scripts and connections the app does not use.

## [0.117.4] - 2026-12-28

### Changed

- The first launch downloads about 620 KB less: images only link previews and the Android home screen use no longer install with the app, and the map's label font comes compressed.

## [0.117.3] - 2026-12-28

### Changed

- The app and the server check for new timetable data at most every 3 minutes instead of every minute.
- Departures, trips and route lines are read from a new compact data format, so opening a trip or a board downloads several times less.

## [0.117.2] - 2026-12-28

### Fixed

- Brno no longer shows offline when many of its vehicles wait for a later trip, as on holidays.

## [0.117.1] - 2026-12-26

### Changed

- Statistics and alerts name the network shown under their title and pick another there, with its count of vehicles or alerts.
- The vehicle list searches lines and vehicle numbers at once, with the vehicle type under a filter button.
- A trip two networks list shows as one, with the stops, zones, transfers, live delay and vehicle details of both, instead of a button to the other network.
- A vehicle two networks report is drawn once even when one's position is minutes old, and its panel finds the other network's trip by the timetable.
- A trip's stop list shows each stop's zones under its name, in rows of one height.
- A board networks share picks its network from one filter button.
- Menus and tooltips stand out from the panel they open over.
- Statistics "on screen" count only the vehicles in the visible map, also zoomed far out, where they counted whole networks.
- Opening or switching a city downloads about a third less map data, so the streets show sooner.
- System status lists every network the map shows and whether its data is live.
- Alerts and statistics no longer offer a network the map shows only an edge of.
- Searching for a line two networks run names them both, as the filter shows both.
- What the map shows (layers, vehicle and stop filters) has its own panel beside the map, the same in every region, and stops filter by any vehicle type, and platforms and station interiors can be hidden; settings keep only what applies to the whole app and on a phone open from the bottom of the home sheet.

## [0.117.0] - 2026-12-26

### Added

- Search finds lines and vehicles of the neighbouring networks on the map, each named with its network.
- The alerts list switches to the alerts of a neighbouring network in view.

### Changed

- A neighbouring network with no vehicle near the view is refreshed every 30 s instead of 10 s, saving up to half of the live data.
- Statistics "on screen" count every vehicle on the map, the neighbouring networks' too.
- Opening another region's full-screen board no longer changes the selected region.

## [0.116.3] - 2026-12-26

### Fixed

- A station's floor plan no longer swaps for a neighbouring one, or drops back to floor 0, on a small move of the map; each station remembers its picked floor.

## [0.116.2] - 2026-12-25

### Changed

- DÚK vehicles show a direction arrow only where Portabo sends one; the estimated arrows were often wrong.
- DÚK, Jihlava and Brno timetables by hour come in one `stop_times/` format with one reader shared by the app and the server.

## [0.116.1] - 2026-12-25

### Changed

- Addresses and places are searched across Czechia and Slovakia whichever region is selected, those near the middle of the map first; the search gets that instead of the user's location.
- Picking a place moves the region to its network once the map is there.
- Which lines two networks share comes from departs-data (buses by their national number, trains by name) instead of being worked out from the board.

### Fixed

- A line both networks run at a stop shows once, under both networks' names, also while only one of them lists its next trip (R18 at Praha hl. n.).
- DÚK trains the live board names otherwise than the timetable (U57 for S57, U32 for S32) open their trip and show under the line PID runs too.
- Platforms and station plans are no longer drawn over the stops, vehicles and their names after the map loads or changes its style.

## [0.116.0] - 2026-12-25

### Changed

- Stops two networks share are paired by the national stop register in departs-data instead of by distance in the app.
- A board two networks share names the networks running each line under its number, and a line both run shows once.
- Opening another network's stop or trip no longer switches the region: the map, favourites and alerts stay where you are, and closing it returns there.
- Trips of every network show in the bar above the map, not only the selected region's.

### Fixed

- A station two networks place metres apart (Praha-Vršovice, Praha hl. n., Brno hl. n.) shows once on the map and opens one board with both networks' departures.
- PID and DÚK departures on a shared board are listed under one platform, and a trip whose networks name different destinations shows once.
- A shared board keeps the neighbouring network's departures when the map moves away from the stop.

## [0.115.9] - 2026-12-25

### Fixed

- The city picker's drawings are sharp in Safari and on iPhone.

## [0.115.8] - 2026-12-25

### Changed

- Prague, Brno, Prešov, Zlín and Jihlava are drawn after their real landmarks in the city picker.

### Fixed

- The city picker's drawings appear together with the dialog instead of loading after it opens.

## [0.115.7] - 2026-12-25

### Fixed

- Brno vehicles waiting for a later trip no longer show an unrelated line, such as a bus as a train: once the timetable export the KORDIS feed uses is clear, its trip ids are read in that export alone.
- Brno vehicles on trips running past midnight stay on the map when the KORDIS feed lags behind the timetable.
- Brno shows its live vehicles as unavailable more reliably when the KORDIS feed is on a timetable export the static data lacks.

## [0.115.6] - 2026-12-24

### Changed

- My trip always offers "I'm on board", even when the live data doesn't show the vehicle running yet.
- The card of a trip ridden to its end shows the arrival time at the last stop.

## [0.115.5] - 2026-12-24

### Fixed

- My trip opened from a vehicle on the map, in search or in the fleet list no longer boards at a stop the trip was opened from earlier.

### Changed

- My trip counts down to the departure at the boarding stop, not beside the destination.

## [0.115.4] - 2026-12-23

### Changed

- A trip missing from the timetable says so, and draws the unknown part of its route as a dotted line.

## [0.115.3] - 2026-12-22

### Changed

- My trip uses shorter, clearer texts, and says only that it is too late when a departure reminder can no longer be set.

## [0.115.2] - 2026-12-22

### Fixed

- Stops no longer turn into blank grey squares after a city's timetable changes its line ids: every static file now follows the published data build.

## [0.115.1] - 2026-12-22

### Changed

- In the My trip dialog, being already on board is its own action instead of an entry in the list of stops.

## [0.115.0] - 2026-12-22

### Added

- Zlínský kraj (IDZK) lists the exclusions its live alerts leave out, such as rail closures, read from the network's RSS.

### Fixed

- Opening the app in another city switches to it even when the location arrives before the cities' coverage.

## [0.114.0] - 2026-12-22

### Changed

- The My trip dialog lists the last stop once and shows each stop, time and alert in one place.
- Times, tracks, networks and vehicle numbers have their own place in a row instead of being strung together with dots.

## [0.113.0] - 2026-12-21

### Changed

- The app follows the system's light or dark theme until one is picked in settings.
- Focus rings, delay colours and secondary texts have enough contrast in light mode.
- A trip or stop that does not exist says so in its heading and offers the way back to the map.
- A trip opened from a departure can pin its line from the toolbar.
- Holding a departure row opens its menu.
- The app asks for location only after a tap on a locate button, not after the welcome screen.
- Escape on an opened trip or stop steps back instead of closing everything.
- Option pickers (theme, language, filters) are radio groups for screen readers, and an address with an unknown city says so.
- The feedback form says what is missing when sent too early, and a cleared search history can be restored.
- Recent searches can be cleared from the desktop search too.

### Fixed

- Settings switches are one named control each for keyboards and screen readers.
- Keyboard focus follows into an opened trip and back to its departure, stays out of the closed phone search, and raises the sheet to rows below it.
- Screen readers hear a ride's stop and arrival, lost live data and searches with no results.
- The light map no longer draws its roads over the network lines.
- Safari's bars follow the light theme instead of staying black, and a long stop name wraps to a second line.
- The menu on a later departure takes that departure, not the direction's next one.
- A link to `/prague` opens Prague for everyone, not the city last viewed or the viewer's country's first.
- Entrances respect reduced motion, and settings titles and the phone's search row fit larger text.

## [0.112.1] - 2026-12-21

### Fixed

- An ended trip no longer shows the live-position warning next to the trip-ended notice.

## [0.112.0] - 2026-12-21

### Added

- When a city's timetable build fails, the status pill says the timetables are missing and the status modal shows why and since when, with the build's own detail.

## [0.111.2] - 2026-12-20

### Changed

- The app loads only the user's language and a lighter form validator, cutting about 30 kB (gzip) from the first load.
- The feedback form and its endpoint validate against one shared schema.
- The ride watch writes two storage keys per alarm instead of six, easing the Durable Object write quota.

## [0.111.1] - 2026-12-20

### Changed

- Jihlava is hidden from the city lists (still reachable by URL and `?beta=jihlava`): the city's server answers only Czech IPs, so live vehicles fail outside Prague's Cloudflare edge.

## [0.111.0] - 2026-12-19

### Changed

- The trip timeline tells a vehicle standing at a stop, with a ripple, from one on its way to the next, drawn on the line between them, and glides it along as it moves.

## [0.110.8] - 2026-12-19

### Changed

- Prague boards read their held connections and through-running from one station file, as the other cities do, instead of up to 32 files per board.

## [0.110.7] - 2026-12-19

### Fixed

- The live status pill on the map stays solid on hover instead of turning see-through.

## [0.110.7] - 2026-12-19

### Changed

- GTFS-RT trip updates decode a trip's stop delays only when they are read, so a Zlín fleet build skips most of the feed.

## [0.110.6] - 2026-12-19

### Changed

- The API worker routes requests itself instead of through the Pages Functions template, which compiled a path matcher per route on every request.

## [0.110.5] - 2026-12-19

### Changed

- The API ships as a minified Pages `_worker.js` built from `functions/`, so every fresh isolate compiles less than half the code.

## [0.110.4] - 2026-12-19

### Changed

- Crawlers are kept off `/api/`: rendering stop pages for search made Googlebot the largest consumer of departure-board CPU.

## [0.110.3] - 2026-12-19

### Removed

- `/api/{city}/vehicles` no longer takes `bounds`, `routeType` or `routeShortName`: it always answers the whole fleet, which the app filters itself.

## [0.110.2] - 2026-12-19

### Fixed

- MCP departures in Brno, Prešov and Ústecký kraj name their platform, Prague connections give times past midnight as `00:30` in the API and MCP alike and an unknown trip reads as not found.
- A timetable-only trip outside Prague no longer reports its timetable as expected times, and an unknown delay, vehicle or run number reads as unknown rather than `0` or an empty string.

## [0.110.1] - 2026-12-19

### Fixed

- Brno shows its live vehicles as unavailable when the KORDIS feed has moved to a timetable export the static data lacks, instead of putting them on unrelated trips.

## [0.110.0] - 2026-12-19

### Fixed

- Each poll fetches the fleet of every network reaching into the view, so their vehicles show between their stops too and at every zoom.
- Vehicles jump instead of sliding when zoomed out or over a thousand are shown, and zoomed out over all of Czechia they are hidden and not polled, so the map stays light on a phone.
- Vehicles are fetched once per refresh interval, no longer again each time the page regains focus, so the live countdown no longer sits at 0s.

## [0.109.5] - 2026-12-18

### Fixed

- Prague boards of several stops show held connections and through-running again, instead of losing them past the Worker's subrequest limit.

## [0.109.4] - 2026-12-18

### Fixed

- A vehicle not matched to any timetable trip no longer offers "I'm taking this trip".

## [0.109.3] - 2026-12-18

### Fixed

- A Zlín stop link or favourite keeps opening its stop when the timetable merges its city-line station into the regional one.
- Stops are downloaded again as soon as a new data build is published, not a day later.

## [0.109.2] - 2026-12-16

### Fixed

- Zlín city-bus and trolleybus trips open again: their new trip ids contain `/`, which the API stripped.

## [0.109.0] - 2026-12-14

### Added

- A vehicle with no known model offers a feedback report already filled in with its ID, line and operator, so riders can report it.

## [0.108.3] - 2026-12-14

### Changed

- Brno route shapes are drawn on OpenStreetMap, trolleybuses and lines into Slovakia and Austria included.

## [0.108.2] - 2026-12-14

### Fixed

- Brno (IDS JMK) vehicles are no longer shown on an unrelated running trip that one of their recycled feed ids happens to name, whether they wait hours or minutes before their own.

## [0.108.1] - 2026-12-14

### Fixed

- Ústecký kraj (DÚK) trains are matched to the timetable and named by their line again after Portabo stopped sending train references.

## [0.108.0] - 2026-12-13

### Changed

- Buses are the same blue in every network outside Prague; DÚK trams match Brno's and DÚK and Jihlava trolleybuses match Prešov's.
- Softer stop haze and vehicle outlines on the map.

## [0.107.0] - 2026-12-12

### Added

- Jihlava closures and diversions from the city's transit map, shown as alerts and on the map.
- Jihlava vehicles waiting for their next trip are shown on the map with that trip.

## [0.106.1] - 2026-12-12

### Fixed

- The MCP server's tool descriptions name every supported city, not only Prague, Brno and Prešov.
- A Jihlava vehicle waiting at a terminus for its next trip shows that trip instead of being off-route.

## [0.106.0] - 2026-12-12

### Added

- Jihlava (beta): city transit timetables from the national JDF export, with live trolleybus and bus positions from the city's open data.

### Fixed

- The selected vehicle no longer jumps back to an older position when its trip opens.

## [0.105.2] - 2026-12-12

### Fixed

- The map no longer crashes on iPhone when Safari drops a stop badge canvas under memory pressure.

## [0.105.1] - 2026-12-12

### Changed

- Nearby cards set the second departure time one size smaller, leaving headsigns more room.

## [0.105.0] - 2026-12-11

### Added

- The vehicle panel opens the same trip in the neighbouring network, for that network's zones, destination and fleet data, whether reached from the map or from a board both networks share.
- Ústecký kraj (DÚK) route shapes drawn on OpenStreetMap.
- Ústecký kraj's trolleybus wires and the Most–Litvínov tram drawn on the map at all times.
- The live status says "Partly live" when a DÚK source (Ústí city transport, regional lines) sends no live data, and names it.

### Fixed

- A neighbouring network's vehicle the selected network also shows is drawn once, even with lagging positions or differing delays.
- A vehicle detail that fails to load stays open with its error and a retry instead of closing with "vehicle not found".
- DÚK boards show Portabo's live departures only, each once, at Portabo's platforms or the MHD platform.

## [0.104.9] - 2026-12-11

### Changed

- Nearby cards show the live mark before each next departure, like other rows, with times and headsigns set closer and one size smaller.

## [0.104.8] - 2026-12-11

### Fixed

- A sideways swipe on a home card's departure row moves the cards instead of pressing the row, and a press shows only once a touch holds still.

## [0.104.7] - 2026-12-11

### Changed

- On a narrow phone, nearby cards show one departure per direction, leaving the headsign more room.

## [0.104.6] - 2026-12-10

### Changed

- Home cards swipe with the phone's own scrolling, so they snap quickly, and nearby stops with nothing due are left out.

## [0.104.5] - 2026-12-09

### Changed

- A stop's distance looks the same everywhere and in its short form (walking minutes, then metres or kilometres), so longer stop names fit.
- "At the stop" reaches 40 m, and up to 60 m when the location fix is less accurate.
- Pinned lines gather under their stop's header, like pinned stops, each stop a small board of just those lines.
- Favourites drop their stars: "Edit" (formerly "Reorder") both reorders and unpins, and undoing an unpin puts the favourite back in its place.
- Editing pinned lines keeps them grouped by stop: a stop's handle moves its lines together, a line's moves it within its stop.
- The favourites tabs always show, each with its own empty state, and the panel opens on a tab that has pins.
- The home sheet shows favourites and nearby stops as cards to swipe through: a favourite's next two departures, or a nearby stop's directions one line each with the walk there.
- "Edit home" at the bottom of the home sheet hides and reorders its sections: disruptions, favourites, nearby and network.

## [0.104.4] - 2026-12-09

### Fixed

- Brno: a vehicle that has just finished its trip keeps showing that trip's line instead of an unrelated one an old recycled trip id named.

## [0.104.3] - 2026-12-09

### Fixed

- Brno: a vehicle waiting at a terminus for its next trip is no longer shown on an unrelated line that a recycled trip id of an older timetable export happened to name.

## [0.104.2] - 2026-12-06

### Fixed

- Transfers on a trip now weigh both trips' live delays and say whether the onward trip waits for you or may not; past stops and timetable-only trips show them by the timetable alone.

## [0.104.1] - 2026-12-06

### Changed

- The next departure marked as My trip no longer gets a green row background on the board; its My trip chip marks it.

## [0.104.0] - 2026-12-06

### Changed

- New typeface: Allo replaces Geist in the app and Montserrat in map labels, crisp like the text with half-round headings, and clocks and countdowns whose tabular figures never shift as they tick; the font now installs with the app for offline use.

## [0.103.3] - 2026-12-06

### Changed

- Dependencies: i18next 27, react-i18next 18, vite-plugin-pwa 2 with its assets generator 2, newer wrangler and Workers types.

## [0.103.2] - 2026-12-05

### Changed

- Static data is read only from versioned builds; the unversioned layout data was published in before is no longer read.

## [0.103.1] - 2026-12-05

### Fixed

- A trip whose vehicle sends no position (IDZK trains) shows its reported delay in its detail, My trips and alerts too, instead of the timetable that called it ended while it still ran.

## [0.103.0] - 2026-12-05

### Changed

- Zoomed out, stops are drawn as a soft haze in each network's colour with every station a faint point of light that grows into its badge, instead of clustered glows.

### Fixed

- The map no longer freezes when zoomed out to a whole continent.

## [0.102.0] - 2026-12-04

### Changed

- Static data is read from versioned builds named by each network's `current.json`, so a timetable publish reaches the app within a minute and never mixes files of two builds.

### Fixed

- A trip's detail no longer shows the times of an older timetable's trip with the same id after a Brno timetable update.

## [0.101.0] - 2026-12-04

### Added

- Zlínský kraj (IDZK) as a beta city in the city switcher: timetables, live vehicle positions, delays and cancellations from GTFS-RT TripUpdates, and service alerts from the IDZK open data hub, and Zlín trolleybus and bus models from a fleet register.
- A stop shared with a neighbouring network shows both networks' departures on one board, a trip both list shown once, with a chip to show one network only, each departure under the platform both networks' stops share on the spot.
- Search also finds the stops and places of the neighbouring networks in view, each stop named with its network and opening there.

### Fixed

- A neighbouring network's station that shares a platform with the selected network's is no longer labelled twice on the map, whatever each network calls it.
- Lines sharing a number across a network's towns (IDZK's town lines) show their own colour on the board and the map, joined by GTFS route id.
- A neighbouring network's stops and vehicles also show zoomed out, like the selected network's.
- Trains whose feed names no vehicle (IDZK) open their trip when tapped on the map.
- Long headsigns without spaces (`Morkovice-Slížany,Morkovice,žel.st.`) wrap instead of running into the countdown.
- A stop no longer shows an empty board for hours after its platform was once requested without its station.
- IDZK trains the feed gives no colour wear the train colour, not the bus colour.
- Alerts caused by construction or maintenance are listed as exclusions, not incidents.

### Changed

- Each network's mode colours (stop badges, network lines) come from its published data, the same ones its uncoloured lines take.
- The city switcher names each city's transport network under it.
- On a shared board each network's line of one number has its own chip and filters alone.
- Moving the map into another network's area switches to it without a notice, as one seamless map.

## [0.100.10] - 2026-12-04

### Fixed

- In Brno the departure board again shows the trend arrow and the +/− change when a vehicle's delay changes.

## [0.100.9] - 2026-12-03

### Fixed

- On Android the mobile sheet no longer drops back to its old height for a moment when a drag up is released.

## [0.100.8] - 2026-11-28

### Changed

- Code snippets, crash stacks and the admin's JSON (Feed Explorer, feedback diagnostics) use shadcn's code block, with copy buttons.
- The vehicle timeline shows stops reached early in blue, like the rest of the app.

### Fixed

- A shared stop lists its next departures instead of ones that already left, all reading "now".

## [0.100.7] - 2026-11-28

### Fixed

- Opening a platform's board zooms the map in until its platforms are drawn.

## [0.100.6] - 2026-11-28

### Fixed

- On phones, My trip rises to full height when a stop list is opened, scrolls, and keeps its Save button on screen.

## [0.100.5] - 2026-11-28

### Fixed

- Hourly vehicle schedules are dropped from the edge cache with the other static data when its generation is bumped.

## [0.100.4] - 2026-11-27

### Fixed

- Ústecký kraj city buses stay on the map through Portabo's few-minute outages of their source.

## [0.100.3] - 2026-11-27

### Fixed

- The full-screen board's line badges keep the app's corner shape instead of turning into pills.

## [0.100.2] - 2026-11-26

### Fixed

- Ústecký kraj vehicles no longer vanish from the map when Portabo briefly lists only part of its fleet.

## [0.100.1] - 2026-11-26

### Fixed

- A line new in the static data shows its name and type in vehicle detail at once, not a day later.

## [0.100.0] - 2026-11-26

### Changed

- Ústecký kraj trains are ordinary timetable trips: their departures stay on boards when Portabo is down, and their detail shows zones and links to each station.

## [0.99.1] - 2026-11-26

### Fixed

- A metro exit that is also the step-free way out keeps its wheelchair mark instead of losing it.

## [0.99.0] - 2026-11-26

### Added

- My trip shows which Prague metro car rides nearest to each way out at the exit stop, and the one avoiding stairs.

## [0.98.0] - 2026-11-25

### Added

- Station floor plans from OpenStreetMap appear when zoomed in close, with a switcher between floors.
- Tram and train platforms are drawn on the map when zoomed in close.

## [0.97.8] - 2026-11-24

### Changed

- Segmented switches and filter chips are built on shared Tabs and Toggle components, so they can be reached and changed with the keyboard.
- Notices, error screens, code blocks, tap-to-explain hints and list rows reuse the shared components, so they look and respond the same everywhere.

### Fixed

- The locate and compass buttons on the map no longer turn see-through when hovered or pressed, like the other map buttons.

## [0.97.7] - 2026-11-24

### Changed

- A fork sets its hosts, contact and VAPID public key in one file, `shared/site.ts`, read by the app, the Functions and the ride-push Worker.
- `npm run vapid` creates the ride-push keys; the Worker now needs only `VAPID_PRIVATE_KEY`.
- The self-hosting docs are regrouped, with the zone settings on their own Edge settings page.

## [0.97.6] - 2026-11-24

### Changed

- The admin pages use the app's own lists, controls and cards, on phones as on desktop.

## [0.97.5] - 2026-11-23

### Changed

- Phone search results mark favourite stops with a star, as on desktop.
- Desktop panels show their favourite, share and menu in the same floating toolbar as the phone, leaving the title row to the name.

### Fixed

- The vehicle hero keeps room for its vehicle details while they load, so the card no longer jumps when they arrive.
- Scrolled lists fade out visibly at their top edge again, and the light edge along dark surfaces is quieter.

## [0.97.4] - 2026-11-22

### Changed

- Lists in sheets, panels and dialogs fade out at the edge they scroll past instead of being cut off.
- The delay filter gets an "All" chip and dots in the map's delay colours, like the other filters.
- Desktop search shows "No results" and orders and labels its sections like the phone's.
- A stop board's favourite and menu buttons sit in the desktop panel's title row, as on other panels.
- The folded phone toolbar's menu offers the favourite and share buttons it hides.
- Separators, section headings, chevrons, close buttons, dialog sizes and loading skeletons look the same on every screen.
- Decorative spins, glows, hover zooms and the current stop's ping are gone; locating only tints the button while it waits.

### Fixed

- The map runs smoothly again: the sheet, panels and controls over it are solid instead of blurring the map behind them on every frame.
- Content scrolling under the mobile sheet header is no longer clipped into rounded corners.
- The last result of the desktop search can be scrolled into view.

## [0.97.3] - 2026-11-22

### Changed

- The vehicle hero gives the model its own line and lists fleet number or licence plate and run in one consistent line below the operator.
- Desktop modals blur the map behind them more strongly again.
- Brno and other GTFS vehicles assigned to a trip hours ahead show as waiting for it instead of running far early.

## [0.97.2] - 2026-11-15

### Changed

- The trip hero's headsign leads with a larger size, its vehicle facts read as secondary, and small caps labels and status pills are easier to read.
- Taking a trip shows no "Trip saved" toast; the ride bar confirms it.
- Secondary actions (copy, follow a shared trip, next trip) share one neutral button style; mint marks only on-states.
- The live status pill no longer switches to "Filtered"; the settings button's badge alone marks active map filters.

### Fixed

- The filter badge on the phone sheet's settings button keeps its small size.
- On a touch tablet the panel's edge has a finger-sized grabber for resizing it.
- My trip on a phone opens in one move instead of folding into the search capsule and back.
- The phone sheet's grabber steps to the neighbouring height, and a row swipe no longer leaves the sheet stuck mid-drag.
- The map stars exactly the stop pinned, as its board's star does, not every platform of a pinned station.
- Loading placeholders match the board, trip and favourites they stand in for, so content no longer jumps when it loads.
- A trip without a run number (trains) no longer shows a stray dot before its vehicle id.
- Stats show zero delays in neutral colours, and A/C and wheelchair filters use the app's selected colour.

## [0.97.1] - 2026-11-06

### Changed

- My trip on phones opens as tall as its content, titled My trip, with the trip under the title and one prominent action.
- The selected option of a segmented control is mint in light mode too.
- Switches that are off stay visible on light glass.
- In dark mode the panel, sheet, search bar and map controls share one glass tint, differing only in opacity.
- The backdrop behind a modal only dims and lightly blurs the map, so the modal's glass shows it through.
- Cards, fields and fills in dark mode take the glass's blue tint instead of a flat grey.
- Search fields match the text around them, and a trip notice's title is no longer in small caps.
- The selected city is marked by its check, skyline and outline instead of a green fill.
- My trip offers Show trip only from a board, not on the trip already open, where it would only close the sheet.
- Points of sale use the app's shared rows and hero, and status colours (on time, early, late) come from one set of tokens across the app.
- A swiped departure row no longer shows the press fill, whose corners clashed with the action block.
- Vehicle-type filters look the same in settings, stats and the vehicle list: All first, each type with its icon.
- Search fields, incident counts and empty states are one shared element each, alike in search, alerts, stats and the board.
- The disruption push switch lives in Settings only; the alerts view is a plain list.
- Settings drop the descriptions that only repeated a row's title.
- The appearance switch shows a sun, moon and both for Light, Dark and System.
- Every link that opens a new window shows the same ↗ arrow: in settings, system status, alerts, licences and the board menu.
- Safari's bars take the sheet's colour in the app's light or dark theme instead of black, and the sheet no longer shows a mint focus outline after a card closes.
- Favourites on the home sheet are a list instead of cards: a pinned line shows where it goes, from where and its next two departures; a pinned stop its next three; the first five, with the heading opening all of them.
- Notices on a board read like disruptions in the alerts list: the same text size, with their dates as a plain calendar line instead of a pill.
- The vehicle part of a trip's hero leads with the vehicle type, then the operator and one line of its number, run and id, so long names fit.
- Less battery use: the selected vehicle's ring pulses briefly instead of redrawing the map every frame, the glass blurs less, near-opaque surfaces skip the blur, and Now on a departure blinks three times instead of forever.
- Settings toggles read as actions (Zobrazit názvy zastávek, Barvit vozidla podle zpoždění), and their filters are titled by what they filter.
- Network stats list vehicle types, busiest lines and fleet amenities as rows, with the total delay under punctuality.
- Feedback has one send button, and a disabled primary button turns grey instead of faded mint.

### Fixed

- The filter badge on the phone sheet's settings button keeps its small size.

- My trip on phones no longer opens as an empty sheet while it loads.
- A disruption push opens the alerts scrolled to its alert, even before the alerts have loaded.
- A window narrowed to a phone's width (iPad Split View) opens settings and alerts once, as the sheet's card, not also as a dialog.
- Switching disruption push off while it is still turning on keeps it off.
- The daily sweep of disruption subscriptions reads them page by page, so a full city no longer runs out of memory.

- Keyboard focus shows the same ring on every tappable badge, row and card.

## [0.97.0] - 2026-11-01

### Changed

- All screens share one type scale, one list row with one hover, section titles and info pills.
- A higher-contrast dark palette, solid mint for selected segments and chips, and clearer glass in light mode.
- Taking a trip opens at half height on phones, and its alert times use the app's filter chips.
- The trip timeline follows the line's colour, and alerts show their count and mode icon in section headings.

### Fixed

- The filter badge on the phone sheet's settings button keeps its small size.

- Alert section headings no longer overlap at the end of the list, and filter labels no longer jump when picked.
- Recent line filters show their badges in the colours of their own city.

## [0.96.0] - 2026-10-31

### Changed

- New iOS-style foundations: three glass materials, one corner system, softer separators and borderless cards, capsule buttons, larger switches and segmented controls.
- Settings, alerts, favourites, search and trip details follow the new design, with sliding segmented controls; on phones My trip replaces the sheet's content instead of opening a second sheet.
- Increased contrast and reduced transparency drop the glass for solid surfaces, and small controls have larger touch targets.
- Swiping a departure reveals a labelled action block that turns solid once letting go runs it.
- Departure boards are a flat list with a larger title and a `My trip` mark on taken trips, and on phones favourite, share and more moved to a glass toolbar that folds while scrolling.
- The phone's home sheet has grouped favourites, nearby stops and network links, and its favourites title opens the full list.
- On phones the sheet floats as a glass capsule at its lowest height and morphs into the full-width sheet as it rises; its middle height is now 62% of the screen.

### Fixed

- The filter badge on the phone sheet's settings button keeps its small size.

- Text on mint surfaces is dark, as white on mint was unreadable.

## [0.95.0] - 2026-10-30

### Added

- Push notifications of a new disruption on the lines you pinned (Prague, Brno), with their count on the installed app's icon; turned on in Settings or the alerts view, and a tap opens that disruption.

### Fixed

- The filter badge on the phone sheet's settings button keeps its small size.

- The alerts badge and the home sheet no longer count upcoming incidents or incidents left open-ended for over a week.

## [0.94.2] - 2026-11-07

### Fixed

- The filter badge on the phone sheet's settings button keeps its small size.

- Brno vehicles match their trips again when the KORDIS realtime feed lags more than one timetable export behind.

## [0.94.1] - 2026-11-04

### Fixed

- The filter badge on the phone sheet's settings button keeps its small size.

- On tablets, the installed app keeps the search bar, map controls and detail panel below the blurred status bar.

## [0.94.0] - 2026-10-29

### Added

- A vehicle's number in its detail links to the vehicle on seznam-autobusu.cz by plate, or by fleet number within its carrier (in Prague, among Czech carriers).

## [0.93.0] - 2026-10-29

### Changed

- Zoomed out, stops are soft glows sized by how many stops they hold, morphing into their badges as the map zooms in.

### Fixed

- The filter badge on the phone sheet's settings button keeps its small size.

- Station boards with long direction names no longer overflow the desktop panel.

## [0.92.0] - 2026-10-29

### Added

- Brno: closures and moved stops appear on the map as diamond markers that open the alert, with a toggle in settings.

## [0.91.0] - 2026-10-28

### Added

- The desktop detail panel can be dragged wider or narrower (double-click restores the default), and a wide panel lays a station's platforms out in two columns.

### Fixed

- The filter badge on the phone sheet's settings button keeps its small size.

- The desktop detail panel's default width now grows with the screen instead of staying capped at 384 px.
- The desktop search box, live pill and ride bars slide together as one when the panel opens or closes.

## [0.90.0] - 2026-10-27

### Fixed

- The filter badge on the phone sheet's settings button keeps its small size.

- Map tiles, fonts and sprites are cached offline again after CARTO moved them under a versioned path.
- A Prague vehicle sent without a position is left off the map instead of reaching code that assumes one.
- Prague exclusions no longer risk showing a line under another line's badge when a name matches a route id (train L4 vs tram 4).

### Changed

- Alerts send affected lines as a plain `lines` array of route ids instead of `line_metadata` objects.
- City location, time zone and features are declared once in `shared/cities.ts` for both the app and the server.
- Zoomed out, vehicles shrink to small coloured dots without line numbers instead of disappearing.

## [0.89.0] - 2026-10-26

### Fixed

- The filter badge on the phone sheet's settings button keeps its small size.

- The welcome screen is more compact and fits low screens such as foldables and phones on their side, with the start button always visible.

### Changed

- Night lines come from departs-data's route flag (PID's own `is_night`, `N` lines in Brno and Prešov) instead of name rules in the app.
- MCP departure tools accept a bare platform id and ask for it with its station.

### Removed

- The Worker's `stop_index/` and `parent_child_map.json` fallback for platforms requested without their station (app versions before 0.87.2).
- Favourite stops saved before pins carried their city, and the map camera in old `?lat=&lng=&z=` links.
- The unscoped `/api/departures`, `/api/vehicles`, `/api/alerts` and similar redirects to Prague's API.

## [0.88.0] - 2026-10-25

### Added

- My trip: take a departure (its bell, a swipe right or the right-click menu) with where you board and/or get off; up to three trips, shown as bars over the map and a card on the trip.
- An alert before your trip leaves your stop, with your walk to the stop as one of the lead times.
- Share a whole trip, boarding stop included; a shared trip is followed from boarding to arrival.
- A stop's board says when the air-conditioned or wheelchair filter hides departures, with a button to show them all.
- Feedback diagnostics include the active vehicle and line filters.

### Changed

- Trip alerts are watched by one server watch per trip, so a trip saved before its vehicle runs still gets live alerts.
- A Prague trip opened without its vehicle shows live position and delay once a vehicle runs it, as in the other cities.
- The app and the server decide a trip's boarding and exit moments by the same rules, so the countdown and the pushed alerts agree.

### Fixed

- The filter badge on the phone sheet's settings button keeps its small size.

- Map stop labels load their font from the app itself, so the basemap provider can no longer change how they look; the common glyphs install with the app and the rest are cached once used.
- The live fleet is fetched once per refresh, not once per screen that shows it.

## [0.87.6] - 2026-10-24

### Changed

- The mobile home sheet refreshes its favourite and nearby departures only every two minutes while lowered, and at once when pulled up.
- Favourite and nearby departures download only the next few departures of each line, cutting their data use.
- Nearby stops on the home sheet update only after the user has moved about 50 m, instead of on every location fix.
- The app downloads less: page metadata uses React's own support instead of `react-helmet-async`, and `date-fns`, `geojson` and the Fira Code font are dropped.

## [0.87.5] - 2026-10-24

### Changed

- Route shapes of opened trips are kept on the device for a few hours instead of downloaded again on every launch.

## [0.87.4] - 2026-10-24

### Changed

- The map's always-visible network lines are kept on the device instead of downloaded on every launch.

## [0.87.3] - 2026-10-23

### Fixed

- The filter badge on the phone sheet's settings button keeps its small size.

- Brno vehicles no longer show trips from the wrong time after a daily timetable update.

## [0.87.2] - 2026-10-20

### Changed

- Route types come from departs-data as the app's own vehicle types; the app no longer reads GTFS route type codes.
- Nearby stops list each station once, at its nearest platform.
- Recent searches show a stop's current name, platform and lines from the stop list, and store only its id and name.
- MCP stop tools mark a station with `is_station` instead of `is_centroid`.
- Departures are asked for the same way in every city, a station and the platforms shown (`U1146:U1146Z22`); the Worker reads them without its stop index.

### Fixed

- The filter badge on the phone sheet's settings button keeps its small size.

- Tapping an arrival-only terminus in a vehicle's timeline opens its station's board.
- Prague station boards show the full two hours: each platform is asked from Golemio on its own, since it caps every stop group at 24 departures (a big station like Letňany showed only its next quarter hour).
- Favourite stops belong to the city they were pinned in: another network's stop with the same id is no longer starred or listed, and the limit counts only the current city's pins.

## [0.87.1] - 2026-10-19

### Changed

- Every stop opens under one id: links and favourites saved under an alias or an older PID id open their stop and redirect to its own id.
- MCP tools resolve a stop name to its station from departs-data's stop index, and answer with the station ids the app and departures use.

### Fixed

- The filter badge on the phone sheet's settings button keeps its small size.

- A stop pinned under an alias shows as pinned, and unpinning it no longer leaves a duplicate behind.
- The full-screen board of a platform section shows its name, platform and notices.

### Removed

- The legacy `/stops` and `/api/<city>/stops` redirects to `map-stops.json`, which departs-data no longer publishes.

## [0.87.0] - 2026-10-19

### Added

- Brno alerts show validity dates and upcoming closures from IDS JMK's open-data diversions; the GTFS-RT feed stays the source for what runs now.
- Upcoming alerts say when they start ("Začíná so 24. 10. 7:20") instead of a Planned badge.
- The map's live pill and the vehicle detail use the departure board's live signal mark instead of glowing dots; the active-filter marker is a funnel badge.

## [0.86.0] - 2026-10-18

### Added

- Stations on the map as one badge of their modes, and station boards split into platform sections, each opening a board of its platforms.
- Stop badges leave out night lines outside night hours.
- Trolleybuses have their own icon (a bus under trolley poles) in filters, alerts and stop lists, as on the map badges.
- The city's network is drawn on the map at all times (Prague's metro lines, Brno's trams, Prešov's trolleybuses), dimmed while a trip's route is shown; a setting hides it.

### Changed

- Stops load from the new `stops.json`, so every city's stations come from the data instead of being grouped in the app.
- The departures API reads a comma-joined `stopId` as one stop made of several platforms in every city, not only Prague.
- Prague boards list a few more departures (24), so a station board fills its platform sections; GTFS city boards list up to 120 instead of 150.

### Fixed

- The filter badge on the phone sheet's settings button keeps its small size.

- An ended trip's timeline shows its whole run as past, without a current or next stop.

## [0.85.0] - 2026-10-14

### Added

- Brno shows delays the app estimates itself from the timetable and live positions wherever the KORDIS stream has none (while it connects, or when it is down), on the map, departure boards, vehicle detail and ride bar.

### Fixed

- The filter badge on the phone sheet's settings button keeps its small size.

- Right-clicking a departure board row opens a menu to pin or unpin the line instead of toggling it straight away.
- Longer platform codes such as Brno's "AN 6" widen their badge into a pill instead of wrapping out of the circle.

## [0.84.0] - 2026-10-13

### Added

- Ride mode sends the "get off at the next stop" and arrival alerts as Web Push, so they arrive with the screen locked; a `RideWatch` Durable Object in the separate `departs-ride-push` Worker watches the trip.
- Ride notifications open the ride when tapped and use Declarative Web Push on Safari; on Android they stay until dismissed and show a tram badge.

### Changed

- The privacy policy describes the push address kept for the length of a ride.
- The ride bar sits lower in the installed app, clear of the iOS 27 top blur.
- "You've arrived" shows for 20 seconds and no longer reappears when the app is reopened after getting off.

## [0.83.6] - 2026-10-12

### Fixed

- The filter badge on the phone sheet's settings button keeps its small size.

- Swiping a departure to pin its line no longer drags the mobile sheet up or down.
- The "Show less" button keeps its gap below an opened or hovered later departure.

## [0.83.5] - 2026-10-12

### Changed

- The point-of-sale panel shares the stop board's layout and directions pill, and leads with a card saying whether it is open now, when it closes or opens next, and how to pay.

## [0.83.4] - 2026-10-12

### Changed

- The desktop search box shows an active line filter as line badges, like the phone.

## [0.83.3] - 2026-10-12

### Changed

- Metro departures name their track next to the departure time, as trains do with platforms.
- A line's further directions on a board follow without repeating its badge.
- Pin a line's direction by swiping its board row left, or right-clicking it on a computer, with an undo; pinned rows show a star.

### Fixed

- The filter badge on the phone sheet's settings button keeps its small size.

- Departure board rows keep the badge, pin star, notes and later departures aligned on one grid.
- Viewed and ridden trips are no longer marked with a bright bar along the row's edge.

## [0.83.2] - 2026-10-12

### Changed

- The mobile sheet's lowest height shows only the search row, sitting just above the iPhone home indicator.
- On phones, notifications appear at the top of the screen, clear of the sheet and its search.
- Search results share the home sheet's section headings, icon sizes and text sizes.
- Popovers and the alert list use the app's one glass style and card surface.

### Fixed

- The filter badge on the phone sheet's settings button keeps its small size.

- Swiping home from the installed iPhone app no longer drags the mobile sheet up.
- Vehicles whose line colour is still loading or unknown show the neutral line colour instead of black.
- "Continues as" and connection notes on boards wrap word by word instead of pushing the destination onto its own line.
- The fully open mobile sheet stops below the iPhone status bar again instead of running under it.
- Map controls above the mobile sheet are real glass that blurs the map, like the desktop ones.

## [0.83.1] - 2026-10-12

### Fixed

- The filter badge on the phone sheet's settings button keeps its small size.

- The live indicator sits lower in the installed iPhone app, clear of the blur iOS 27 draws under the status bar.
- Closing a stop or trip returns the mobile sheet to the height the home had before it opened.
- Feedback and AI integration pages close again in the installed iPhone app; their close button no longer sits under the status bar.
- Prešov night trips no longer show hours-off delays and timetables from DPMP's implausible deviations.
- Boards and trip timelines strike through the timetable time from a half-minute delay, matching the delay badge.

## [0.83.0] - 2026-10-12

### Added

- Mobile home sheet with favourites, nearby stops, disruptions and network links; stops, trips, settings and alerts open as cards in the same sheet.
- Full-screen mobile search with favourite and recent shortcuts and results grouped into lines, stops, vehicles, points of sale and places.

### Changed

- On phones the map controls ride on top of the sheet, settings and alerts open in the sheet, feedback opens full-screen, and the city is picked from a globe button beside search.
- The home sheet flags disruptions only when they hit the rider's favourite lines or stops.
- The app opens where the rider is: once they have shared their location, it finds them at launch and after 15 minutes away, switching to the city they are in; otherwise it reopens their last map view. The map position is no longer kept in the URL.
- The departure board is a clean list: each line and direction shows a live to-the-second countdown with a live-data icon, its expected departure time, and later departures as chips; delay changes flash briefly in place of the countdown.
- The favourites panel uses the board's rows: pinned lines as direction rows, pinned stops as a card each, reordered from a Reorder mode.
- Trip stops show the struck timetable time beside the expected one, and the wall board counts down to the second.

### Fixed

- The filter badge on the phone sheet's settings button keeps its small size.

- The installed iPhone app fills the whole screen instead of stopping above the home indicator.

## [0.82.0] - 2026-10-08

### Changed

- Tapping a departure in a favourites card opens that trip; the card header still opens the stop's board.
- Pinned lines in favourites get the departure board's line-coloured header.
- With both lines and stops pinned, the favourites panel splits them into tabs and remembers the last one.
- Favourites can be reordered by dragging a card's handle, or with its arrow keys.

### Fixed

- The filter badge on the phone sheet's settings button keeps its small size.

- Unpinning a favourite stop saved under one of its platform ids now removes it.

## [0.81.0] - 2026-10-08

### Added

- Privacy policy and terms of use pages (`/privacy`, `/terms`), linked from Settings and the feedback form.
- Data sources and licences moved from Settings to their own page (`/licenses`), which also links the bundled libraries' licences.

### Changed

- Feedback and crash reports are deleted automatically after 12 months.

### Removed

- The AI integration promo banner on the map; setup instructions stay in Settings.

## [0.80.2] - 2026-10-07

### Added

- The build ships `THIRD_PARTY_LICENSES.txt` with the licence of every bundled dependency and fails on a dependency outside the allowed licences.

### Changed

- Transit logic moved out of components and hooks into a tested `src/domain/` layer, with unit tests (Vitest) in CI and ESLint-enforced import and layering rules.

### Fixed

- The filter badge on the phone sheet's settings button keeps its small size.

- Departure times, the wall-board clock and the metro night notice follow the city's own time zone instead of a fixed Prague zone.
- A trip ending just after midnight no longer counts as ended before midnight, and a ride to a stop past midnight shows the right minutes to arrival.
- Ride alerts are no longer lost when the user's and a followed ride swap places, and a followed ride that has arrived is not followed again from its link.
- Reopening the app long after a ride's trip ended no longer shows "you have arrived"; the ride is cleared at once.

## [0.80.1] - 2026-10-06

### Fixed

- The filter badge on the phone sheet's settings button keeps its small size.

- Ústecký kraj trains show their route and stop times again, from Spojenka's national timetable instead of the JrUtil history that stopped on 30 September; more of their stations open a departure board, and trips running past midnight no longer show as ended.

## [0.80.0] - 2026-10-04

### Added

- Ride mode: pick the stop you get off at on a trip's timeline, follow stops left and arrival in a bar above the map, and get alerted one stop before; the screen stays on while riding. A ride can be planned on an upcoming trip before a vehicle runs it.
- Prague vehicle timelines link each stop to its departures (metro stops open the whole station), with stop ids from Golemio's GTFS trip data.
- A stop opened from a trip's timeline highlights that trip on its departure board.
- Full-screen departure board for a wall screen, opened from the stop menu with an optional walking time that shows only departures you can still catch; it replaces the link to PID's virtual board.
- Departure boards can show only wheelchair-accessible departures, like the air-conditioning filter.
- Favourite a line and direction at a stop with the star on its departure group; favourite lines lead that stop's board and the favourites panel, and open the stop filtered to that line.
- Sharing a trip or stop sends a live summary (next departures, delay); sharing a ride tells when you arrive and marks your stop for whoever opens the link, who follows it automatically, alongside any ride of their own, and is told when it gets there.
- The full-screen board shows the stop's current notices in its footer.

### Fixed

- The filter badge on the phone sheet's settings button keeps its small size.

- A trip that has reached its last stop says so and stops being followed, offering the vehicle's next trip; a ride on it ends too.
- The air-conditioning filter of a departure board no longer marks the map as filtered.

## [0.79.7] - 2026-10-04

### Added

- Slovak translations for transfers, feeder holds and through-running.

### Changed

- Switching stops or vehicles quickly cancels the requests for the ones left behind.
- The frontend's name and hosts come from one config file and are filled into every page and public file at build.
- The API accepts requests from whichever domain serves the app, so new deployments need no origin list.

### Fixed

- The filter badge on the phone sheet's settings button keeps its small size.

- Returning to a stop after a while no longer shows delay arrows compared against long-outdated delays.

## [0.79.6] - 2026-10-04

### Changed

- Every city's vehicles, including Prague's, are built once and shared through the same edge fleet cache.
- Departures read only the requested stops' station relations instead of the whole network's stop map.

### Fixed

- The filter badge on the phone sheet's settings button keeps its small size.

- Brno vehicle details no longer show a vehicle the map has on a different trip.
- Selecting a vehicle no longer makes it jump back to an older position or restart the live refresh countdown.

## [0.79.5] - 2026-10-02

### Changed

- Brno, Ústecký kraj and Prešov match vehicles to trips from the current hour's schedule, so a fresh isolate parses a fraction of the timetable.
- Vehicle details read a trip's route and service days from its own timetable file instead of whole-network tables.

### Fixed

- The filter badge on the phone sheet's settings button keeps its small size.

- A vehicle reporting a trip more than four hours before its start or after its end is no longer shown on that trip.

## [0.79.4] - 2026-10-01

### Fixed

- The filter badge on the phone sheet's settings button keeps its small size.

- Prague's live vehicle map no longer occasionally fails to load: the fleet is now built once and shared at the edge instead of every fresh isolate redoing the work, which was tipping over the CPU limit.
- Every API endpoint starts up on roughly a third of the CPU on a fresh isolate: the backend validates with zod/mini and builds each schema on first use.
- Ústecký kraj and Prešov share their built vehicle fleet at the edge like Prague and Brno, so a fresh isolate no longer rebuilds it.
- Brno alerts no longer decode every vehicle in the realtime feed to read its alerts.

## [0.79.3] - 2026-09-30

### Added

- Vehicle details name the network as operator where the operator is unknown (PID, IDS JMK, DPMP, Doprava Ústeckého kraje); an operator from the feed or the fleet register still wins.
- Cities without published route shapes (Ústecký kraj) draw a vehicle's route straight from stop to stop.
- Ústecký kraj trains show their full route with timetable and real stop times, from JrUtil.
- The map shows every network with stops in view (PID lines out to Karlovy Vary, DÚK around Kladno and Slaný) and keeps the selected city while it runs there; opening another network's vehicle or stop switches to it.
- Ústecký kraj stops are drawn in DÚK green; where a PID and a DÚK stop stand on the same spot only the selected network's is drawn, and its panel links to the other network's departures there.

### Fixed

- The filter badge on the phone sheet's settings button keeps its small size.

- Line chips of a stop show line colours where they are taken from the departures (Ústecký kraj).
- Vehicles keep loading for the visible map while it follows a selected vehicle.
- Ústecký kraj trains are coloured instead of black.
- Ústecký kraj trolleybus departures without a linked trip are no longer shown as buses.

### Changed

- Ústecký kraj backend does about half the work on a fresh isolate: station names from static data, trips decoded on demand, stray trips read from their buckets.

## [0.79.2] - 2026-09-29

### Added

- Transfer, amenity and platform icons in the stop timeline, vehicle detail and departures show tooltips.
- Brno and Prešov route lines show the travelled part faded like Prague, estimated from the vehicle's position on its shape, and every city now cuts the line exactly at the vehicle.

### Changed

- Stop header gives long names more room: favourite and menu moved beside the Maps pill.
- The system status modal and the refresh interval setting take much less space.
- The travelled part of a route line is drawn as a clean muted shade of the line colour instead of a translucent smear over its outline.
- City switcher cards show each city's line illustration in light mode too, in green on the selected city.
- Favourite stop cards match the departure board rows, with scheduled time and delay per departure and a star to remove the stop.

## [0.79.1] - 2026-09-29

### Added

- Search results can be browsed with the arrow keys, and Enter opens the highlighted result.

### Fixed

- The filter badge on the phone sheet's settings button keeps its small size.

- On mobile, text fields in dialogs opened over the detail drawer (feedback, alerts search) can be focused and typed into again.

### Changed

- The mobile detail drawer and the search dropdown are built on Base UI, removing vaul, cmdk and Radix.

## [0.79.0] - 2026-09-28

### Added

- Line colors, stops, cities, fleet data and points of sale are kept on the device, so a cold start shows them instantly and refreshes them in the background.
- On mobile data or with the system data saver on (where the browser reports it), static data is refreshed at most once a day, and right away after switching to wifi.

## [0.78.0] - 2026-09-28

### Added

- Prague transfer badges on departure boards and vehicle stop lists now come from PID's own timetable data and also show train, airport and ferry connections.

### Changed

- Prague station links are shorter: a station's id now lists only the platforms it departs from, not its pathway nodes and track sectors.
- Map metro colours are read from each stop's metro lines; the separate per-line flags and colour fields are gone from the stop data.

## [0.77.0] - 2026-09-27

### Added

- Android and other Chromium browsers now offer an in-app prompt to install the app, plus an Install app entry in Settings.
- The installed app on iPhone and iPad now opens on a launch screen with the app icon instead of a black screen.
- Android now gets a dedicated maskable app icon, so launchers no longer crop the regular one.

## [0.76.5] - 2026-09-27

### Fixed

- The filter badge on the phone sheet's settings button keeps its small size.

- Loading skeletons for the vehicle panel, departure board and favorites now match the current layouts.
- Brno asks KORDIS conditionally whether its feed changed and reuses the stored fleet when it has not, cutting that check from about 10 ms to 2 ms of Worker CPU on a fresh instance.

## [0.76.4] - 2026-09-27

### Fixed

- The filter badge on the phone sheet's settings button keeps its small size.

- Brno vehicle positions follow KORDIS within seconds again: a stale stored fleet is refreshed within the request instead of after it, which delayed every new feed by a request and left positions a minute old.

## [0.76.3] - 2026-09-27

### Fixed

- The filter badge on the phone sheet's settings button keeps its small size.

- Brno vehicles no longer lag up to a minute behind KORDIS: the feed is read uncached, so a cached copy of the previous publication (KORDIS sends a one-day max-age) is never re-stamped as current.

## [0.76.2] - 2026-09-27

### Fixed

- The filter badge on the phone sheet's settings button keeps its small size.

- Brno's fleet is no longer rebuilt when KORDIS has not published a new feed since the stored build (it publishes every ~35 s); the stored build is re-stamped instead, roughly halving the rebuilds that pushed Worker requests over the CPU limit.
- Prague's vehicles list maps and checks the Golemio fleet with less CPU, and the KORDIS feed and Golemio fleet are no longer copied to the edge cache, where the copy expired before anything read it.

## [0.76.1] - 2026-09-27

### Changed

- Whether an alert is active or upcoming is worked out in the app from its validity dates, so incidents announced for later show as upcoming.

### Fixed

- The filter badge on the phone sheet's settings button keeps its small size.

- Prague alerts keep the parsed planned closures at the edge for an hour and parse the RSS feed with less CPU, instead of every fresh Worker re-parsing the 450 KB feed over the CPU limit.
- Brno's vehicle rebuild reads trip aliases as runs of consecutive ids (35 KB instead of 400 KB), cutting CPU on a fresh Worker.

## [0.76.0] - 2026-09-26

### Added

- Departures flagged as canceled by the feed are struck through with a "Canceled" badge instead of a countdown, on the stop board and favorites.

### Changed

- Vehicle model, operator, air conditioning and low-floor for Brno and Prešov come from the fleet register read by the app, shown on vehicle detail and departure boards; the backend no longer reads it.
- The vehicles list no longer carries vehicle descriptors or registration numbers for Brno and Prešov; licence plates appear on vehicle detail only.

### Fixed

- The filter badge on the phone sheet's settings button keeps its small size.

- Brno vehicle detail reads the vehicle from the stored fleet instead of decoding the whole KORDIS feed on every request, which pushed requests over the CPU limit and took other cities down with them.
- Prague departures and vehicle detail read only the connection files of the trips they show instead of the whole 785 KB connections file, and Brno, Prešov and Prague use less CPU on a fresh Worker for departures, vehicle detail and vehicles.

## [0.75.1] - 2026-09-26

### Fixed

- The filter badge on the phone sheet's settings button keeps its small size.

- Brno's vehicle rebuild uses about a third less CPU (no full-feed byte compare, leaner decode, a native sort for trip assignment), easing the Worker CPU-limit kills that took every city down with it.
- Requests no longer wait on another request's unfinished upstream fetch or build, which stalled every city after one request was killed and cascaded into CPU-limit failures.
- MCP stop search and nearest-stop tools read a prebuilt search index instead of parsing the whole stop list, which alone exceeded the Worker CPU limit (Prague's is 11MB).
- The sitemap is built from a prebuilt stop id list instead of parsing every city's stop list, which could never finish within the CPU limit.
- DÚK's first vehicle request on a fresh Worker uses about a third less CPU, no longer validating every value of its trip-track and station files.

## [0.75.0] - 2026-09-25

### Changed

- Search offers a line filter for any line the city actually runs, replacing the per-city line-name patterns.
- Search finds live vehicles by their number (e.g. "8414") and opens the selected one.
- On mobile, tapping the map collapses the detail drawer instead of closing it.
- Live data refresh rate is selectable (10s, 20s or 30s) in Settings and the system status panel.
- Stop and vehicle panel actions moved to the panel header: vehicles show share, stops show favorite, with sort, share, the official board and feedback in a menu.
- The vehicle panel shows its line badge once, in the header, leaving the hero card to the headsign.

### Fixed

- The filter badge on the phone sheet's settings button keeps its small size.

- Search results on mobile are no longer hidden behind an open detail drawer.
- Opening the app no longer asks for location; it only follows you at launch when permission is already granted.
- Locating yourself in another city switches to that city instead of showing it with the previous city's data.

## [0.74.6] - 2026-09-25

### Fixed

- The filter badge on the phone sheet's settings button keeps its small size.

- Brno vehicles are matched to the right trip again while KORDIS broadcasts the previous timetable export's trip ids, instead of many landing on an unrelated line.
- Route colors and line names for every city, including Prague, now come from one shared static source, fixing Prague's substitute-service and night-line highlighting along the way.
- Departure boards now correctly warn when a connecting service won't wait, for Prague too - this silently never worked there before.
- Alert line names and colors, including Brno's KORDIS-specific id quirks, now resolve the same way as vehicles/departures, off the backend request path.
- Vehicle-detail transfer and continuation line names/colors for Brno/Prešov now resolve on the frontend too, off the backend request path.
- Fixed the live vehicle and departure pipelines recomputing on every render since route branding moved to the frontend.
- The selected trip's route line draws as soon as its shape loads, and selected-vehicle updates no longer re-send the whole fleet to the map.
- Removed the `/api/{city}/stops` endpoint; old clients are redirected to the static stop file on the data CDN.

## [0.74.5] - 2026-09-23

### Fixed

- The filter badge on the phone sheet's settings button keeps its small size.

- The GTFS vehicle map request is served from the already-serialized fleet build, and concurrent requests share one rebuild, cutting CPU per request under the platform limit.
- Route shapes for Brno and Prešov are loaded by the app straight from the static data CDN instead of through the vehicle-detail API, taking that work and memory off the backend.
- Brno, Prešov and DÚK timetables are read from small hashed files instead of chunks up to 1.3MB, fixing the backend running out of CPU after a few minutes of traffic.
- Prague route shapes now come from the PID GTFS like the other cities, and the app builds every route line itself, so the vehicle-detail API no longer carries any route geometry.
- Prague's planned-exclusions alerts are read with a parser built for that feed's shape instead of a generic XML parser, which alone cost more CPU than a request has on this feed's size.
- Brno and Prague service alerts are decoded with a parser built for that message instead of the generic protobuf library, cutting CPU on every alert refresh.

## [0.74.4] - 2026-09-23

### Fixed

- The filter badge on the phone sheet's settings button keeps its small size.

- Brno and Prague requests read the last built vehicle list from the edge cache instead of always rebuilding it, so a fresh Worker isolate no longer pays the full CPU cost that was pushing it over the platform's per-request limit; the rebuild runs in the background instead.
- Every Brno/KORDIS static and live-feed fetch now uses the same reliable edge cache Prague's requests already had, instead of an unreliable hint that left a fresh isolate re-downloading everything.
- Prague's vehicle detail no longer validates a trip's full route shape field-by-field, which could on its own push a cold request over the CPU limit.

## [0.74.3] - 2026-09-22

### Fixed

- The filter badge on the phone sheet's settings button keeps its small size.

- Brno's leased České dráhy RegioPanter trains show the train's own name and correct operator instead of being misattributed to DPMB.

## [0.74.2] - 2026-09-22

### Fixed

- The filter badge on the phone sheet's settings button keeps its small size.

- A Ústecký kraj station's unplaced-line survey no longer stays wedged for the rest of the isolate's life if the request running it is cut off mid-flight.
- Brno vehicles decode the realtime feed with a lean decoder and skip rebuilding the fleet while the feed is unchanged, cutting the CPU that pushed requests over the Workers limit.
- A feed refresh cut off mid-flight no longer leaves the old data served indefinitely (shown as "Source Offline"); it is refetched after 15 seconds.
- After a deploy, a browser still on the previous version no longer gets a blank page: a missing script now returns 404 instead of the app page cached as a script for a year.
- Cheaper cold starts for the Worker: local time is computed without loading the timezone database, and the Brno fleet build no longer awaits per vehicle.
- While the Worker fails, the edge keeps serving the last good API response for up to a minute instead of an error.
- Prague vehicles validate only the shape of Golemio's fleet and type-check fields while mapping, instead of a per-vehicle schema that alone could exceed the Workers CPU limit.

### Removed

- The `/api/{city}/stats` endpoint; the stats panel computes the same figures from the city-wide vehicle list.

## [0.74.1] - 2026-09-22

### Fixed

- The filter badge on the phone sheet's settings button keeps its small size.

- The map no longer goes blank with "Source Offline" when a single refresh fails; failed polls are retried and the last positions stay on screen.
- The map and stats panel share one city-wide vehicle feed through the edge cache instead of separate per-viewport and stats requests, so far fewer requests reach the backend.
- The status panel badge shows the feed's state instead of the device's connection.
- Vehicle and alert requests no longer hang when an earlier request was cut off while building the shared result; they rebuild it after a short wait.
- Brno trip details attach the onward vehicles of their connections in the app instead of resolving the whole fleet on the server; Prague connections now show live delays too.

## [0.74.0] - 2026-09-21

### Changed

- Backend adapters rebuilt around sources, indexes and per-city configuration; adapter inheritance is gone.
- Ústecký kraj vehicles read prebuilt hourly trip tracks instead of fetching a trip chunk per vehicle, which no longer exceeds the Cloudflare subrequest limit.
- Alerts are mapped once per five minutes instead of on every request.

### Fixed

- The filter badge on the phone sheet's settings button keeps its small size.

- Vehicle positions that stop being refreshed are reported as stale and then dropped, everywhere, instead of being served as live.
- Ústecký kraj assigns fewer vehicles to the wrong trip, since every running trip is now available for matching.

## [0.73.6] - 2026-09-19

### Fixed

- The filter badge on the phone sheet's settings button keeps its small size.

- MCP: departures that already left are no longer returned as upcoming (Brno, Prešov).
- MCP: stop search ranks exact name matches first and ignores diacritics; departures by stop name cover every platform of the station.
- MCP: responses are compact, vehicle detail omits the route geometry, and service alerts are limited (default 20).
- MCP: stop lines report the vehicle type as a word in every city, and an empty nearby-departures result explains why.
- MCP: identical tool calls are answered from a short per-tool cache instead of being recomputed.

## [0.73.5] - 2026-09-19

### Fixed

- The filter badge on the phone sheet's settings button keeps its small size.

- MCP: the endpoint declines the unused SSE stream (405) instead of leaving it hanging, which stopped clients reconnecting every few seconds.

## [0.73.4] - 2026-09-19

### Fixed

- The filter badge on the phone sheet's settings button keeps its small size.

- Prague vehicles load the fleet once and filter per map view, stopping CPU-limit 503s when zoomed out.

## [0.73.3] - 2026-09-19

### Fixed

- The filter badge on the phone sheet's settings button keeps its small size.

- Brno vehicles and vehicle detail no longer re-decode an unchanged realtime feed, cutting refresh CPU about fourfold.

### Changed

- The API sends alert and infotext dates as ISO timestamps; the app formats them in the user's language with 24-hour time.

## [0.73.2] - 2026-09-19

### Fixed

- The filter badge on the phone sheet's settings button keeps its small size.

- Prague departures and vehicle detail no longer fail with 503 (Worker CPU limit): metro badges now come from the stop list already on the device instead of a 2.8 MB file parsed on the server.

## [0.73.1] - 2026-09-19

### Fixed

- The filter badge on the phone sheet's settings button keeps its small size.

- Brno: two vehicles can no longer be matched to the same trip, which sent vehicles onto the wrong line and made a click open a different vehicle.
- Opening a vehicle always shows the vehicle that was clicked, never another one found by its trip.
- Vehicles no longer jump back to older positions when zooming out after they were off screen.

## [0.73.0] - 2026-09-18

### Added

- Brno: the trip timeline lists the connections that wait at each stop for the viewed trip, and departures show which arriving line they wait for.
- Prešov: departures show the stop-specific destination on loop routes, and boards and trips show which line the vehicle continues as.
- Prague: guaranteed connections and 'continues as line X' from the PID GTFS on departure boards and trip timelines.

## [0.72.0] - 2026-09-18

### Changed

- Stops are prebuilt by departs-data as `map-stops.json` and loaded straight from `data.departs.app`; `/api/<city>/stops` now streams that file unchanged instead of rebuilding it, which ends the intermittent CPU-limit 503s.

## [0.71.1] - 2026-09-18

### Fixed

- The filter badge on the phone sheet's settings button keeps its small size.

- Brno vehicles are matched to the right trip again. KORDIS renumbers nearly every trip on each GTFS export while its realtime feed keeps sending the previous numbering, so the feed's trip id was trusted whenever it happened to exist in the current export - which after a renumbering is a different trip. Vehicles now resolve through the run-id alias table, falling back to the raw id only while that is the one in service, so it keeps working once the feed catches up.

## [0.71.0] - 2026-09-17

### Added

- Search finds points of sale in cities that have them, by name, address or words like "jízdenka" and "automat", with the nearest listed first.

## [0.70.0] - 2026-09-13

### Added

- Ústecký kraj (DÚK) as a beta region, with departures, platforms and live vehicles from Portabo and timetables from the national CIS JŘ export.
- Settings credits every data source with its creator, dataset and licence, and states how departs.app changes the data.

### Fixed

- The filter badge on the phone sheet's settings button keeps its small size.

- Opening a link to another city's stop or trip no longer first requests it from the previously selected city.

## [0.69.4] - 2026-09-13

### Fixed

- The filter badge on the phone sheet's settings button keeps its small size.

- Red error, delay and high-priority alert text is readable in dark mode.
- Monospace text uses Fira Code instead of falling back to the system font.
- Separators are visible again and toggle groups get their intended spacing.
- Selected filter and feedback-type tiles are highlighted in green, and invalid text fields show a red border.

## [0.69.3] - 2026-09-12

### Security

- The site sends a Content-Security-Policy in report-only mode.
- The last known location is kept on the device rounded to about 100 m, and feedback reports no longer include the map position.
- Line colours, place search results, points of sale and the Brno live-delay stream are validated before use.

### Fixed

- The filter badge on the phone sheet's settings button keeps its small size.

- Links to a stop or trip whose ID contains `%` no longer crash the app.
- Stats show "No data" for an empty view instead of `NaN%`, and punctuality shares add up to 100% when some vehicles report no delay.
- Feedback and crash reports record the open stop or vehicle instead of the line filter.
- The feedback form now shows why a message can't be sent yet, in the user's language.
- The error screen, button labels and remaining hardcoded texts are translated, and numbers and weekday names follow the selected language.
- Clicking a vehicle's direction arrow or a station icon on the map now opens it.
- A vehicle at the end of its route shows its line as travelled instead of entirely upcoming.
- Line search no longer treats stop names such as "Anděl, Budějovická" as line numbers.
- A damaged saved-settings entry on the device falls back to defaults instead of breaking the app.
- Picking the same place twice no longer duplicates it in recent searches.
- Copy buttons in the AI integration panel report when copying fails instead of always showing success.

### Changed

- Faster startup and smoother map: dialogs and the stats panel load on first use, and the map redraws vehicles only when they actually move.
- Place search waits for a pause in typing, the Brno live-delay stream pauses in background tabs, and outdated cached stop data is removed from the device.
- The AI integration banner appears from the second visit instead of alongside the welcome screen, and no longer on admin pages.
- Transport modes are listed in one order everywhere (metro, train, tram, trolleybus, bus), and the map centres the selected vehicle exactly in the area beside the sidebar.
- Frontend and backend no longer import from each other: the frontend has its own city and stats types and stats aggregator, and the backend has its own feedback schemas.

## [0.69.2] - 2026-09-12

### Added

- MCP tools return the city timezone and current local time, and departures add local times and minutes until departure.

### Changed

- Map vehicle requests snap to map tiles, so nearby viewports share cached responses and small pans no longer refetch.
- Alerts and stop notices are polled less often to save mobile data.
- Prague stop names and headsigns are shown exactly as PID publishes them.

## [0.69.1] - 2026-09-12

### Fixed

- The filter badge on the phone sheet's settings button keeps its small size.

- Vehicles no longer jump back to an older position while panning the map, since each viewport could be served a differently aged cached snapshot.

## [0.69.0] - 2026-09-11

### Changed

- Line alerts in vehicle detail are a compact expandable list instead of a swipeable carousel, showing two alerts with the rest behind "Show more".
- "Show full alert" in vehicle detail opens the alerts modal scrolled to that alert and expanded.

### Fixed

- The filter badge on the phone sheet's settings button keeps its small size.

- Alert descriptions in vehicle detail no longer show a partly cut-off line under the ellipsis.
- Brno alert descriptions show their paragraphs and bullet lists instead of one run-on block with stray `. .` separators.
- PID exclusion descriptions keep their headings, bullet lists and paragraphs instead of being flattened into one line, and `&amp;` is decoded.
- Alerts no longer show an uninformative "Unknown cause" / "Other cause" label.
- GTFS-based cities send a fallback grey for vehicles on lines without a route color (e.g. Prešov depot runs) instead of an empty color that rendered black.

## [0.68.0] - 2026-09-10

### Added

- Prešov (DPMP) as the first Slovak city, with live vehicles matched from DPMP's realtime CSV export onto the static GTFS timetable.
- Slovak locale, picked automatically for Slovak-language browsers.
- The city switcher groups cities by country, listing the viewer's own country first; first-time viewers in Slovakia start in Prešov.

### Fixed

- The filter badge on the phone sheet's settings button keeps its small size.

- A failed static-data fetch on a cold isolate is now retried after 5s instead of serving empty routes for two hours.
- Live vehicles, vehicle detail, departures and stats no longer lag one poll behind, because the browser was answering each poll from its HTTP cache.

## [0.67.0] - 2026-09-10

### Security

- Feedback is now rejected when `TURNSTILE_SECRET_KEY` is unset instead of falling back to Cloudflare's always-passes testing key, which silently disabled bot protection.
- Removed the KV-based feedback rate limiter, which could not hold under concurrency; request-rate limiting is enforced at the Cloudflare edge.

### Fixed

- The filter badge on the phone sheet's settings button keeps its small size.

- Fixed the `get_realtime_vehicles` MCP tool returning no vehicles in either city, and no longer filtering the fleet by the map-framing bounding box, which had been discarding every suburban and regional vehicle.
- A failed or malformed stops fetch now returns a 502 instead of an opaque 500, and is no longer cached as an empty result for two hours.
- The `bounds` parameter is now validated; a malformed value returns 400 rather than silently yielding an empty vehicle collection.
- Fixed stop notices being attached to unrelated stops whose ID merely contained a related one.

### Added

- MCP tool arguments are now validated against each tool's declared input schema, rejecting out-of-range coordinates, non-positive limits and unknown tools.
- Departures requests are now bounded, both in how many stops they may name and how many platforms those expand into.

### Changed

- Cut per-request CPU on departures and vehicle detail by memoising the GTFS `Intl` date formatters instead of constructing them on every call.
- Removed the hot-path `[PERF]` timing logs, several of which did real work purely to build a message.
- Nearest-departures now fetches every stop in one wave instead of up to ten serialised round trips, and the Golemio services overlap their enrichment fetch with the upstream call.

## [0.66.0] - 2026-09-09

### Changed

- Migrated MapLibre GL JS from v5 to v6, resolving a critical (CVSS 10.0) XSS sanitizer bypass in `DOM.sanitize()` that could execute attacker-supplied attribution markup without user interaction.
- MapLibre v6 is ESM-only and resolves its worker relative to the bundle, so the worker is now bundled and registered explicitly via `setWorkerUrl` — without this the map fails to render in production builds.

### Fixed

- The filter badge on the phone sheet's settings button keeps its small size.

- Fixed vehicles waiting at their origin being reported as running early, with all upcoming stop times shifted; departure status is now evaluated against the schedule before any delay is estimated.
- Cut the CPU cost of the Brno vehicle feed by replacing the 2.5MB `api.json` lookup with a compact per-trip index, resolving CPU-limit 503s on cold Worker isolates.
- Patched the remaining development-toolchain advisories (sharp, hono, js-yaml, fast-uri, qs), bringing `npm audit` to zero vulnerabilities.

## [0.65.1] - 2026-09-09

### Fixed

- The filter badge on the phone sheet's settings button keeps its small size.

- Fixed intermittent 503 "Exceeded CPU Limit" errors on Brno endpoints, caused by the vehicle detail poll re-parsing the entire multi-megabyte GTFS shape chunk every 10 seconds; route geometry, trip stops and departure tuples are now memoised in size-bounded in-isolate caches.
- Prevented a single CPU-killed request from stalling every subsequent request in the same Worker isolate by bounding how long `CacheManager` will wait on another request's in-flight fetch.
- Fixed upstream fetch failures being cached as valid results for two hours, which could leave a city serving no vehicles until the cache expired.
- Split Brno route geometry into evenly sized chunks, cutting the largest shape file the backend must parse from 9.5 MB to under 200 KB.

## [0.65.0] - 2026-09-04

### Added

- Brno vehicle detail now renders precise GTFS route shapes instead of straight stop-to-stop lines, using a new external API that provides shape geometry chunked and cached for 24h.

## [0.63.4] - 2026-09-01

### Fixed

- The filter badge on the phone sheet's settings button keeps its small size.

- Fixed vehicle tracking on ended trips by treating mismatched GTFS-RT live vehicles as a static fallback instead of interpolating them onto the old route.

## [0.63.3] - 2026-09-01

### Fixed

- The filter badge on the phone sheet's settings button keeps its small size.

- Fixed MCP connector silent failures by correctly mapping comma-separated `stop_id` query arrays and explicitly omitting UI-only virtual map centroids from search results.
- Expose `platform` and `platform_code` correctly to the MCP tools.

## [0.63.2] - 2026-09-01

### Fixed

- The filter badge on the phone sheet's settings button keeps its small size.

- Fixed 1px right border clipping issue across all ScrollArea components by introducing a 1px viewport padding.

## [0.63.1] - 2026-09-01

### Fixed

- The filter badge on the phone sheet's settings button keeps its small size.

- Fixed missing backdrop-filter blur on Map overlays in production and Firefox by resolving CSS minification conflicts and native support.

## [0.63.0] - 2026-08-31

### Added

- Local delay estimation fallback for GTFS-RT vehicles based on static schedules and real-time position.

### Fixed

- The filter badge on the phone sheet's settings button keeps its small size.

- Fixed critical "Worker exceeded CPU time limit" crashes in Brno caused by heavy API JSON parsing during cold starts.

## [0.62.9] - 2026-08-31

### Added

- Added visual indicator (FILTERED) to the Live status pill on the map when transit filters are active.

## [0.62.7] - 2026-08-31

### Changed

- Optimized Brno ArcGIS StreamServer connection by requesting only necessary fields (`outFields`) and adding dynamic attribute filtering support.

## [0.62.6] - 2026-08-19

### Fixed

- The filter badge on the phone sheet's settings button keeps its small size.

- Fixed an issue where Cloudflare Access authorization flows (paths under `/cdn-cgi/`) were being intercepted by the PWA service worker, breaking the `/admin` login redirect.

## [0.62.5] - 2026-08-18

### Fixed

- The filter badge on the phone sheet's settings button keeps its small size.

- Fixed an issue where the Kordis vehicle mapping logic incorrectly prioritized stale trips over active ones if they appeared earlier in the GTFS-RT feed.

## [0.62.4] - 2026-08-16

### Added

- Feature parity for Brno GTFS static data to extract and display `zone_id` on the vehicle timeline.

## [0.62.3] - 2026-08-16

### Fixed

- The filter badge on the phone sheet's settings button keeps its small size.

- E2E tests: Correctly configure `departs-preferences` localStorage structure, preventing the Welcome Modal from blocking tests.

## [0.62.2] - 2026-08-16

### Fixed

- The filter badge on the phone sheet's settings button keeps its small size.

- Made `routeShortName` line filter evaluation case-insensitive across backend APIs to fix search matching for mixed-case line names like `xS41`.

## [0.62.1] - 2026-08-15

### Fixed

- The filter badge on the phone sheet's settings button keeps its small size.

- Derived `before_track` state position directly from initial stop scheduled departure in GTFS vehicle detail enricher.

## [0.62.0] - 2026-08-14

### Added

- Distinction between travelled (faded) and upcoming (solid) route line segments in vehicle detail map view.
- Vehicle travel direction arrows along active route lines.

## [0.61.0] - 2026-08-13

### Added

- Clickable stop items in vehicle schedule timeline when GTFS `stop_id` is present (such as in Brno/KORDIS).
- Bi-directional back button navigation between stop departure boards and vehicle details.

## [0.60.0] - 2026-08-13

### Changed

- Standardized API requests to `apiFetch`, migrated persistent user location/welcome state to Zustand `persist` stores, standardized shadcn `Empty` UI components, and added Zod boundary validation.

## [0.59.16] - 2026-08-11

### Fixed

- The filter badge on the phone sheet's settings button keeps its small size.

- Added `before_track` status estimation for KORDIS GTFS-RT vehicles based on stationary speed and time before scheduled departure.

## [0.59.15] - 2026-08-11

### Added

- Added dynamic Points of Sale map layer and DetailPanel view for ticket machines, info centers, and offices.

## [0.59.14] - 2026-08-11

### Added

- Added togglable vehicle coloring by delay feature with green, orange, red, and purple delay threshold markers on map layers.

## [0.59.13] - 2026-08-10

### Added

- Added distinct `before_track_delayed` and `canceled` vehicle state banners and localization in `VehicleHero`.

## [0.59.12] - 2026-08-10

### Refactored

- Made `metro_lines` property optional in backend models and omitted empty `metro_lines` arrays from vehicle detail payloads.
- Streamlined live `/vehicles` Map GeoJSON stream payload by omitting unpopulated redundant properties (`trip_headsign`, `last_stop_sequence`, `run_number`).

## [0.59.11] - 2026-08-10

### Fixed

- The filter badge on the phone sheet's settings button keeps its small size.

- Cleaned up redundant timetable properties from `route_geojson` point features in vehicle detail responses for Prague and Brno.

## [0.59.10] - 2026-08-10

### Removed

- Removed unused `next_stop_name` property across frontend types, backend mappers, and schemas.

## [0.59.9] - 2026-08-10

### Refactored

- Replaced redundant `is_start`, `is_end`, and `is_regular` stop point properties with a single `is_terminal` flag in vehicle detail responses and map layers.

## [0.59.8] - 2026-08-10

### Removed

- Removed redundant `is_night` field from vehicle models and backend mappers.

## [0.59.7] - 2026-08-10

### Fixed

- The filter badge on the phone sheet's settings button keeps its small size.

- Fixed missing English translations for the network stats panel and monitor tabs.

## [0.59.6] - 2026-08-09

### Added

- Added strict `VehicleState` typing for vehicle tracking state.

## [0.59.5] - 2026-08-09

### Changed

- **Type Standardization**: Refactored `route_type` and `type` to use strictly standardized string slugs ('bus', 'tram', 'train', etc.) across all backend adapters and frontend interfaces, removing reliance on numerical GTFS route types.

## [0.59.4] - 2026-08-09

### Fixed

- The filter badge on the phone sheet's settings button keeps its small size.

- Fixed bug in Brno vehicle map selection caused by overlapping duplicate Kordis RT entities sharing the same coordinates.

## [0.59.3] - 2026-08-08

### Fixed

- The filter badge on the phone sheet's settings button keeps its small size.

- **Brno RT Map Feed**: Prioritized active GTFS routes over historical aliases in the RT feed mapping to fix a bug where valid reused trip IDs were incorrectly dropped or hallucinated due to stale alias history.

## [0.59.2] - 2026-08-07

### Fixed

- The filter badge on the phone sheet's settings button keeps its small size.

- **Stats API Error**: Resolved an issue where fetching statistics triggered a 'missing parameters' API error instead of returning full data.

## [0.59.1] - 2026-08-07

### Fixed

- The filter badge on the phone sheet's settings button keeps its small size.

- **Brno GTFS-RT Trip Alignment**: Introduced `trip_aliases.json` support to resolve legacy `trip_id`s from the live feed to updated static schedule trip IDs following timetable updates.

## [0.58.0] - 2026-07-31

### Added

- **Real-Time Vehicle Registry**: Integrated a full-panel Live Vehicle Registry and Monitor view into the Statistics panel with a 2-option header toggle.

## [0.57.8] - 2026-07-29

### Changed

- **UI & Design System**: Modernized Admin UI layout, unified copy buttons in MCP modal, and polished card components across alerts and stats panels.

## [0.57.7] - 2026-07-27

### Added

- **Empty State UI**: Added standard Shadcn UI `Empty` component state with optimistic highlights for when there are no active service alerts.

## [0.57.6] - 2026-07-27

### Fixed

- The filter badge on the phone sheet's settings button keeps its small size.

- **Service Alert Categories**: Unified bus and trolleybus categories, added funicular/ferry mode matching, and added Extended GTFS route types.

## [0.57.5] - 2026-07-27

### Fixed

- The filter badge on the phone sheet's settings button keeps its small size.

- **Line Badges**: Restored rounded corner aesthetics, subtle border strokes, and padding for line badges across all transit modes.

## [0.57.4] - 2026-07-27

### Changed

- **Search Panel Redesign**: Unified top search bar and dropdown into a single continuous glass command panel with rounded item rows and category counters.

## [0.57.3] - 2026-07-26

### Added

- **Light Mode Support**: Re-enabled light mode with CARTO Voyager base map tiles and theme switcher UI.

## [0.57.2] - 2026-07-26

### Changed

- **Remote MCP Architecture**: Modularized remote MCP server into dedicated domain handlers (`functions/_mcp/`).

## [0.57.1] - 2026-07-26

### Fixed

- The filter badge on the phone sheet's settings button keeps its small size.

- **Glass UI Rendering**: Resolved Firefox backdrop-filter canvas blur bug by increasing base glass opacity.

## [0.57.0] - 2026-07-26

### Added

- **Native Remote MCP Server**: Implemented edge SSE and JSON-RPC 2.0 MCP server at `/mcp` with 5 transit tools (`search_stops`, `get_next_departures`, `get_realtime_vehicles`, `get_service_alerts`, `get_vehicle_detail`).
- **Remote MCP Promotion**: Added glassmorphic banner and interactive setup modal (`McpModal`) with snippets for Claude Code, Claude Desktop, and Cursor.

## [0.56.7] - 2026-07-26

### Fixed

- The filter badge on the phone sheet's settings button keeps its small size.

- **Vehicle Filtering**: Filtered out invalid vehicles from KORDIS GTFS-RT feeds.

## [0.56.6] - 2026-07-26

### Fixed

- The filter badge on the phone sheet's settings button keeps its small size.

- **GTFS-RT Vehicle Stop Matching**: Implemented multi-tier stop node matching for trains and parent stops.
- **Alert Text Sanitization**: Added HTML tag stripping and line-break formatting for GTFS service alerts.

## [0.56.5] - 2026-07-19

### Added

- **Theme Provider**: Integrated `next-themes` for system preference detection, light/dark mode switching, and MapLibre tile switching.

## [0.56.2] - 2026-07-18

### Changed

- **Stats UI & Analytics Engine**: Decomposed statistics panel into single-responsibility cards powered by a shared mathematical aggregation engine.

## [0.56.1] - 2026-07-16

### Fixed

- The filter badge on the phone sheet's settings button keeps its small size.

- **Edge Caching**: Configured `caches.default` Web Cache API for upstream Golemio API requests to prevent Cloudflare Worker rate limits.

## [0.55.0] - 2026-07-16

### Changed

- **Upstream Error Handling**: Standardized error responses across city adapters, returning `upstream_offline` for live streams and HTTP 502 for on-demand actions.

## [0.54.0] - 2026-07-15

### Added

- **Ústecký kraj (DÚK) Region**: Added initial backend services and adapters for Ústecký kraj live vehicles, stops, and departures.

## [0.53.9] - 2026-07-14

### Changed

- **Brno GTFS-RT Migration**: Migrated Brno (IDS JMK) vehicle tracking exclusively to GTFS-RT feeds, removing legacy ArcGIS endpoints.

## [0.53.7] - 2026-07-13

### Added

- **City Configuration Filters**: Added dynamic city configuration filters allowing cities to enable or disable relevant vehicle and stop filter categories.

## [0.53.6] - 2026-07-12

### Fixed

- The filter badge on the phone sheet's settings button keeps its small size.

- **Performance**: Fixed O(N²) nested loops in alert mapping and duplicate fetches in KORDIS GTFS-RT feeds.
- **Map Rendering**: Resolved vehicle duplication on Brno map by deduplicating KORDIS GTFS-RT entities.

## [0.53.0] - 2026-07-07

### Added

- **Glassy Dropdowns & Metro Badges**: Applied glassy theme to header dropdown menus and added high-contrast virtual-board style metro track indicators.

## [0.52.16] - 2026-07-07

### Added

- **Region Switcher Animation**: Added pulse and spin animation to the Earth icon when active region changes.

## [0.52.0] - 2026-07-05

### Added

- **System Status Modal**: Added interactive network status modal displaying data freshness, provider information, and sync state.

## [0.51.0] - 2026-07-04

### Added

- **Smooth Vehicle Animations**: Implemented coordinate and bearing interpolation loops via `requestAnimationFrame` for high-60fps vehicle movement on the map.

## [0.50.7] - 2026-07-01

### Fixed

- The filter badge on the phone sheet's settings button keeps its small size.

- **Departures API Chunking**: Optimized static stop departures payload splitting to eliminate Cloudflare Worker CPU timeouts.

## [0.50.0] - 2026-07-01

### Added

- **Brno Vehicle Metadata**: Added DPMB model and air-conditioning status resolution based on registration number ranges.

## [0.49.7] - 2026-07-01

### Fixed

- The filter badge on the phone sheet's settings button keeps its small size.

- **KORDIS Query Optimization**: Achieved a 45x speedup on KORDIS vehicle queries by requesting required database fields and reducing payload size.

## [0.49.4] - 2026-06-23

### Added

- **Route Shape Visualization**: Added intermediate stop points and start/end terminal markers overlaid on vehicle route lines.

## [0.49.0] - 2026-06-22

### Changed

- **Admin Dashboard**: Moved data explorer tools to `/admin/explorer` and created an `/admin` dashboard.

## [0.48.6] - 2026-06-22

### Added

- **WebMCP Integration**: Integrated WebMCP browser API (`navigator.modelContext`) exposing app tools to AI web agents.

## [0.48.5] - 2026-06-22

### Added

- **AI Discovery (`llms.txt`)**: Added RFC 8288 `Link` header pointing to `llms.txt` for automated agent discovery.

## [0.48.2] - 2026-06-14

### Fixed

- The filter badge on the phone sheet's settings button keeps its small size.

- **Cache Stampede Protection**: Implemented isolate-level Promise caching to prevent CPU limits during concurrent cache-miss requests.

## [0.47.1] - 2026-06-07

### Changed

- **Mobile Detail Drawer**: Replaced Vaul drawer with `@base-ui/react` Sheet for mobile `DetailPanel` views.

## [0.47.0] - 2026-06-06

### Added

- **Shadcn UI Unification**: Fully migrated empty states, card containers, search dropdowns, labels, and buttons to official Shadcn UI primitives.

## [0.46.0] - 2026-06-05

### Added

- **Path-Based Routing**: Replaced query-parameter selection with clean URL paths (`/stop/:id`, `/trip/:id`) and `wouter` browser history.

## [0.45.0] - 2026-06-03

### Changed

- **Separation of Mappers & Services**: Extracted data transformation logic into dedicated static `*Mapper` classes (`AlertsMapper`, `DeparturesMapper`, etc.).

## [0.44.0] - 2026-05-29

### Added

- **Multi-City Architecture**: Introduced `CityAdapter` OOP pattern and unified routing under `/api/[city]/*`.

## [0.43.0] - 2026-05-27

### Changed

- **Zustand Zero-Context Migration**: Replaced React Context providers with granular Zustand stores (`selectionStore`, `viewportStore`, `preferencesStore`, `geolocationStore`, `mapMetadataStore`, `pwaStore`).

## [0.41.4] - 2026-05-19

### Changed

- **Bulk Favorite Departures**: Implemented single-request bulk fetching for favorite stops to eliminate N+1 queries.

## [0.41.0] - 2026-05-17

### Added

- **Automated E2E Testing**: Added Playwright end-to-end testing workflow in GitHub Actions.

## [0.38.0] - 2026-05-12

### Added

- **Substitute Line Branding**: Implemented orange branding (#F29400) for substitute X-lines across badges and maps.

## [0.37.0] - 2026-05-11

### Added

- **Stacked Departure Cards**: Grouped multiple destination variants under single line badges on the departure board.

## [0.36.8] - 2026-05-10

### Added

- **Station-Style Departure Board**: Redesigned departure board into a high-density tabular station layout.

## [0.36.0] - 2026-05-05

### Changed

- **Pipeline Optimization**: Consolidated backend transit handlers and pipeline data structures for improved performance.

## [0.35.0] - 2026-05-03

### Added

- **OpenAPI Type Alignment**: Implemented strict type safety aligned with Golemio OpenAPI specifications.
