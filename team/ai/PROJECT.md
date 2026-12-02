# Project record

- Project / repository: ARUN, NaNoBotCo/arun (public)
- Canonical records: [README.md](../../README.md), [CONTRACT.md](../../CONTRACT.md), [HANDOFF.md](../../HANDOFF.md), [TEAM-HANDOFF.md](../../TEAM-HANDOFF.md), [site/README.md](../../site/README.md)
- Product and audience: static pages about Phnom Penh and the tools behind them, in English, Khmer and Thai. Audience: not recorded here yet.
- Requirements: the first list in [AGENTS.md](../../AGENTS.md) and [CONTRACT.md](../../CONTRACT.md)
- Live: https://nanobotco.github.io/arun/, served by GitHub Pages from `docs/` on `main`. A merge to `main` publishes.
- City page source: branch `touch-draft`, draft PR 7
- Build and test, run 2 December 2026 on macOS, Node 24.7.0: `npm ci`, `npm test` (303 pass, 0 fail), `npm run build` (built), `npm ci --prefix phnom-penh`, `npm test --prefix phnom-penh` (91 pass, 0 fail)
- Not run on that date on macOS: `npm run test:site`, `npm run test:browser`, `npm run test:browser --prefix phnom-penh`. Cloud results, with failures, are in HANDOFF.md.
- Data, simulated and observed: the Evidence page, [NOTICE.txt](../../NOTICE.txt) and `phnom-penh/README.md`
- Sensitive information: private repository NaNoBotCo/mac-only. The private Phnom Penh evidence file is with the owner.
- Human owner and release approver: NaN
- Known constraints and risks: HANDOFF.md, "Verification and next work"
- Last verified: 2 December 2026, commit d0102c9
