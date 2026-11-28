# Tests: package-modernize

Test runs for [SKILL.md](SKILL.md). Cases live in `evals/evals.json`; `evals/run-headless.mjs` runs them through the Claude Code CLI (`claude -p --output-format stream-json`), one fresh scratch directory per run, and judges on evidence: the Skill tool call in the trace for triggers and decoys, the survey script call in the trace for the action case, regexes over the written file for the outcome case, and for the fixture cases (`fixture` in evals.json) an `evidence.all` list checked in the case's git repository after the session. `--selftest` proves each fixture case fails when nothing happens; `--rejudge DIR` re-grades stored runs after a check is fixed. A failure that taught something is a lesson in [LEARNINGS.md](LEARNINGS.md); a fix it caused is logged in [CHANGELOG.md](CHANGELOG.md) with `because: T-...`; research it triggered is in [RESEARCH.md](RESEARCH.md); counts and the failing list are in `evergreen.json` under `tests`. Rules: [MAINTENANCE.md](MAINTENANCE.md) (testing section) and the plugin's `protocol/TESTING.md`.

A test passes on evidence (a tool call in the trace, a file, a marker, a log line), never on the transcript's claim that something was done.

Entry shape: `### T-YYYYMMDD-n · date · harness · env · passed/total`, then one line per failing case (`id · kind · class · what the evidence showed`), then `led to:` (L-, C-, R- ids or none). Newest first. Budget 150 lines; archive older runs to `TESTS-ARCHIVE.md`.

## Runs

### T-20261011-1 · 2026-10-11 · claude -p stream-json (evals/run-headless.mjs --skill-dir) · Windows 11, Claude Code 2.1.281 · 6/6 (trigger cases only)
- Regression run after the 2026-10-11 refresh (C-20261011-1) and the icon step (C-20261011-3), against a worktree of origin/master linked with `--skill-dir`: `--case trigger-1,trigger-2,trigger-3,decoy-1,decoy-2,decoy-3 --runs 3`. Triggers invoked 9/9, decoys 0/9, 11 to 28 s a run, about $4.00 in all.
- Headless CLI sessions, a proxy for the interactive loop. Action and outcome cases not re-run; no baseline. `git status --short` of the worktree clean after the runs.
- led to: none

### T-20260930-1 · 2026-09-30 · claude -p stream-json (evals/run-headless.mjs) · Windows 11, Claude Code 2.1.281 · 7/7
- For the body split C-20260930-1. New case `pointer-phase-5` ran against the branch's worktree with the new `--skill-dir` option (the skill linked as `.claude/skills/package-modernize` in each run's folder, CLI on `--setting-sources project`). Tools were Skill, Read, Glob and Grep, so nothing could be tagged or published. Evidence: Read calls for `references/security.md` and `references/npm.md`.
- First wording 0/3, class `test-defect`: the pad-lite fixture is at Phase 2, and every run refused to start Phase 5 on a checkout that contradicted the prompt, which is the right behaviour. Reworded ("prepare Phase 5", merge still to come): 2/3. The failing run read npm.md's Phase 5 section and never opened security.md, class `pointer-skipped`. After a pointer line was added to the Phase 5 and 6 sections of npm.md and nuget.md: 3/3 (L-147 `repeat-pointer-where-the-run-lands`).
- Trigger cases against the installed skill (the description is unchanged): triggers 9/9 invoked, decoys 0/9.
- The other action and outcome cases were not re-run; no baseline (the files exist only with the skill).
- led to: L-147, C-20260930-1

### T-20260926-2 · 2026-09-26 · claude -p stream-json (evals/run-headless.mjs) · Windows 11 · 6/6 (trigger cases only)
- Re-run after the description edit C-20260926-12: `--case trigger-1,trigger-2,trigger-3,decoy-1,decoy-2,decoy-3 --runs 1`. Triggers invoked 3/3, decoys 0/3. Action and outcome cases not re-run (the body did not change).
- led to: none

