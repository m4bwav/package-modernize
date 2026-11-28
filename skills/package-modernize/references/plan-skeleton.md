# Plan skeleton

The living plan a run writes in Phase 1 at `ai-docs/plans/YYYY-MM-DD-modernization-and-vN-release.md`, with everlast frontmatter so it indexes. It is ticked as work lands and the evidence (commit, pull request, workflow run id, registry output) goes in `ai-docs/log/`, one event file each. Dates are absolute. Paths of files that do not exist yet are written without backticks, so the doc lint does not report them as dead; they get their backticks when the files land (the first run with the skill forgot this and got 16 dead-path findings, so check before running the lint). The same lint reads JSDoc tags in code blocks as social handles and `id-token: write` as a credential: write the API sketch with plain "Throws a TypeError when" sentences and the permission as "id-token set to write". Its placeholder check (`<[A-Z][^>]{10,}>`) also fires on C# generic parameter lists such as `EnableCacheInterception<TLimit, TActivatorData, TRegistrationStyle>`, and it reads `@AGENTS.md` as a social handle: name the type parameters in words and write "the AGENTS.md import line" (L-082 `lint-reads-csharp-generics`). Its privacy check also reads the name of the C# lazy type as an opinion about a person: write "lazily initialised" (L-097 `lint-reads-lazy`). The placeholder check also fires on an MSBuild element written in prose with its value: write "the PackageValidationBaselineVersion property set to X" (L-114 `lint-reads-msbuild-elements`). The decisions table is the part the maintainer reads first: recommendation first, the reason, the alternative; silence means the recommendation stands. Two finished plans to copy from: get-title-at-url's (a library with a CLI) and seeded-random-utilities' (a deterministic library), both under `ai-docs/plans/` in those repositories.

## The questions every plan settles (Phase 1)

The skeleton is below. Recommendation first in every row. The questions every plan settles: the compatibility promise and the rule for fixes that would change an old result (a fix goes under a new name; the old name stays exact for one major, marked deprecated); the export shape (plain `require()` must keep working or the break is named); behaviour at the edges, per captured case (keep, fix or refuse, each a changelog line); whether a major is warranted at all and what a patch could do instead; dependencies (zero if platform APIs or a small inlined MIT algorithm can replace them, licence checked); names kept, renamed with aliases, added (one sentence of why each; do not gold-plate); errors (never throw versus typed errors, chosen per package); the runtime floor and matrix (update everything to latest, yet serve the widest audience the package can: the lowest floor and the most targets, platforms and runtimes that cost nothing in safety or upkeep; drop one only for a named reason, never for tidiness; audience means where people are now, so reach them through current tools and trends, not stale or forgotten ones kept alive for a shrinking few); tooling from the system's defaults; the lockfile and the old bot pull requests; dead services; each README badge and image (keep, replace or remove); the release and version; what the package's dependents can rely on next. When two wishes in the kickoff conflict (bounded by the amount versus bit for bit), say so and let the maintainer rule.

## The skeleton

