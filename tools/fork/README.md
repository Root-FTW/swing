# Releasing the Swing fork

The local Codex schedule checks both GitHub branches every 30 minutes. The
machine needs to be awake with Codex running. A missed check catches up on the
next run. No character models, Cloudflare tokens or generated assets go into Git.

## Local setup

Use this fork on `main`, with `origin` pointing to Root-FTW/swing and `upstream`
to earthtojake/swingverse over HTTPS. This Windows checkout uses Node 24,
npm and Wrangler 4.173.1 in `out/node-local/node_modules`, FFmpeg on PATH,
Chromium, a logged-in Wrangler profile and the four GLBs described in the
project README. The ignored `out/fork-release.json` holds the account ID
(`account`), profile name (`profile`), Chromium executable path (`chrome`),
last verified fork commit (`deployed`) and active Worker version (`version`).
Use the full commit ID and version UUID. Keep credentials in the local CLIs.

## Checks and publication

Run from the repo root with the local Node 24 executable.

* `node --test tools/fork/integrate.test.mjs` exercises merges in disposable repos.
* `node tools/fork/sync.mjs check` fetches both tips and computes a merge tree
  without changing the working files. Fork-only commits do not trigger a release.
* `node tools/fork/sync.mjs rehearse` builds the clean local HEAD in a fresh
  clone, runs the tests and a Wrangler dry run, then compares it with the live
  game. Use this to verify the baseline. It never pushes or publishes.
* Before publication, inspect `git diff <deployed> <tree>` and
  `git diff <fork> <tree>` using the IDs from the check. Treat incoming code as
  untrusted. The temporary checkout protects local edits, but its build and
  tests run with local user privileges. Check executable changes, imports,
  network access and the fork's customizations.
* After review, `node tools/fork/sync.mjs publish <fork> <source>` pins both
  revisions, tests the merged game, pushes the exact tested commit by fast-forward
  and publishes the Worker. The local state advances only after live verification.

## Resolving an upstream change

If `check` lists conflicts, its tree is for inspection only. For these conflicts
or a clean merge that would restore promotions, use a fresh directory under
the ignored `out/`. Substitute its path for `<review>` and the full IDs from
`check` for `<fork>` and `<source>`. Run the commands from the main checkout.

    git clone --quiet --no-hardlinks --no-checkout . <review>
    git -C <review> switch --detach <fork>
    git -C <review> merge --no-commit --no-ff <source>

Inspect conflicts and both sides of each change. Keep compatible fixes, the
fork's address, four protected characters, notices and promotion-free UI.
Edit only the temporary copy and stage individual paths. Check for unmerged
files, review the staged diff, then create the local two-parent commit.

    git -C <review> diff --name-only --diff-filter=U
    git -C <review> diff --cached --check
    git -C <review> diff --cached
    git -C <review> commit -m "Merge swingverse and retain fork customizations"
    git -C <review> rev-parse HEAD
    git fetch --no-tags --no-write-fetch-head <review> HEAD
    node tools/fork/sync.mjs check <merge>

Use that commit ID for `<merge>`. Review both diffs again with the new tree.
Run `node tools/fork/sync.mjs publish <fork> <source> <merge>` only after
review. The command verifies both parents and both remote tips, then uses
the same build and release checks as a clean merge. Preserve the temporary
copy until the exact commit has been published. Never push from that copy.

Changes to active Worker settings, dependencies, install hooks, release tools
from upstream or model files require separate review. Comment-only Worker edits
and test commands named `test:*` still go through the ordinary diff review.
An unexpected live Worker, local edits or a failed build stop publication.
If a push succeeded and deployment failed, the next check still reports
the pending release. If
Cloudflare already accepted that commit, it is verified again without a duplicate
upload. A failed live check leaves the deployment visible for investigation.
