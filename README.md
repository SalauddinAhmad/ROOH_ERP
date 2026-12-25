# ROOH School ERP

School ERP for ROOH International School (Uttara, Dhaka): a staff panel (`/staff`) and a guardian/student portal (`/portal`). Self-hosted on the school's own VPS. Live: https://portal.roohschool.edu.bd

This repository is the master copy. A new PC or a new Claude account needs only this repository to continue the work.

## Start here

| You are | Read |
|---|---|
| Setting up a new PC or a new Claude account | [docs/NEW_PC_SETUP.md](docs/NEW_PC_SETUP.md) (Bengali) |
| Claude or another AI | [CLAUDE.md](CLAUDE.md) → [docs/CLAUDE_HANDOVER.md](docs/CLAUDE_HANDOVER.md) → [the school-erp skill](.claude/skills/school-erp/SKILL.md) and its [progress log](.claude/skills/school-erp/references/progress-log.md) |
| A developer | [docs/CODE_STANDARD.md](docs/CODE_STANDARD.md), then [docs/PROJECT_ARCHITECTURE.md](docs/PROJECT_ARCHITECTURE.md) |
| Looking for a document | [docs/README.md](docs/README.md) |

## Run it

Needs Git, [Bun](https://bun.sh) and Node.js. No local database is needed: without one, login uses the demo accounts.

```sh
bun install
bun run dev --port 8080 --strictPort
```

| Check | Command |
|---|---|
| Everything below except the build | `bun run check` |
| Tests | `bunx vitest run` (not `bun test`) |
| Typecheck | `bunx tsc --noEmit` |
| Production build | `NITRO_PRESET=node-server bunx vite build` (PowerShell: `$env:NITRO_PRESET='node-server'; bunx vite build`) |

## Rules that matter most

- **A push or merge to `main` deploys the live site.** Work on a branch and merge only with the owner's approval.
- Never force-push or rewrite pushed history.
- Never commit secrets or real school data. `.env` exists only on the VPS.
- Status: the screens and business rules are built, but most module data still lives in the browser. Only staff login uses the server database. See [docs/KNOWN_ISSUES.md](docs/KNOWN_ISSUES.md).
