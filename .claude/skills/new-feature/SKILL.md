---
name: new-feature
description: Use when the owner asks for a feature or a fix. Checklist from plan to PR.
---

# Feature or fix checklist

1. Read the CLAUDE.md files that apply (root and the app you touch).
2. `git fetch origin`, then branch `feat/...` (or `fix/...`) off `origin/develop`.
3. Plan small. One concern per branch. Do not add what was not asked.
4. Delegate the implementation to the `implementer` subagent with a precise task.
5. Review the diff yourself and with the `reviewer` subagent. Fix what matters.
6. Check README.md is still accurate; update it in the same PR.
7. If the UI changed, make before and after screenshots (`screenshots` skill).
8. Commit as the owner with a Conventional Commit. Check `git log --format='%an %ae | %cn %ce'`. No AI attribution.
9. Push the branch and open a PR into `develop` with `.github/pull_request_template.md`. Put
   `Merge with: Squash and merge` at the top of the body.
10. Assign `Pepijnvdliefvoort`. Do not request review, do not comment, do not merge.
11. Wait for green CI.
12. Tell the owner in Dutch: PR link, merge method, what changed, and what was not tested on real devices
    (TV, iPhone, Android). Say if the owner must reinstall the mobile app.
