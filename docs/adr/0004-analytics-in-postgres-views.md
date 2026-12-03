# 4. Analytics as layered Postgres views

Status: accepted, 2026-12-02

## Context

Managers need retention, funnel and lifetime-value numbers. A separate warehouse is overkill for one pub on a free tier.

## Decision

Raw tables act as the bronze layer. `analytics.guest_lifecycle` is the silver layer (one row per guest). Gold views
(`cohort_retention`, `daily_funnel`) feed the console. Views use `security_invoker` so row-level security still applies.

## Consequences

No extra infrastructure. If volume grows, the same models can move to dbt on a warehouse with little change.
