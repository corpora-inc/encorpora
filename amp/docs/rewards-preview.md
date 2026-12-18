# Try the rewards loop locally

Rewards are off unless `AMP_REWARDS` says otherwise ([rewards.md](rewards.md)). This runs the design preview (`scripts/design-preview.sh`: the real API in accounts mode, Vite, and the seeded personas) with rewards offered to every class, so a person can bank time in practice, open the market, and go back, on a laptop or a phone.

Everything below runs from `amp/` in a checkout that has the rewards work. Ports are the preview's own (4700 web, 4701 API, 4702 render). 4310 is never used.

## 1. A database and the preview

```sh
npm ci
AMP_DB_PORT=55490 docker compose -p amp-preview up -d database
```

The preview keeps machine-local settings in `$TMPDIR/amp-design-preview/preview.env` (outside the repository). Offer rewards to every class there:

```sh
mkdir -p "${TMPDIR:-/tmp}/amp-design-preview"
echo 'AMP_REWARDS=all' >> "${TMPDIR:-/tmp}/amp-design-preview/preview.env"
scripts/design-preview.sh start      # or: restart, if it was already running
```

Open <http://127.0.0.1:4700/dev/personas>. `AMP_REWARDS` is read when the API starts: after changing it, run `scripts/design-preview.sh restart`.

## 2. Turn rewards on for a class

Either one works. The switch saves at once.

- **A family.** Sign in as **Jonah Pell** (Homeschool family). Settings → Rewards → turn it on. Then open Wren's practice.
- **A class.** Sign in as **Owen Sato** (Teacher, class pilot). Open the class's Settings → Rewards → turn it on. Then, in another browser or a private window, sign in as **A student** (Class student) and practice.

With rewards on, practice shows the learner's avatar and bank at the end of the bar. Each right answer adds a minute (60 points). Ten minutes in the bank open the market (the default entry minimum). The class's "market opens" rule applies too.

## 3. Walk the loop

1. Answer correctly. The badge shows "+60" and the ring fills. An answer given within two seconds of the problem appearing earns nothing, by design.
2. When the ring is full, the badge turns into the way in. Tap it: a session starts and the hub opens at `/learners/<learner>/market`.
3. Studio and Arcade are one tap each from the hub. Each leads back to the hub with "Market". The hub and the studio spend a quarter second of the bank each second; the status line counts the time left.
4. "Save my time" ends the session and returns to the problem that was open, the rest of the bank kept. When the bank runs out, "Time's up" does the same.

To skip the answers in a demo, give the learner nine minutes directly. The learner's id is in the practice address (`/learners/<learner>/…`):

```sh
psql postgres://amp:amp@127.0.0.1:55490/amp_design_pass -c "
  INSERT INTO amp_reward_ledger(id,learner_id,amount,reason,source_id,policy_version,terms_id)
  VALUES (gen_random_uuid(), '<learner>', 540, 'correct', 'preview:' || gen_random_uuid(), 'time-bank-v1', repeat('0',64))"
```

Reload practice; one more correct answer opens the market.

## 4. On a phone

The preview listens on loopback only, by design. To reach it from a phone, serve it over a private network you control: forward an HTTPS address on that network to `127.0.0.1:4700` (Tailscale Serve, for example). Then tell the preview the host it is served on, in the same `preview.env`:

```sh
__VITE_ADDITIONAL_SERVER_ALLOWED_HOSTS=<host>
AMP_ACCOUNTS_TRUSTED_ORIGINS=https://<host>:<port>
```

Run `scripts/design-preview.sh restart`, then open `https://<host>:<port>/dev/personas` on the phone. Never expose the preview through a public tunnel.

## 5. Stop

```sh
scripts/design-preview.sh stop
docker compose -p amp-preview stop
```

`scripts/design-preview.sh reseed` starts again from fresh personas. To turn rewards off, remove the `AMP_REWARDS` line and restart: practice is then exactly as it was, and the bank and every item stay in the database for the next time.

## Checks

`npm run test:practice-loop-ui` walks the same loop in a headless browser at 320, 390, 768 and 1280 px, light and dark (needs `AMP_TEST_DATABASE_URL`, a disposable database). Its screenshots go to `artifacts/practice-loop/`.
