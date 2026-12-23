#!/usr/bin/env bash
# Survey the GitHub side of a package repository (package-modernize, Phase 0). Read-only.
# Usage: survey-github.sh OWNER/REPO [> ai-docs/notes/survey-github.txt]
# Needs: gh (logged in), jq comes with gh. Every section prints its command first, so the output is its own evidence.
set -u
REPO="${1:?usage: survey-github.sh OWNER/REPO}"

# Without a logged-in gh every section below fails, and the "|| echo '(none)'" fallbacks would then print reassuring
# "(none)" lines that are not evidence (IsImageUrlDotNet, 2026-09-27, a cloud session without gh). Stop instead.
if ! command -v gh >/dev/null 2>&1 || ! gh auth status >/dev/null 2>&1; then
  printf '# GitHub survey: %s\n\nSKIPPED: gh is missing or not logged in; nothing below this line was checked.\n' "$REPO"
  printf 'Collect the same facts another way (the GitHub MCP tools, the web UI) and say which in the survey note.\n'
  exit 2
fi

section() { printf '\n## %s\n$ %s\n' "$1" "$2"; }
run() { section "$1" "$2"; eval "$2" 2>&1 || printf '(command failed: exit %s)\n' "$?"; }

printf '# GitHub survey: %s (%s)\n' "$REPO" "$(date -u +%Y-%m-%dT%H:%MZ)"

run "Repository" "gh repo view $REPO --json name,description,defaultBranchRef,pushedAt,createdAt,licenseInfo,stargazerCount,forkCount,isArchived,homepageUrl,repositoryTopics --jq '{name,description,defaultBranch:.defaultBranchRef.name,pushedAt,createdAt,license:.licenseInfo.key,stars:.stargazerCount,forks:.forkCount,archived:.isArchived,homepage:.homepageUrl,topics:[.repositoryTopics[]?.name]}'"
run "Settings and security features" "gh api repos/$REPO --jq '{delete_branch_on_merge, has_wiki, has_projects, allow_squash_merge, web_commit_signoff_required, security_and_analysis}'"
run "Default workflow permissions" "gh api repos/$REPO/actions/permissions/workflow"
run "Branches" "gh api repos/$REPO/branches --paginate --jq '.[].name'"
run "Rulesets and branch protection" "r=\$(gh api repos/$REPO/rulesets --jq '.[] | \"\\(.id) \\(.name) \\(.enforcement)\"'); echo \"\${r:-(no rulesets)}\"; if p=\$(gh api repos/$REPO/branches/\$(gh repo view $REPO --json defaultBranchRef --jq .defaultBranchRef.name)/protection --jq . 2>/dev/null); then echo \"\$p\"; else echo '(no classic branch protection)'; fi"
run "Issues (all states)" "gh issue list -R $REPO --state all --limit 100 --json number,title,state,author,createdAt,closedAt --jq '.[] | \"#\\(.number) \\(.state) \\(.createdAt[:10]) \\(.author.login): \\(.title)\"'"
run "Pull requests (all states)" "gh pr list -R $REPO --state all --limit 100 --json number,title,state,author,headRefName,createdAt --jq '.[] | \"#\\(.number) \\(.state) \\(.createdAt[:10]) \\(.author.login) [\\(.headRefName)]: \\(.title)\"'"
run "Dependabot alerts switched on" "if gh api repos/$REPO/vulnerability-alerts --silent 2>/dev/null; then echo 'on'; else echo 'OFF: the two alert sections below answer 403, and gh adds a hint about the admin:repo_hook scope that does not apply to them (FizzBuzzPlus, 2026-09-29). OFF is not zero alerts: since 2026-12-08 GitHub switches alerts off after a year without a push and archives the open ones; the next push brings them back'; fi"
run "Open Dependabot alerts by severity, package and scope" "gh api \"repos/$REPO/dependabot/alerts?state=open&per_page=100\" --paginate --jq '.[] | \"\\(.security_advisory.severity) \\(.dependency.package.name) \\(.dependency.scope)\"' | sort | uniq -c | sort -rn"
run "Open Dependabot alerts, count" "gh api \"repos/$REPO/dependabot/alerts?state=open&per_page=100\" --paginate --jq length"
run "Webhooks (dead services leave these)" "gh api repos/$REPO/hooks --jq '.[] | \"\\(.id) \\(.config.url) active=\\(.active) events=\\(.events|join(\",\"))\"'"
# Who can push, and what a push can reach. An old contributor's account is enough to take every secret of a quiet repository
# (PKU-Alignment/safe-rlhf, 2026-12-16), so each line needs a disposition in the plan. These three need admin rights.
run "People who can push" "gh api repos/$REPO/collaborators --paginate --jq '.[] | select(.permissions.push) | \"\\(.login) \\(.role_name)\"'"
run "Deploy keys" "gh api repos/$REPO/keys --paginate --jq '.[] | \"\\(.title) \\(if .read_only then \"read\" else \"WRITE\" end) created=\\(.created_at[:10]) last_used=\\((.last_used // \"never\")[:10])\"' | grep . || echo '(none)'"
run "Self-hosted runners" "gh api repos/$REPO/actions/runners --jq '\"total \\(.total_count)\", (.runners[] | \"\\(.name) \\(.os) \\(.status)\")'"
run "Actions secrets (count, names with the date of their last change) and variables" "gh api repos/$REPO/actions/secrets --jq '{total_count, names:[.secrets[] | \"\\(.name) \\(.updated_at[:10])\"]}'; gh api repos/$REPO/actions/variables --jq '{total_count, names:[.variables[].name]}'"
run "Environments" "gh api repos/$REPO/environments --jq '.environments[]? | \"\\(.name) reviewers=\\([.protection_rules[]? | select(.type==\"required_reviewers\") | .reviewers[]?.reviewer.login] | join(\",\"))\"'"
run "Workflows" "gh api repos/$REPO/actions/workflows --jq '.workflows[] | \"\\(.name) \\(.path) \\(.state)\"'"

