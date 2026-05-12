# Agent Guidelines

The authoritative source of project rules for AI coding agents is the
ratified KhapAI constitution at:

**`.specify/memory/constitution.md`**

That document is the single source of truth. Before making any non-trivial
change, read it in full and follow it. It defines:

- Core principles (modular plugin architecture, layer boundaries, MCP-first,
  type/Zod safety, channel-agnostic input incl. voice, safe execution with
  explicit confirmation, privacy & logging hygiene)
- Technology stack, required environment variables, repository layout
- Plugin contract interface and required plugin input shapes
- MCP tool naming convention
- Application error taxonomy (`AppErrorCode`)
- Definition of Done, MVP implementation order
- Confirmation policy and logging boundaries
- Governance and amendment procedure

If a user request conflicts with the constitution, surface the conflict
before implementing — do not silently break architectural boundaries.

For feature-specific guidance, read the current spec and plan under
`specs/<feature>/` (created by the `/speckit-specify` and `/speckit-plan`
workflows).
