---
---

# Push notifications

The app sends two kinds of Web Push, both from the `departs-ride-push` Worker:

- **[My trips](#my-trips)**: before the trip a rider takes leaves their stop (or is cancelled), one stop before their exit, and on arrival.
- **[Disruptions](#disruption-notifications)**: a new disruption on a line the user pinned.

With the screen locked the app is suspended, so only pushes from the server get through. While the app is open, My trips alert by themselves too. [Push deployment](./ride-push-deployment.md) covers setting this up.

## Shared parts

| Piece | Where | Role |
| ----- | ----- | ---- |
| Subscription | `src/lib/push.ts` | One push subscription per device for both kinds. `preparePush` finds the push manager early, so a tap can subscribe before any `await`: Safari asks for permission only from the tap itself |
| Endpoint handler | `functions/_cities/pushRoute.ts`, `functions/_core/push/pushSchemas.ts` | Behind both endpoints: validates the request and hands it to the Durable Object |
| Watch base | `functions/_workers/PushWatch.ts`, `functions/_core/push/watch.ts` | What both Durable Objects share: taking requests, sending pushes, reading our `/api`, asking the quota |
| Daily quota | `functions/_workers/PushQuota.ts`, `functions/_core/push/quota.ts` | Counts new registrations per IP address |
| Push sender | `functions/_core/push/webPush.ts` | VAPID signing (RFC 8292), payload encryption (RFC 8291) and the message format, with WebCrypto only |
| Worker | `functions/_workers/ridePush.ts` | Hosts the three Durable Objects; has no public address |
| Service worker | `public/push-sw.js`, imported into the app's service worker | Shows the notification in browsers without Declarative Web Push, sets the icon badge, opens `navigate` on a tap |

### Shared safeguards

| Safeguard | Value |
| --------- | ----- |
| Push endpoint | `https` on a known push service (`PUSH_SERVICE_HOSTS`) |
| Subscription keys | a P-256 point and a 16-byte secret |
| Request body | 16 KB |
| New registrations per IP address | 60 trips a day over all cities and 20 disruption subscriptions a day per city, then 429. An IPv6 address counts by its /64. Renewals don't count |

The limits live in `PUSH` in `functions/_core/config.ts`; the daily quota applies on top of the zone's [rate limit](./edge-settings.md#rate-limiting).

Anyone can call the endpoints, but a subscription only reaches the device that owns it: its endpoint is unguessable and the push is encrypted for its keys. Removing a registration needs its endpoint.

## My trips

### How it works

```mermaid
sequenceDiagram
    participant App as App (browser)
    participant API as Ride endpoint
    participant DO as RideWatch (per trip)
    participant Detail as Vehicle detail API
    participant PS as Push service

    App->>App: take or save a trip, pushManager.subscribe()
    App->>API: add (subscription, trip, boarding stop + lead, exit, texts)
    API->>DO: add rider, set alarm
    loop until the rider is done
        DO->>Detail: delay and last passed stop
        Detail-->>DO: live detail
    end
    DO->>PS: "soon" the lead time before the departure (or "cancelled")
    DO->>PS: "next" one stop before the exit
    DO->>PS: "arrived" at the exit, rider dropped
    PS-->>App: notifications, even with the screen locked
    App->>API: remove (trip ended in the app)
```

Each rider only moves forward through phases: `remind` (waiting to send the boarding reminder), `board` (waiting for the vehicle to leave the boarding stop), `ride` (watching the exit), `near` (`next` sent), `done`.

1. **Register.** Saving a trip sends the subscription, the boarding stop with its timetable departure and lead time, the exit (none when riding to the end), the trip's page and the texts in the user's language. A later save that changes what is pushed replaces the registration. If that fails, the earlier one is withdrawn and the app alerts only while open.
2. **Boarding reminder.** Checks start 10 minutes before the reminder is due, then halve the time left, at most every 30 s. `soon` goes when the predicted departure (timetable plus live delay) minus the lead is within 30 s; without live data it goes by the timetable. `cancelled` goes instead if the feed reports the trip cancelled. If the vehicle has already left the stop, nothing is sent.
3. **Exit watch.** Once boarded, the alarm wakes every 15 s while the rider is within two stops of the exit and every 90 s otherwise. `next` goes once the vehicle has passed the stop before the exit, `arrived` at the exit or the trip's last stop, even if `next` was missed. Without a live position no exit alert is sent.
4. **End.** Ending a trip in the app, or saving it with nothing to push, withdraws the rider. A withdrawal that failed (offline) is retried at the next start and when back online, for up to a day. With no riders left the Durable Object deletes its storage and stops waking.

The exit watch needs only the last passed stop, not a delay, so it works the same in every city.

While the app is open the push still arrives as a system notification, and the app itself adds only a toast and a vibration.

### Parts

| Piece | Where | Role |
| ----- | ----- | ---- |
| Save and register | `src/hooks/features/useMyTripActions.ts` | Saves the trip and registers it on the same tap |
| Withdraw | `src/hooks/features/useRidePush.ts` | Withdraws a trip that ended or has nothing to push any more |
| Endpoint | `functions/api/[city]/ride.ts` | `POST /api/<city>/ride` |
| `RideWatch` Durable Object | `functions/_workers/RideWatch.ts`, logic in `functions/_domain/rides/watchRun.ts` | One per trip: holds its riders, wakes on an alarm, reads the trip's live detail, sends the pushes |
| Rules | `functions/_domain/rides/`: `tripWatch.ts`, `departureAlert.ts`, `rideAlert.ts`; `shared/rides.ts` | Rider phases, when the boarding reminder is due, when the vehicle left a stop |

### Limits

Set in `RIDE_PUSH` in `functions/_core/config.ts`.

| Limit | Value |
| ----- | ----- |
| Riders per trip | 50; a full trip drops the last to join from the address holding the most places. When every address holds its share, the newcomer gets a 409 and their app alerts by itself |
| Boarding departure | from 4 h ago to 21 h ahead, otherwise 400 |
| Rider lifetime | 4 h from the departure (or from first registering, when already aboard); registering again doesn't extend it |
| Trip id that never answered (made up) | given up after 2 reads |
| Detail reads failing | retried with backoff from 30 s up to 5 min, the trip given up after 1 h |
| Vehicle without a live position after it had one | given up after 10 min |
| Push refused for a while (429, 5xx, no answer) | retried 5 times, then that alert is given up |
| Push refused for good (any other error, such as 404 or 410) | the rider is dropped |

## Disruption notifications

### How it works

A disruption is an incident that has started and not ended; one without an end that started over 7 days ago is stale. The alerts badge, the home sheet and the pushes share this rule (`alertPhase` in `shared/alerts.ts`).

1. **Turn on.** The switch, in Settings or in the alerts view, subscribes from the tap and registers the pinned lines. It is offered in every region, since it covers the pinned lines of all; only regions with an alerts feed (`hasAlerts` in `shared/cities.ts`) are registered.
2. **Keep in step.** The app sends a city's lines again when the pins, the language or the subscription change, and once a week to renew the server's 60-day expiry. Unpinning a city's last line removes the city.
3. **Watch.** The city's Durable Object reads its alerts every 5 minutes, as often as the API caches them, and pushes each incident that became current to the subscribers whose lines it names. The first read only records what is already running, and an upcoming incident is pushed when it starts.
4. **Lost subscription.** If the browser dropped the subscription while permission stands, the app subscribes again by itself. If permission is gone, it turns the switch off and says so: a switch that reads on must mean pushes can arrive.
5. **Turn off.** The app withdraws every city the server still holds, retrying a failure when back online and at the next start.

Each push carries the count of current incidents on the subscriber's lines in that city for the app icon. The app replaces it with the selected city's count at every alerts read and on every return to it, since an ended incident cannot be pushed away. With pins in two cities the icon therefore shows one city's count, not their sum.

### Parts

| Piece | Where | Role |
| ----- | ----- | ---- |
| Switch | `src/components/Alerts/DisruptionPushToggle.tsx` | Shared by Settings and the alerts view |
| Line keys | `src/domain/alerts/pushKeys.ts` | Each pinned line with every id and name its alerts may use, so the Worker needs no routes table |
| Sync | `src/domain/alerts/pushSync.ts`, `src/hooks/features/useDisruptionPush.ts` | Works out which cities need an add or a removal, carries it out one step at a time, and sets the icon badge |
| Endpoint | `functions/api/[city]/disruptions.ts` | `POST /api/<city>/disruptions` |
| `DisruptionWatch` Durable Object | `functions/_workers/DisruptionWatch.ts`, logic in `functions/_domain/disruptions/watchRun.ts` | One per city: holds the subscribers, polls the alerts, sends the pushes |

### Limits

Set in `DISRUPTION_PUSH` in `functions/_core/config.ts` and `DISRUPTION_PROTOCOL` in `shared/alerts.ts`.

| Limit | Value |
| ----- | ----- |
| Pinned lines per subscription | 80, each with up to 8 keys |
| Subscribers per city | 5,000; a full city drops its newest subscription, so a flood only churns itself |
| Pushes per subscriber | 3 per alerts read; more incidents at once only show in the badge |
| Pushes per alarm | 40 including the alerts read (the free plan allows 50 subrequests); the rest follow from the next alarm a second later |
| Subscription lifetime | 60 days without renewal; lapsed ones are skipped at once and swept daily |
| Subscription the push service no longer knows (404, 410) | dropped |
| VAPID key missing | the watch runs on without sending, so subscribers survive a bad deploy; incidents that start meanwhile are not pushed later |

## Message format

Pushes use **Declarative Web Push** (`web_push: 8030`). Safari on iOS and macOS 18.4+ shows these without running the service worker, which makes them more reliable. Other browsers hand the same JSON to `push-sw.js`, which shows it the same way.

My trips:

```json
{
  "web_push": 8030,
  "notification": {
    "title": "Get off at the next stop",
    "body": "Trutnovská",
    "navigate": "https://departs.app/prague/trip/58_1865_250714/service-0-8518",
    "tag": "ride-own:58_1865_250714",
    "requireInteraction": true,
    "renotify": true,
    "vibrate": [300, 150, 300, 150, 600]
  }
}
```

Disruptions:

```json
{
  "web_push": 8030,
  "notification": {
    "title": "Disruption: 9, 22",
    "body": "Accident at Anděl, trams diverted",
    "navigate": "https://departs.app/prague?alert=<alert guid>",
    "tag": "disruption:<alert guid>"
  },
  "app_badge": 2
}
```

- **`title`, `body`**: the app sends its texts already translated; the server fills in only the minutes left (`{min}`) and the matched lines (`{lines}`).
- **`navigate`**: the trip's page, or the city with `?alert=<guid>`, which `useAlertDeepLink` opens as the expanded alert. Always on the origin the device registered from.
- **`tag`**: a new notification replaces the one with the same tag. A trip has one tag for its boarding alerts and one for its exit alerts, so `arrived` replaces `next` and two trips never replace each other.
- **`requireInteraction`, `renotify`, `vibrate`**: per alert in `RIDE_PUSH.ALERT_OPTIONS`; Android and desktop Chrome honour them, iOS ignores them.

## Costs on the free plan

- **Durable Objects** have 100,000 requests a day of their own; Workers and Pages Functions share another 100,000.
- **A trip** takes roughly 15–30 alarms, each reading `/api/<city>/vehicle-detail` once.
- **A city with disruption subscribers** takes 288 alarms and 288 `/api/<city>/alerts` reads a day, whatever the number of subscribers. A poll with nothing new writes nothing to storage.
- **CPU**: an alarm takes 1–2 ms and the detail read 3–8 ms, under the 10 ms limit.

## Privacy

| Stored for | What | How long |
| ---------- | ---- | -------- |
| My trips | The push endpoint and its keys, the trip, the boarding and exit stops, the alert texts | until the trip ends, at most 4 h after the departure |
| Disruptions | The push endpoint and its keys, the pinned lines, the notification title | until turned off, or 60 days without renewal |
| Daily quota | A hash of the IP address under a random salt that changes daily, never the address itself | at most 2 days; a rider keeps theirs while stored |

Logs carry the trip id and the push status, never the endpoint. Pushes are encrypted for the device, so the push service only delivers them.

The privacy policy (`legal.privacy` in the locale files) describes this. Update it, and `LEGAL_UPDATED` in `shared/site.ts`, when what is stored changes.

## Debugging

- `npx wrangler tail departs-ride-push` streams alarms and their `{"push": …, "status": …}` lines. Status `201` means the push service accepted the push.
- `npx wrangler pages deployment tail --project-name <project>` streams the `/api/<city>/ride` and `/api/<city>/disruptions` requests.
- To run it locally, see [Local development](./local-development.md#push-locally).
