# Project memory

## Product intent & audience

- App is a full rebuild from an exported codebase ("build the same project from code"); source already existed in the workspace, work focused on restoring config/design system and ensuring builds.
- Product domain: an evaluation/coaching platform — screens include dashboard, evaluations, coaching, calibration, exams, and settings.

## Brand personality & voice

- Not yet explicitly characterized; inferred as a professional internal/admin-style tool based on screen set.

## Visual design & UX direction

- Tailwind CSS design system with custom tokens: `boxShadow`, `fonts`, and extended color palettes including `chart`, `sidebar`, `nav`, plus required defaults (`border`, `input`, `ring`).
- Some screens depend on these tokens; removing any causes build failures — keep the full exported token set intact.

## Decisions, constraints & rationale

- Framework: Vite + React; Tailwind config must match the attached/exported version exactly (it's the source of truth for design tokens).
- App expects a Base44 backend; env shows a warning when the Base44 app ID isn't set — data (saved records, sign-ins) won't load without it. Authentication requirements: keep references to sign-in flows and secure storage; never store credentials/tokens in memory or code.
- A Supabase database is already provisioned in the workspace as an alternative data backend option.

## Open questions & assumptions

- Does the user want real data wired up — via Base44 connection details or migration to the provisioned Supabase DB?
- Whether the exported design config should remain the canonical source going forward or be maintained independently.