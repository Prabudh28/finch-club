# 1. Multi-tenancy with Postgres row-level security

Status: accepted, 2026-12-02

## Context

The product should serve many pubs from one deployment, on a free hosting tier, with no server of our own.

## Decision

Every business table carries `venue_id`. Supabase Postgres row-level security decides what each request can see,
using `has_venue_role(venue_id, min_role)`. Column grants stop roles from editing fields they should not touch.

## Consequences

Security lives next to the data and is tested in SQL (`supabase/tests`). Front ends can talk to the database
directly with the public anon key. Policies must be reviewed with every new table.
