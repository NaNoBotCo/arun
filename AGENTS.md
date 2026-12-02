# Working on ARUN

Read [CONTRACT.md](CONTRACT.md) before changing an exhibit. Use [HANDOFF.md](HANDOFF.md), [TEAM-HANDOFF.md](TEAM-HANDOFF.md), and the [portal implementation handoff](team/flagship/OBSERVATORY-PORTAL-HANDOFF-2026-12-02.md) for current context. Existing handoffs remain the source for their design constraints and draft tasks.

- Keep links, routes, evidence labels, translation placeholders and offline behavior stable. Distinguish observed data, forecasts, illustrative inputs and mathematical experiments. Preserve provenance, licenses and evidence disclosures.
- Edit sources and rebuild generated site files with the publisher. Read [site/README.md](site/README.md) and the city contract before publication. Do not publish private Phnom Penh evidence or generated private editions.
- From the root use `npm ci`, `npm test`, `npm run build`, `npm run test:site`, and `npm run test:browser`. Set `ARUN_CHROMIUM` to a compatible Chromium executable or install the Playwright browser. For Phnom Penh, also run `npm ci --prefix phnom-penh`, `npm test --prefix phnom-penh`, and `npm run test:browser --prefix phnom-penh`. Report platform-specific constraints and failed checks. Keep incidental generated test results out of unrelated commits.
- Use current GitHub branches and PRs as the shared handoff. Keep each branch focused, record the tested SHA, commands, evidence and outstanding work, and coordinate overlapping changes via PRs. Merge to main publishes Pages. Verify generated content and sibling page impact before merging.
