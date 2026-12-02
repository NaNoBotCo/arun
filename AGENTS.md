# Working on ARUN

Read [CONTRACT.md](CONTRACT.md) before changing an exhibit. Use [HANDOFF.md](HANDOFF.md), [TEAM-HANDOFF.md](TEAM-HANDOFF.md), and the [portal implementation handoff](team/flagship/OBSERVATORY-PORTAL-HANDOFF-2026-12-02.md) for current context. Existing handoffs remain the source for their design constraints and draft tasks.

- Keep links, routes, evidence labels, translation placeholders and offline behavior stable. Distinguish observed data, forecasts, illustrative inputs and mathematical experiments. Preserve provenance, licenses and evidence disclosures.
- Edit sources and rebuild generated site files with the publisher. Read [site/README.md](site/README.md) and the city contract before publication. Do not publish private Phnom Penh evidence or generated private editions.
- From the root use `npm ci`, `npm test`, `npm run build`, `npm run test:site`, and `npm run test:browser`. Set `ARUN_CHROMIUM` to a compatible Chromium executable or install the Playwright browser. For Phnom Penh, also run `npm ci --prefix phnom-penh`, `npm test --prefix phnom-penh`, and `npm run test:browser --prefix phnom-penh`. Report platform-specific constraints and failed checks. Keep incidental generated test results out of unrelated commits.
- Use current GitHub branches and PRs as the shared handoff. Keep each branch focused, record the tested SHA, commands, evidence and outstanding work, and coordinate overlapping changes via PRs. Merge to main publishes Pages. Verify generated content and sibling page impact before merging.

## Tasks and handoffs

Read [team/ai/PROJECT.md](team/ai/PROJECT.md) and the assigned issue first. Resolve the exact base commit, branch, acceptance criteria and authorized scope. If no task has been assigned, ask for it.

- One implementation owner per task. Inspect git state before changes. Leave unrelated edits, secrets and other agents' branches alone. Make the smallest coherent change that satisfies the task. Record the plan of a larger change in the issue before starting.
- Tie claims about tests to actual results. Label untested paths, limitations, mock data and regressions.
- Production deploys, merges, destructive actions, permission changes and added spend need NaN's authorization. A standing authorization from NaN counts for what it names.
- A GitHub issue opened from the task handoff form is the record of an AI coding task. It names the branch or patch, commands and results, changed paths, open problems and one next action, so nobody has to rebuild it from a chat. The team's task list stays in [TEAM-HANDOFF.md](TEAM-HANDOFF.md).
- This repository and its issues are public. Credentials, customer data and private strategy go in the private coordination repository.
- Who takes which work, and when to pass it on: [team/ai/ROUTING.md](team/ai/ROUTING.md).
