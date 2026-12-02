# Releasing HomeLabInfo

Releases are made from a developer machine with one command: `scripts/release.sh`.
There is no CI; the script builds and publishes everything itself.

## One-time setup (per machine)

- `docker login` (Docker Hub account that owns `gfountopoulos/*`)
- `gh auth login` (GitHub account with push access to the repo)
- Docker with buildx, able to build `linux/arm64`. The script creates the
  `multiarch-builder` builder if it is missing; if arm64 is not available, install QEMU once:
  `docker run --privileged --rm tonistiigi/binfmt --install arm64`
- .NET SDK 10 and Node.js/npm (the script runs the tests and the frontend build)

## Each release

1. **Write the notes.** Replace everything in [`RELEASE_NOTES.md`](RELEASE_NOTES.md) with the
   notes for the new release. The file only ever holds the latest release. Its first line must
   be the version heading:

   ```markdown
   # v1.0.0.22

   ✨ New
   - ...
   ```

2. **Commit** the notes together with the rest of the work, on `develop`, and push.

3. **Run the script** from the repo root, on `develop`:

   ```bash
   scripts/release.sh
   ```

   It asks for the version (suggesting the one your notes are written for; Enter accepts it),
   shows what it is about to publish, and asks you to confirm once. After that it runs on its
   own; the image builds take about 5–6 minutes.

That's it: the GitHub release is created from `RELEASE_NOTES.md`, without its `# vX` heading.

## What the script does

1. Checks: on `develop`, clean tree, in sync with GitHub, the tag is unused, `RELEASE_NOTES.md`
   starts with `# vX` for this version and has text under it, tools and logins are ready.
   **Missing or stale notes stop the release.**
2. Asks you to confirm.
3. Runs the backend tests and the frontend lint + build.
4. Commits `chore: bump version to X` on `develop` (both `.csproj` files, `package.json`,
   `package-lock.json`, the manual's version line).
5. Merges `develop` into `main`, tags `vX`, and moves `develop` up to that merge.
6. Builds `linux/amd64` + `linux/arm64` images of the app and the agent, from a clean export of
   the tagged commit, and pushes them to Docker Hub as `:vX` and `:latest`.
7. Pushes `develop`, `main` and the tag, then creates the GitHub release.

If anything fails before the git push in step 7, GitHub is untouched and the script prints the
exact commands to undo the local commit, merge and tag. (If it failed after step 6, the images
are already on Docker Hub; rerunning the release overwrites them.)

## Variations

| Command | Use |
|---|---|
| `scripts/release.sh 1.0.0.22` | Give the version instead of being asked (still asks to confirm) |
| `scripts/release.sh 1.0.0.22-RC1` | Release candidate: only `:v1.0.0.22-RC1` (never `:latest`), GitHub pre-release |
| `scripts/release.sh --dry-run` | Every check and both image builds; changes and publishes nothing |
| `scripts/release.sh 1.0.0.22 --yes` | No prompts at all (for automation; see below) |
| `scripts/release.sh --notes other.md` | Use another notes file (same `# vX` rule) |

## Notes for AI agents

- **Never start a real release on your own.** Publishing pushes `:latest` to everyone who pulls
  the image. Run it only when the owner explicitly asks for that release in the conversation.
- Agents have no terminal to answer prompts, so pass the version and `--yes`:
  `scripts/release.sh 1.0.0.22 --yes`. Without them the script refuses to run.
- `--dry-run` is safe to run at any time to check that a release would work.
- Before a release, make sure `RELEASE_NOTES.md` has been rewritten for the new version and
  committed; draft the notes from `git log vPREVIOUS..develop` and show them to the owner.
- Don't edit `scripts/release.sh` while a release may be running: bash reads the script as it
  runs, so changing it mid-run can break that release.
