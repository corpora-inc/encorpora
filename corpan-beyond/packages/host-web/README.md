# @corpan-beyond/host-web

The reference web host: the engines running end to end in a browser, built
the house way so its screens are ready to move into a product when an
integration decision is made. React 19, TypeScript, the shared `@corpora/ui`
house parts (compiled from `ui/parts/src`), and one real URL per screen.

What it demonstrates, in flow order:

1. **Profile** (`/`): native and known languages typed as `LearnerProfile`;
   heritage background is marked sensitive on the screen itself.
2. **Onboarding** (`/onboarding`): `routeOnboarding` picks the on-ramp and
   shows its evidence basis.
3. **Placement** (`/placement`): the adaptive staircase; converged bands seed
   savings credit, labeled seeded rather than mastered.
4. **Plan** (`/plan`): the merged plan with every claim wearing its evidence
   grade, experiment flags named, pace copy as expectation only. This screen
   is the engine's auditable reasoning, not learner copy.
5. **Session** (`/session`): the grammar lesson variant with its own grade,
   FSRS-scheduled cards (drills, grammar, placement-credited reviews), and
   perception trials that resolve audio from bank manifests or degrade to
   bank-pending without crashing.
6. **Data** (`/data`): the append-only decision record, JSONL and
   srs-benchmark exports, and the consent-gated sync preview proving the
   field allowlist.

Audio banks are resolved from object storage via `src/app/banks.ts`; a local
mirror under `public/` (gitignored) serves them in dev.

Run it from `corpan-beyond/`:

```bash
npm run dev --workspace @corpan-beyond/host-web
```

Gates: `npm run tsc` and `npm test`, from `corpan-beyond/` or this package.
