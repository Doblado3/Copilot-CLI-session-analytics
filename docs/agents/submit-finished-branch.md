# Submit a finished branch

Run this workflow only after the user explicitly says the work is finished and the branch is ready to submit. Stop after creating the pull request.

## Resolve the issue and branch

1. Use the GitHub issue number already established in the task context. If it is missing or ambiguous, ask the user.
2. Read the issue with `gh issue view <number>` and check its open blockers. If the issue is closed or still blocked, ask before submitting.
3. Use `feature/issue-<number>` for feature work and `hotfix/issue-<number>` for production fixes. If the branch type is unclear, ask the user.
4. Inspect the current branch and worktree before switching. Reuse an existing branch for this issue. Preserve unrelated work and stage only files belonging to this issue; ask if changes cannot be safely separated.
5. Follow Gitflow: feature branches start from and target `develop`; hotfix branches start from and target `main`. Check the remote branches before creating a branch. If a required base branch is missing or the PR template conflicts with Gitflow, ask the user rather than silently changing the target.

## Validate, commit and push

1. Review the complete diff and run the relevant documented tests, type checks, builds and linters. Resolve failures before submission, or ask the user before publishing with an unresolved failure. Report checks truthfully.
2. Commit in small logical units using `type: subject (#<number>)`, for example `docs: record telemetry findings (#24)`. Include `Co-authored-by: Copilot <223556219+Copilot@users.noreply.github.com>` in each commit.
3. Push with upstream tracking, for example `git push -u origin feature/issue-<number>`. Do not force-push or overwrite another branch; ask before any history rewrite or ambiguous conflict resolution.

## Create the pull request

1. Before drafting the body, inspect `.github/pull_request_template.md` and `.github/PULL_REQUEST_TEMPLATE/`. Use the applicable template, preserving its headings, comments, checklist items and order; replace placeholders with accurate project details.
2. Replace the template's sample task identifier with `#<number>`. Include `Closes #<number>` in the summary so GitHub links the PR to its issue and closes it only when the PR is merged.
3. Include the exact validation commands and their results, and identify anything not run or not verified. Complete the template's risk and review sections with evidence-based details.
4. Create the PR with `gh pr create`, targeting the Gitflow base verified above. If the required target is unavailable, stop and ask.
5. Report the branch, commit(s), validation results and PR URL. Do not merge the PR, manually close the issue, or delete the branch; stop and wait for the user.
