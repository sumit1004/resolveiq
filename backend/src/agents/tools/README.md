# Agent Tools (Planned)

This directory will store narrow, allowlisted deterministic backend tools exposed to AI agents.
Agents will never execute arbitrary SQL, shell commands, or unrestricted network requests.
Every tool invocation will be schema-validated with Zod and logged in `agent_logs`.