```markdown
---
title: Modernization and vN release
kind: plan
status: active
date: YYYY-MM-DD
verified: YYYY-MM-DD
stale_after: never
tags: [vN, plan, <system>, github-actions, tests, release]
summary: "the living plan for <package> N.0.0: survey, what the old version gets wrong, decisions D1-Dn, the vN API, build and test strategy, phases 0-7 with checkboxes, dispositions, security, verification checklist"
---

# Modernization and vN.0.0 release plan: <package>

<One paragraph: what this is, where the evidence goes, which skill and reference run it follows.>

## Status

<One line: active, the phase reached and the date, and what it waits for. The everlast lint requires this heading in a plan.>

## Goal

<Three to five bullets: what the release must be true of (works from import and require with types; runs on every supported runtime; zero dependencies; the compatibility promise; released through trusted publishing with an approval).>

## Where it stands (survey YYYY-MM-DD)

| Fact | Value | Evidence |
|---|---|---|
| Published version, date, downloads a month, dependents | | survey note |
| Source, build, tests, language level | | |
| Entry points and how the old README says to call it | | |
| Runtime dependencies and distance from current | | |
| Issues, pull requests (by author and kind), forks | | |
| Dependabot alerts, webhooks, secrets, security features | | |
| Dead services (badge, config, webhook, app for each) | | |
| README images and badges (`scripts/check-readme-images.mjs` on the repository README and the published one); banner; package icon (repository, package, registry) | | |
| Leaked credentials | | |
| Baseline: old build and tests as they are | | |
| Golden capture: cases, quirks, claims confirmed or refuted | | |

## What the old version gets wrong, confirmed, and what vN does

<Numbered list. Each item: the behaviour, the input that shows it (from the capture), keep, fix or refuse in vN, and the changelog line it becomes.>

## Decisions (recommendation first; the maintainer rules in the plan review, silence means the recommendation stands)

| # | Question | Recommendation | Why | Alternative |
|---|---|---|---|---|
| D1 | The compatibility promise (what stays bit for bit, what the golden file proves, the rule for fixes) | | | |
| D2 | Export shape (require() result, exports map, types) | | | |
| D3 | Behaviour at the edges, per case | | | |
| D4 | Whether a major is warranted, and what a patch could do instead | | | |
| D5 | Runtime dependencies | | | |
| D6 | Names: kept, renamed with deprecated aliases, added (one sentence of why each) | | | |
| D7 | Errors: never throw or typed errors | | | |
| D8 | Node or framework floor and the CI matrix | | | |
| D9 | Language, build, lint, tests, coverage (the system's defaults unless argued otherwise) | | | |
| D10 | Lockfile and the old bot pull requests | | | |
| D11 | Dead services, and each README badge and image: keep, replace (with what) or remove (see the table below) | | | |
| D12 | Old files to remove | | | |
| D13 | Release and version, rehearsal | | | |
| D14 | Default branch and optional extras | | | |
| D15 | Dependents: what the next run can rely on | | | |
| D16 | Repository topics (5 to 12, `scripts/topics.py suggest`; the registry keywords use the same terms; generic only when private) | | | |

## Proposed public API (vN)

<Signatures, types, what each throws; the map from every old name to its vN name; additions for the maintainer to trim.>

## Build and package specifics

<Output files; package.json or csproj shape; source layout; build config; anything the templates need changed.>

## Phases

### Phase 0: survey and baseline (YYYY-MM-DD, no package code changed)
- [ ] Cloned to <path>; survey script output in ai-docs/notes/...
- [ ] Old build and tests run as they are: <result>
- [ ] Golden capture from the published <old version> committed under test/golden/ with its script (commit <sha>: the golden JSON, the script and the codec stay as they are from here on)
- [ ] everlast registered (mode repo, sync push); AGENTS.md, CLAUDE.md (@AGENTS.md import), Copilot pointer
### Phase 1: plan
- [ ] This plan and the decision record. **Stop**: the maintainer rules on the table; questions: <deleting on GitHub, applying repo settings, enabling secret scanning>.
### Phase 2: rewrite on branch vN
- [ ] Remove <dead files>; add the templates; deny dev-only install scripts
- [ ] Golden test first, green on the first build; canary: a planted line in src/ turns it red, reverted, green (both runs logged); golden files unchanged since <phase-0 sha> (`git diff --exit-code`); then src/, the rest of test/, README, CHANGELOG, SECURITY.md, AGENTS.md
- [ ] Verified on every supported runtime line and from a fresh clone (log)
- [ ] Workflows and Dependabot added, actionlint clean
- [ ] Pushed; pull request opened with a "For review" list. **Stop.**
### Phase 3: review
- [ ] Independent read-only review (prompts/review-subagent.md); findings fixed or answered; summary on the pull request
### Phase 4: CI, settings, merge, cleanup
- [ ] CI green (run id); ruleset on master before the merge; merge after the maintainer's review (read the SHA and method back)
- [ ] One go from the maintainer for the whole cleanup list (the dry run of `post-merge-cleanup.sh` with ai-docs/notes/dispositions.tsv), then `--apply` (with `--tag-ruleset`): alerts 0; tag ruleset (admins only); old bot pull requests closed with one comment each; issues answered; webhooks removed; repo settings; topics (`scripts/topics.py check` exits 0); secret scanning and push protection; private vulnerability reporting; workflow permissions read
### Phase 5: release rehearsal
- [ ] The maintainer adds the trusted publisher (fields in the reference). **Stop.**
- [ ] `preflight-tag-npm.sh N.0.0-beta.1` READY; tagged; `watch-run.sh` shows the stage id; **stop** for the approval; `verify-registry-npm.sh` VERIFIED (run id)
### Phase 6: release
- [ ] Changelog dated; `preflight-tag-npm.sh N.0.0` READY; tagged and staged; **stop** for the approval; `verify-registry-npm.sh` VERIFIED (GitHub Release, provenance, signatures, verify-published)
- [ ] Old major deprecated by the CLI with the full message (never a placeholder); `npm view PACKAGE@OLD deprecated` shows it
### Phase 7: wrap-up
- [ ] HANDOFF.md around standing work; inventory row; lessons into the skill; what the prompt got wrong

## Test strategy: every artifact, every runtime, and the behaviour itself

| Layer | What it proves | How | Runs where |
|---|---|---|---|

| Artifact | Runtime lines | Other OSes | Other runtimes | Bare engine |
|---|---|---|---|---|

## Pull requests, issues and forks: disposition

| Item | What it is | Disposition | Comment to post |
|---|---|---|---|

## Security

<Leaked tokens and their reach; webhooks; scanning; alerts; workflow permissions and pins; publishing; what the library does not do; private vulnerability reporting.>

## Badges and images: disposition

One row per image in the old README (the script's Phase 0 output). New badges or images the new README adds get a row too. The banner and the package icon get a row each even when the package has neither (readme-images.md, "The banner" and "The icon").

| Image or badge | What it shows now | Decision | New URL or reason |
|---|---|---|---|

## Verification checklist (what "done" means)

| Claim | Command or place | Expected |
|---|---|---|

## Risks and open points

## Appendix: cleanup commands (all paths absolute)

The disposition table above, as `ai-docs/notes/dispositions.tsv` for `scripts/post-merge-cleanup.sh` (tab-separated; `{SHA}` becomes the merge commit):

~~~
pr	<N>	Closed by the N.0.0 rewrite ({SHA}): <why>
branch	<name>
hook	<id>
~~~

## Next single action
```

Related: builds on [../SKILL.md](../SKILL.md); see also [npm.md](npm.md), [nuget.md](nuget.md), [../prompts/kickoff-skeleton.md](../prompts/kickoff-skeleton.md).
