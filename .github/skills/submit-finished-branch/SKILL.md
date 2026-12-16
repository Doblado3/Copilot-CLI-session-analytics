---
name: submit-finished-branch
description: "Apply when the user prompts you all changes are finished and they are ready to be pushed."
disable-model-invocation: true
---

# Submit Finished Branch

Once the user prompts that all changes are finished, follow these steps:

- Take the issue ID associated to the changes.
- Only create specific branches for the issue ID associated with the changes when there are code changes that need to be revised before merge.
- Commit the changes in small, logical-separated units (for example: feature code, tests,
  translations, generated files). Push the branch to the remote repository. Solve conflicts if any. 
- Commits follow the conventional commit format: `<type>: <subject>(<scope>)`. For example: `feat: add new feature (<issue-id>)`.
- Create a pull request for the branch in the remote repository following the designated .md template. Just when there are new created branches
- Tell the user that the branch has been submitted and the pull request has been created.

Do nothing more unless you are requested to.