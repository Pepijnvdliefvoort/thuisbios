---
name: thuisbios-release
description: Use when the owner asks to release Thuisbios develop to main (PR to main, release): creates the release PR following the project's git rules.
---

# Release Thuisbios (develop to main)

Steps:

1. Git identity: author and committer must be `Pepijnvdliefvoort <25536220+Pepijnvdliefvoort@users.noreply.github.com>`, never Claude.
   The SessionStart hook normally sets this already; check with `git config user.name user.email` and set it only if needed.
2. `git fetch origin`, then `git log origin/main..origin/develop --oneline`. Check open PRs the owner may expect
   to be included and mention which are and which are not.
3. Check that README.md is up to date with the included features. If not, fix it in a separate `docs/` PR into `develop` first.
4. Open a PR from `develop` into `main` with the GitHub REST API (`gh api`, `POST repos/Pepijnvdliefvoort/thuisbios/pulls`).
   The title is a Conventional Commit, for example `chore: release develop to main`. The body starts with
   `Merge with: Create a merge commit`, then a short list of the included PRs. No project attribution lines,
   no project-thread link, no AI footer.
5. Assign `Pepijnvdliefvoort`. Do not request review (it fails).
6. Verify that no commit in the range has Claude as author or committer:
   `git log origin/main..origin/develop --format='%an %ae | %cn %ce'`.
7. Tell the owner (in Dutch): the PR link, the merge method, what is included and the expected version.

After the merge: the release-please PR (squash) and the main to develop sync PR (merge commit) merge themselves
via `RELEASE_TOKEN`. Watch Actions (Docker image to GHCR, `.ipa`, `.apk`). Re-run on transient GHCR or network
errors, otherwise fix via a `fix/` or `ci/` branch. The server pulls the new image within about a minute after the Docker image is published.

Rules: never merge, never push to `claude/*` branches, never post GitHub comments.
