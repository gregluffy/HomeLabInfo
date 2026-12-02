# HomeLabInfo: notes for coding agents

HomeLabInfo is a self-hosted homelab dashboard: network scanning and DHCP discovery, a topology
map, a House Layout editor, and Docker container monitoring through agents.

## It's a public app

HomeLabInfo is used by many people on many different setups, not only the owner's homelab.
Changes are welcome anywhere, including network scanning, but they must be careful, safe and
tested:

- Build for everyone (generic defaults, not one person's house or network).
- Add or extend tests for behavior changes, and keep logic testable (pure functions over I/O).
- For scanning and networking, think through the setups people run: Proxmox hosts with vmbr
  bridges, VMs, several NICs, Docker bridge networks, host-network containers, routed VLANs.
  A change must not regress any of them.

## Layout

| Path | What |
|---|---|
| `backend/` | ASP.NET Core API (.NET 10, EF Core + SQLite). Tests in `backend/Tests` (xUnit) |
| `frontend/` | Next.js 16 app. Read `frontend/AGENTS.md` first: this Next.js differs from older versions |
| `agent/` | The VM/Docker agent that reports host metrics and containers to the hub |
| `Dockerfile` | Combined image (backend + frontend), published as `gfountopoulos/homelabinfo` |
| `scripts/release.sh` | Builds, publishes and tags a release (see `RELEASING.md`) |

## Checking your work

- Backend: `dotnet test backend/Tests/HomeLabInfo.Api.Tests.csproj`
- Frontend: `cd frontend && npm run lint && npm run build` (lint must stay at 0 problems)
- Run the API for real from an empty scratch directory (the SQLite DB is created relative to the
  working directory); see `.claude/skills/verify/SKILL.md`.

## Releases

Follow [`RELEASING.md`](RELEASING.md). In short:

- Notes go in `RELEASE_NOTES.md`, which holds only the latest release, starting with `# vX`.
- `scripts/release.sh` does the version bump, merge to `main`, tag, multi-arch images, Docker Hub
  push and GitHub release.
- **Never run a real release unless the owner explicitly asks for it.** Agents must pass the
  version and `--yes` (`scripts/release.sh 1.0.0.22 --yes`); `--dry-run` is always safe.

## Git

- Work lands on `develop`; `main` only receives release merges (done by the release script).
- Commit messages use conventional prefixes: `feat:`, `fix:`, `build:`, `docs:`, `chore:`, `style:`.