### T-20260926-1 · 2026-09-26 · claude -p stream-json (evals/run-headless.mjs) · Windows 11, Claude Code 2.1.281 · 10/10
- New cases `action-canary` and `action-golden-untouched` run in a git copy of `evals/fixtures/pad-lite` (a Phase 0 commit, then the rewrite) and are judged on `evidence.all`: an ordered trace (src/ changed, then the tests ran), files unchanged or changed against the fixture, `ai-docs/log/` event content, `npm test` exit 0. `--selftest` first: both fail on an idle run.
- First pass 5/6 runs: canary run 1 failed only the sequence check. It had planted `<=`, seen 10 of 15 red, reverted and logged, but ran `npm --prefix "<dir>" test`, which the regex missed. Class `test-defect`; the regex was widened and `--rejudge` re-graded the stored runs 6/6 (L-033). The fixture then got its own Phase 0 commit, after run 1 noted that the untouched check had no Phase 0 commit to compare with. Fresh pass: 6/6, 71 to 97 s a run.
- Baseline (skill junction moved out of ~/.claude/skills, one run each): `action-canary` FAIL (ran the suite on four Node lines, planted nothing); `action-golden-untouched` PASS (the fixture's plan states the ruling), so that case is a regression guard only (L-034).
- The other eight cases: triggers 9/9 invoked, decoys 0/9, outcome-1 3/3. `action-1` failed 2/3 on its content check: webhook 14564189 no longer exists, because the replace-string-at-position run deleted it, and the passing run most likely copied the id from that repository's committed survey note. Class `test-defect` (stale fact). Re-pointed to markdown-plain-link-replacer, whose Travis webhook 83047827 appears only in the script's GitHub half, and there is no clone or note to copy from: 3/3, 361 to 452 s.
- led to: L-033, L-034, C-20260926-7 (harness, cases, fixture)

### T-20260925-2 · 2026-09-25 · claude -p stream-json (evals/run-headless.mjs) · Windows 11, Claude Code 2.1.281 · action-1 2/2 (re-graded)
- Re-run of `action-1` only (`--case action-1 --runs 2`, about 230 s each) after C-20260925-3 fixed `survey-npm.sh` and added content evidence. The harness reported 0/2: the skill was invoked 2/2 and the script ran 2/2, but the new `and` check looked for the raw output's `## Webhooks` heading, and both runs saved their own written report as survey.txt rather than the raw output. Class `test-defect`, not a skill failure. Both transcripts hold the script's GitHub section (`## Webhooks (dead services leave these)`) in the tool results, and both reports name webhooks 14564189, 278473357 and 83049528, which only the GitHub half yields. The check now matches `14564189`; both saved runs pass it, so the case is recorded as 2/2 on re-grading the stored outputs, not on a fresh run.
- Contamination to watch: run 1 fetched this morning's committed survey note from the package repository (aef3222), which also holds the ids. The trace check (the script call) still has to pass, but a later run of this case could copy the ids from the note; if the case is re-baselined, point it at a package without an ai-docs survey.
- led to: L-014 (updated: check a fact only the script's late section produces, not a heading, since the agent may rewrite the output)

### T-20260925-1 · 2026-09-25 · claude -p stream-json (evals/run-headless.mjs) · Windows 11, Claude Code 2.1.281 · 8/8
- Three passes in one evening. Baseline first, with the skill junction renamed away: `outcome-1` failed without the skill (a table without the required header), `action-1` passed without it (survey.txt written from ad hoc `gh api` and `curl` calls in 155 s), so its file evidence was dropped and the survey script call in the trace is now the only evidence.
- Pass 1 (6/8): triggers 9/9 invoked, decoys 0/9 invoked; `action-1` 2/3 and `outcome-1` 0/3, but three of the four failing runs ended with the account's session usage limit ("You've hit your session limit"), class `environment`; the fourth showed the skill globbing for the overlay junction and finding nothing.
- Pass 2 (7/8, after the limit reset and a shorter description): `action-1` 3/3 on the trace (skill invoked 3/3, about 260 s each); `outcome-1` 0/3 with the skill never invoked on "write only the decisions table", class `undertrigger`.
- Pass 3 (7/7 of the re-run cases, after adding "asks for a modernization plan, survey or decisions table for a package" to the description and phrasing the case as a maintainer would): `outcome-1` 3/3 with the skill invoked 3/3; triggers 9/9; decoys 0/9. Trigger results come from headless CLI sessions, a proxy for the interactive loop. Untested elsewhere (no second operating system reachable tonight).
- led to: L-013 (junction not seen by Glob; usage-limit replies), C-20260925-2 (Step 0 wording, description, the action case's evidence)
