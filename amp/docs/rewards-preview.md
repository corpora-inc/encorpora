# Try the rewards loop locally

Rewards are off unless `AMP_REWARDS` says otherwise ([rewards.md](rewards.md)). This runs the design preview (`scripts/design-preview.sh`: the real API in accounts mode, Vite, and the seeded personas) with rewards offered to every class, so a person can earn points in practice, open the market, and go back, on a laptop or a phone.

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

With rewards on, practice shows the learner's avatar and points at the end of the bar. Twenty points earned since the last visit open the market (the default threshold). The class's "market opens" rule applies too.

## 3. Walk the loop

1. Answer correctly. The number rises with each point. An answer given within two seconds of the problem appearing earns nothing, by design.
2. When the ring is full, the badge turns into the way in. Tap it: the visit starts and the hub opens at `/learners/<learner>/market`.
3. Studio and Arcade are one tap each from the hub. Each leads back to the hub with "Market".
4. "Back to practice" ends the visit and returns to the problem that was open. When the visit's ten minutes run out, "Time's up" does the same.

To skip the twenty answers in a demo, give the learner nineteen points directly. The learner's id is in the practice address (`/learners/<learner>/…`):

```sh
psql postgres://amp:amp@127.0.0.1:55490/amp_design_pass -c "
  INSERT INTO amp_reward_ledger(id,learner_id,amount,reason,source_id,policy_version)
  SELECT gen_random_uuid(), '<learner>', 1, 'correct', 'preview:' || gen_random_uuid(), 'rewards-default-v1'
  FROM generate_series(1, 19)"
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

`scripts/design-preview.sh reseed` starts again from fresh personas. To turn rewards off, remove the `AMP_REWARDS` line and restart: practice is then exactly as it was, and every point and item stays in the database for the next time.

## Checks

`npm run test:practice-loop-ui` walks the same loop in a headless browser at 320, 390, 768 and 1280 px, light and dark (needs `AMP_TEST_DATABASE_URL`, a disposable database). Its screenshots go to `artifacts/practice-loop/`.
