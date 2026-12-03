# 2. Consent as an append-only ledger

Status: accepted, 2026-12-02

## Context

UK GDPR and PECR need proof of what each guest agreed to, when, and with what wording, per channel.

## Decision

`consents` is insert-only (a trigger blocks updates and deletes). Current state is the latest row per guest and
channel. Only the guest can record consent, through `set_consent()`; staff cannot grant it on their behalf.

## Consequences

Full history for audits and complaints. Deleting a guest cascades to their consent rows, which satisfies erasure.
