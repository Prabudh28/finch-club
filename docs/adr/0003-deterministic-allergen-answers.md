# 3. Allergen answers are deterministic, not generated

Status: accepted, 2026-12-02

## Context

A wrong allergen answer can cause serious harm. Language models can be confidently wrong.

## Decision

Allergen facts come only from a manager-approved, complete 14-allergen matrix. The wording is produced by
`answerAllergenQuestion()` in `@club/core` and must be shown verbatim; the AI concierge may find dishes but may not
phrase allergen safety. Any edit to a dish's allergens withdraws its approval in the database.

## Consequences

Answers are less conversational but auditable and testable. Unapproved dishes are hidden by allergen filters (fail closed).
