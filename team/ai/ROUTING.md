# Routing between agents

From the portable AI handoff kit, version 1.0, 2 December 2026.

- ChatGPT chat: research, reuse across products, strategy, product discovery, user-facing review, design direction, architecture decisions, small prototypes. GitHub tools where available. A claim of a test run needs evidence.
- Codex: default candidate for bounded implementation, tests, CI, refactors and review, when included capacity and environment suit. Cloud for reproducible repository tasks when local disk is short.
- Claude Code: work that benefits from its existing environment, project context, specialized tools or high throughput, and difficult tasks Codex cannot complete economically. Cloud is also an option.
- Another model: independent review of high-risk work, or rescue after two different unsuccessful attempts with no new evidence. Small patches do not get an automatic review.
- Human: product tradeoffs, irreversible changes, production approvals, on-device UX, field validation. Stop and ask when permissions, safety, sensitive data, spend or scope are unclear.

A task stays with its agent while it makes measurable progress. Route by access, context, verified capability, risk and remaining capacity, and prefer the lowest-cost suitable executor. Two agents do the same work only in an approved, isolated comparison. More than two transfers of one task need human approval. Transfer at a stable, recorded checkpoint.

## Two-week measurement

Log accepted tasks, usage, hands-on minutes, elapsed time, rework, failed tasks and escaped defects in `usage-log.csv` in NaNoBotCo/mac-only. Compare similar kinds of task. Label missing and approximate values. Extra monthly subscription cost divided by human hours saved is one measure. Subscriptions do not change in the middle of a critical release.
