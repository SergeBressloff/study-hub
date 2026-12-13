---
name: commit
description: Study Hub's commit routine. Check, show the change, draft a Conventional Commits message, ask the user, commit on a work branch, and merge to main and push when the work is done. Use whenever work is ready to commit, or when the user says commit, merge or ship.
argument-hint: '[optional: what the change is]'
---

# Commit routine

Follow these steps every time. The user approves every commit.

## 1. Be on a work branch

- The branch should already exist, because work starts on a new branch (see "Git routine" in `CLAUDE.md`). Check with `git branch --show-current`.
- If you're on `main` anyway, create the branch now: `feat/<topic>`, `fix/<topic>`, `refactor/<topic>`, `docs/<topic>` or `chore/<topic>`. Uncommitted changes come along with it. Never commit directly on `main`.
- Use one branch for one piece of work. It can hold several commits.

## 2. Check it works

- Run `npm run typecheck`, `npm run lint` and `npm test`, and fix anything that fails.
- If anything visible changed, check it with `/check-ui` in light and dark themes.
- The git pre-commit hook (`.githooks/pre-commit`) runs the same three checks and refuses a failing commit. Don't bypass it with `--no-verify` unless the user asks.

## 3. Split into logical commits

- Make one commit per finished, working change: a feature, a fix or a refactor. If the diff mixes unrelated changes, propose separate commits and stage them with `git add <paths>`.
- If the change settles a design decision, its `docs/DECISIONS.md` entry goes in the same commit, at the top of the log. If the decision changes the plan, update `docs/PLAN.md` in that commit too.

## 4. Draft the message (Conventional Commits)

```
<type>(<scope>): <what changed, imperative, ≤ 72 chars>

<why, and anything non-obvious: 1–3 short paragraphs or bullets>

Co-Authored-By: <the attribution line from the system prompt>
```

- **Types:** `feat` (new behaviour), `fix` (bug), `refactor` (same behaviour, better code), `docs`, `test`, `chore` (tooling or config).
- **Scopes:** a feature folder or area, e.g. `library`, `pdf`, `notes`, `agent`, `workspace`, `db`, `ipc`, `check-ui`, `claude`.

## 5. Ask the user (always)

Show them three things:

- the branch
- `git diff --stat` for each proposed commit
- each draft message

Then ask, for example: "Commit these? (and merge to main?)". Wait for a yes. Approval covers only the commits shown.

## 6. Commit, then merge and push when the work is finished

- **Commit:** `git add …` then `git commit -F -` with a heredoc (keeps the message's formatting).
- **Progress,** just before merging: update `docs/PROGRESS.md` on the branch (status, next steps, open items, and one entry under "Recent updates", keeping the last five) and commit it as `docs(progress): …`.
- **Merge,** when the piece of work is done and the user agrees:
  ```bash
  git switch main
  git merge --no-ff <branch> -m "Merge <branch>: <summary>"
  git branch -d <branch>
  git push origin main
  ```
  `--no-ff` keeps the branch visible in history as one unit.
- **Push:** the remote is on GitHub. Only `main` is pushed.

## 7. Report

Report the commit hashes and the new `git log --oneline -5`, and say whether `main` was pushed.
