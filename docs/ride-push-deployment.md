---
---

# Push deployment

My trips alerts and disruption notifications reach a locked phone only through Web Push, sent by the `departs-ride-push` Worker. This guide adds it to a deployment that already runs the app ([Production deployment](./deployment.md), steps 1–4). [Push notifications](./ride-notifications.md) explains how it works.

The Worker is optional. Without it, My trips alert only while the app is open, and turning on disruption notifications fails with a message.

## What gets deployed

Each trip, and each city's disruption subscriptions, is watched by a Durable Object, which only a Worker can define. Pages reaches it through bindings, so the Worker has no public address (`workers_dev` and `preview_urls` are off in `workers/ride-push/wrangler.toml`).

| Part | Lives in | Deployed by |
| ---- | -------- | ----------- |
| `/api/<city>/ride` and `/api/<city>/disruptions` endpoints, app, service worker | Pages project | Pages Git integration |
| `RideWatch`, `DisruptionWatch` and `PushQuota` Durable Objects | `departs-ride-push` Worker | Workers Builds (step 4) |

## 1. VAPID keys

VAPID keys sign every push, so push services know it comes from you. Generate the pair once:

```bash
npm run vapid
```

- The private key goes to `workers/ride-push/.dev.vars` (git-ignored). Keep it there and in the Worker's secrets, nowhere else.
- The public key replaces `VAPID_PUBLIC_KEY` in `shared/site.ts`, which the app and the Worker both read. Commit it.
- Changing the keys later invalidates every existing subscription, so the script refuses to run while `.dev.vars` already holds a key.

The Worker takes its other settings from `shared/site.ts` as well: it reads `/api` from `URL` and sends `CONTACT_EMAIL` as the push contact ([Production deployment, step 2](./deployment.md#2-fork-the-app-and-set-your-site)).

## 2. First deploy

Deploy the Worker with the private key from step 1:

```bash
npx wrangler deploy -c workers/ride-push/wrangler.toml --secrets-file workers/ride-push/.dev.vars
```

This creates the Worker and its three Durable Object namespaces, with SQLite storage, which the free plan includes.

**Check:** `npx wrangler secret list -c workers/ride-push/wrangler.toml` lists `VAPID_PRIVATE_KEY`.

## 3. Bind it to Pages

Pages > `<project>` > Settings > Bindings > Add > **Durable Object**. Add two, each for both Production and Preview:

| Variable name | Durable Object namespace |
| ------------- | ------------------------ |
| `RIDE_WATCH` | `departs-ride-push_RideWatch` |
| `DISRUPTION_WATCH` | `departs-ride-push_DisruptionWatch` |

`PushQuota` needs no binding: only the two watches call it. The bindings apply from the next Pages deployment; until then the endpoints answer 503.

## 4. Deploy automatically

Workers & Pages > `departs-ride-push` > Settings > Build > **Connect** your fork:

| Setting | Value |
| ------- | ----- |
| Production branch | `master` |
| Build command | empty |
| Deploy command | `npx wrangler deploy -c workers/ride-push/wrangler.toml` |
| Preview builds | off |
| API token | *Create new token* |
| Build watch paths, include | `functions/_workers/**`, `functions/_core/push/**`, `functions/_domain/rides/**`, `functions/_domain/disruptions/**`, `functions/_core/config.ts`, `functions/_core/types.ts`, `shared/**`, `workers/**`, `package.json`, `package-lock.json` |

- `-c` points at this Worker's config; the root `wrangler.toml` belongs to the Pages project.
- The watch paths build the Worker only when its code or its dependencies change.
- The secret from step 2 persists across builds.

## 5. Check it end to end

1. Open the app as an installed PWA on iOS, or in desktop Safari or Chrome.
2. Open a running vehicle, tap **Take this trip**, pick an exit two or three stops ahead, confirm and allow notifications.
3. Run `npx wrangler tail departs-ride-push`.

The tail shows an alarm every 15–90 s, then a line like `{"push":"next","trip":"…","status":201}` one stop before the exit. `201` means the push service accepted the push. The notification arrives even with the screen locked.

For disruptions, pin a line in a city with service alerts and turn on **Disruptions on my lines** in Settings. `POST /api/<city>/disruptions` answers 200, and the next new incident on that line logs `{"push":"disruption","status":201}`.

## Operating it

- **Previews:** a preview deployment talks to the production Worker, so a change to the Worker reaches previews only after it is merged. To test one first, deploy it by hand with the deploy command from step 4.
- **Compatibility:** the Pages endpoints and the Worker deploy separately. A change to the message between them (`RideWatchRequest`, `DisruptionWatchRequest`) must keep accepting the old shape until both are out.
- **Logs:** see [Debugging](./ride-notifications.md#debugging).
- **Stored data:** see [Privacy](./ride-notifications.md#privacy).
