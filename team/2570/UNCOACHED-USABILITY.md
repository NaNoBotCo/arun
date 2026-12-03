# ARUN — uncoached usability gate
2 December 2026. Companion to SIMPLICITY.md and PITCH-READINESS.md. Owner proposed: Michael (PM); Beer recruits and coordinates language review; Wai Tun fixes interaction defects; agents implement and verify. No instruction prerequisite. Optional guidance remains available.

## Rule
If a user cannot discover a meaningful action, treat it as a product defect rather than a training problem. Do not remove accessibility help, context, evidence qualifications, error recovery or the optional tour. Do not add a tooltip or tutorial until the team has considered fixing the underlying affordance. No automatic idle hints until repeated observed confusion establishes a specific need. Any later hint must be local, non-blocking, dismissible, translated and never infer a user's abilities or collect personal telemetry by default.

## Michael's 20-minute session
Use a staging URL built from a recorded commit, not the old public site. Recruit five people who have not seen the new version, preferably including a Khmer speaker and an ordinary Android user. Test separately. Consent to anonymous observation; no video without permission. Record device, browser, language, connection, commit and whether they have seen ARUN before. Give only the URL. Start timing when the page is usable, and separately measure page load. Say: "This is a new app. Explore it as you normally would. Tell me what you notice." Allow 60 seconds of free exploration; do not explain controls or point at the screen.

Then offer the following outcome prompts, one at a time. They are test goals, not instructions about how to use the app. Start each timer after asking. If the person asks for help, record the exact request first, allow up to 60 seconds, then help if desired; classify the task as assisted, not failed by the person. Stop immediately if they feel dizzy or distressed.

| Task | Unassisted success | Target |
|---|---|---|
| Find Phnom Penh | Opens city from home | 10s |
| Find a trustworthy dated fact | States one reading, date, source; can reach evidence | 30s |
| Explore a different time | Changes selected time and notices effect; can return to Now | 30s |
| Pick a thing in the city | Opens its contextual card and closes it | 30s |
| Explore a forecast | Describes what is measured vs predicted vs simulated | 60s |
| Find help if wanted | Can locate optional tour without being sent there automatically | 30s |
| Return | Back/close reaches prior state without lost orientation | 15s |

After tasks, ask what they thought the app did, where they hesitated, and what they wanted to touch next. For partner-like participants, ask what a data center might add; do not pitch or prime the answer.

## Record one row per task per participant
Use P01 through P05, no real names or contact details. Fields: participant code, build SHA, device/browser, language, task, seconds, result (unassisted / assisted / not completed / skipped), first action, wrong taps, exact help request, recovery, discomfort, proposed defect ID. Record optional guide usage separately; choosing help is not a character flaw.

Gate: at least four of five unassisted for each primary task (city, evidence, time, contextual card, return); no critical confusion about measured vs predicted vs simulated; no unsolicited camera movement; all participants can recover from normal exploration. Report individual counts and repeat with a fresh sample after fixes; five is a directional usability sample, not statistical proof. Use no target for subjective delight until actual responses are collected.

## Triage
P0: incorrect interpretation of evidence or dangerous action, trapped state, lost primary task, accessibility blocker, unrequested movement causing discomfort. P1: repeated hesitation, wrong first tap, invisible feedback, unnecessary choices. P2: isolated cosmetic complaint. Assign each defect to a reproducible action and one owner. Prefer visible signifiers, immediate feedback, reversible actions and in-context detail over instructions. Add a regression check where technically possible; real-device and human testing are distinct from automated checks.

## Implementation snapshot
City companion #43 makes the tour and cinematic arrival opt-in, preserves existing city/calendar/water/evidence and hides inactive desktop steps. Adds a grip to the timeline's existing playhead, visible focus on its canvas for the native range input, and press feedback on existing controls. Browser acceptance now checks calm arrival, optional tour and native keyboard time change. These changes are source-only; no new full build or device result is claimed. Michael's session has not been conducted. User approval here authorizes implementation of the protocol, not an assumption that Michael has accepted or carried out the assignment.
