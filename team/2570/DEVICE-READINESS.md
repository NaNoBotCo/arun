# ARUN device readiness — design contract, not a deployed control plane

Assume many independently owned environmental sensors and authorized cameras will eventually be connected. The public UI stays a map with contextual evidence and one temporal control. A device is not a new top-level menu.

## Separate three planes
1. Observation: read-only adapters ingest environmental measurements and privacy-preserving aggregate camera-derived observations. Record event time, received time, clock uncertainty, source/device pseudonymous ID, location precision, unit, calibration, quality, sequence, firmware/algorithm version, and provenance receipt. Distinguish archived photograph, live authorized measurement, forecast, simulated stream, and no data. Never substitute one silently.
2. Simulation: all hypothetical device placement and setting changes happen in a separate namespace; no real device endpoint, credential or command is reachable by simulation. Past date selection means replay; future date means forecast/scenario; neither sends device commands.
3. Control: private authorized operator surface only, separate authentication and least-privilege capabilities. Never grant control merely because a sensor appears on the map. Public clients receive no device credentials or direct control URLs.

## Adapter boundary (proposed)
Device descriptor: stable opaque device_id, owner scope, declared capabilities, measurement types, health, supported configuration ranges, last contact, privacy policy, configuration revision. Observation envelope: device_id, metric, unit, value, observed_at, received_at, clock_uncertainty_ms, quality, sequence, source_revision, evidence_id. Raw source retention is restricted and policy-controlled. Public export uses approved aggregates, never raw identifiable camera imagery, private device addresses or personal traces.

Command intent: command_id, authorized actor/service, device_id, allowlisted operation and bounded parameters, expected config revision, expiration, idempotency key, reason, approval requirements. Validate on server before forwarding. Require explicit confirmation for physical effects; deny unknown capability, stale state, expired request, unauthorized scope or unsafe parameter. Separate accepted, applied, failed, expired, unknown and independently verified status. Never infer success from a network acknowledgement alone. Provide local override, rate limits, circuit breaker and recovery. Do not allow commands from URL parameters, public share links, forecasts, camera imagery, model output or replay.

Every command intent, decision, acknowledgement, observed effect and rollback is an append-only temporal evidence event, with separately governed access. Keep the distinction between when a command was issued, received, applied and confirmed. Ledger commitments must not expose secrets or personal data. Sensor clocks can drift; preserve uncertainty, never invent precision.

## Initial pilot assumptions
Start with a small owned/consented river, rain or air sensor cohort and read-only telemetry. Use simulated camera feeds or archived public imagery for demos; label accurately. Future camera processing should prioritize coarse counts and environmental features at the edge; no identity recognition, cross-camera person tracking, targeting or covert monitoring. Camera operation restricted to authorized devices and approved non-person-targeting tasks; no public camera steering. Do not promise control of third-party devices.

## Interaction
Tap a river or sensor to see one current reading with source/date/quality. Tap the existing date to jump within supported coverage. More details reveal receipts and calibration. Authorized operators can access a separate contextual device action surface only in current live mode; replay is read-only. No new global buttons. Missing data is explicit. Keep one primary time control; the date picker is the calendar-scale part of it.

## Release gates
Threat model and ownership review; isolated test devices; replay cannot issue commands; stale/offline/revoked permissions fail closed; duplicate commands cannot repeat effects; calibration and clock-drift tests; privacy review; physical safety and manual override tests. No production control enabled in this PR. This is a contract for future engineering, not a claim of operational sensor or camera access.