# Every `uses:` pin in the default branch's workflows with the runtime its action.yml declares at that ref. GitHub stopped
# running `using: node20` actions on 2026-09-23 (node16 and node12 earlier), so an old pin is a job that fails on day one.
action_pins() {
  local files file pins pin action ref owner_repo sub meta using
  files=$(gh api "repos/$REPO/git/trees/HEAD?recursive=1" --jq '.tree[].path' 2>/dev/null | grep -E '^\.github/workflows/[^/]+\.ya?ml$')
  [ -z "$files" ] && { echo '(no workflow files)'; return; }
  pins=$(for file in $files; do
    gh api "repos/$REPO/contents/$file" --jq .content | base64 -d 2>/dev/null | tr -d '\r' \
      | sed -nE 's/^[[:space:]-]*uses:[[:space:]]*["'"'"']?([^"'"'"'[:space:]#]+).*$/\1/p' | sed "s|^|$file |"
  done | sort -u)
  printf '%s\n' "$pins" | while read -r file pin; do
    [ -z "$pin" ] && continue
    case "$pin" in
      ./*|docker://*) echo "$file $pin (local or docker)"; continue ;;
    esac
    action="${pin%@*}"; ref="${pin##*@}"
    owner_repo=$(printf '%s' "$action" | cut -d/ -f1-2); sub=$(printf '%s' "$action" | cut -d/ -f3-)
    using='?'
    for name in action.yml action.yaml; do
      meta=$(gh api "repos/$owner_repo/contents/${sub:+$sub/}$name?ref=$ref" --jq .content 2>/dev/null | base64 -d 2>/dev/null | tr -d '\r')
      if [ -n "$meta" ]; then
        using=$(printf '%s\n' "$meta" | sed -nE 's/^[[:space:]]+using:[[:space:]]*["'"'"']?([A-Za-z0-9]+).*$/\1/p' | head -1)
        break
      fi
    done
    case "$using" in
      node12|node16|node20) verdict="DEAD ($using no longer runs)" ;;
      '?') verdict="unknown (action.yml not found at $ref)" ;;
      *) verdict="$using" ;;
    esac
    echo "$file $pin -> $verdict"
  done
}
section "Action pins in the default branch's workflows, with each action's runtime" "action_pins (git tree, contents API, action.yml at each ref)"
action_pins
run "Forks" "gh api repos/$REPO/forks --jq '.[] | \"\\(.full_name) pushed=\\(.pushed_at[:10])\"'"
run "Releases and tags" "gh release list -R $REPO --limit 20; gh api repos/$REPO/tags --jq '.[].name' | head -30"
run "Dead-service files in the default branch" "gh api repos/$REPO/git/trees/HEAD?recursive=1 --jq '.tree[].path' | grep -Ei '^(\\.travis\\.yml|\\.snyk|\\.synk|\\.sonarcloud\\.properties|sonar-project\\.properties|\\.coveralls\\.yml|codecov\\.yml|\\.codecov\\.yml|appveyor\\.yml|\\.circleci/|\\.npmignore|\\.nuspec|\\.vscode/)' || echo '(none)'"
# Every root dotfile, so a misspelled one (is-an-image-url's `.synk`, 2026-09-25) is seen even when the pattern above misses it.
run "Dotfiles at the root of the default branch" "gh api repos/$REPO/contents --jq '.[].name' | grep '^\\.' || echo '(none)'"
run "Branches with no open pull request (stale work or bot leftovers; each needs a disposition)" "comm -23 <(gh api repos/$REPO/branches --paginate --jq '.[].name' | sort) <( (gh pr list -R $REPO --state open --limit 200 --json headRefName --jq '.[].headRefName'; gh repo view $REPO --json defaultBranchRef --jq .defaultBranchRef.name) | sort) || echo '(none)'"
run "Badges in the README" "gh api repos/$REPO/readme --jq .content | base64 -d 2>/dev/null | grep -Eo 'https?://[^ )]*(shields\\.io|travis-ci|david-dm|snyk\\.io|coveralls|codecov|gitter|sonarcloud|nodei\\.co|badgen|badge)[^ )]*' | sort -u || echo '(none)'"

printf '\n## Things only the maintainer can see\n'
printf -- '- Installed GitHub Apps and authorized OAuth apps: github.com/settings/installations and github.com/settings/applications (the API refuses the gh token).\n'
printf -- '- Whether a token in history is still live: revoke it at the provider regardless.\n'
