# Release process

This file is the canonical release procedure for Sommelier Arena. Follow it from any editor, agent, or automation provider.

## Version policy

- After publication, the highest SemVer tag, GitHub Release, and current Docusaurus version label in `docs-site/docusaurus.config.ts` must match.
- In a release PR, the Docusaurus label is intentionally set to the upcoming version before its tag and GitHub Release exist. That temporary lead is release preparation, not a published release; the PR description and commit must say which version is being prepared.
- Do not use the `version` fields in the private npm manifests as the product release version. They are package metadata and have not tracked product releases.
- Use a patch bump for maintenance, dependency, and security updates that do not add product functionality (`0.5.1` → `0.5.2`). Use a minor bump for additive product features (`0.5.2` → `0.6.0`). Reserve a major bump for a deliberate stable API or product break.
- A Git tag, a GitHub Release, a Docusaurus archive, and a deployment are four separate things. A release is complete only after each applicable step below is verified.

## Prepare the version and docs

1. Read the latest published GitHub Release and tag, then check the current Docusaurus label. Choose the next SemVer version and record both the previous version and the new version.
2. Start from the latest `main`. Check `docs-site/versions.json` and `docs-site/versioned_docs/` before generating an archive. Never overwrite an existing archived version.
3. If the previous current version is not already archived, snapshot it before changing the current version:

   ```bash
   PREVIOUS_VERSION=0.5.1
   (cd docs-site && npx docusaurus docs:version "$PREVIOUS_VERSION")
   ```

   This creates `docs-site/versioned_docs/version-<previous-version>/`, creates the matching file in `versioned_sidebars/`, and adds the old version to `versions.json`.

4. In `docs-site/docusaurus.config.ts`, set the `current` label to `<new-version> — <release name>`. Add an entry for the archived previous version with its label and `/v<previous-version>` path. Use `banner: 'none'` when the archived release remains useful; use `unmaintained` only when that release is no longer supported.
5. Keep release-specific text in the current docs accurate. Do not rename historical headings such as “What’s new in v0.5.0” just because a patch release becomes current.
6. Build the docs and check that both versions are present in the generated site:

   ```bash
   PREVIOUS_VERSION=0.5.1
   NEW_VERSION=0.5.2
   npm --prefix docs-site run build
   rg -n "$NEW_VERSION" docs-site/build/index.html
   rg -n "$PREVIOUS_VERSION" docs-site/build/index.html
   test -d "docs-site/build/v$PREVIOUS_VERSION"
   ```

   If the build uses a configured base URL, use the same environment as CI/deployment.

## CI and merge

1. Put the version change, Docusaurus archive, and release-related changes in a PR.
2. Wait for every required PR check to pass. For this repository, the workflow covers frontend tests, backend typecheck/tests, Wine Answers Worker typecheck/tests, and the E2E job, which also builds the frontend and docs.
3. Merge only after all required checks are green. If a check fails, fix the PR and wait for the rerun.
4. After merge, check the `main` workflow result and get the exact `main` commit SHA that will be released.

## Publish the tag and GitHub Release

1. Confirm that the new tag does not already exist. Create an annotated tag on the verified `main` commit and push it:

   ```bash
   git fetch origin main
   VERSION=0.5.2
   MAIN_SHA="$(git rev-parse origin/main)"
   if git ls-remote --exit-code --tags origin "refs/tags/$VERSION" >/dev/null; then
     echo "Tag $VERSION already exists; stop and inspect it."
     exit 1
   fi
   git tag -a "$VERSION" "$MAIN_SHA" -m "v$VERSION"
   git push origin "refs/tags/$VERSION"
   ```

2. Create a GitHub Release for that existing tag. Use `v<new-version>` as the title and write notes that describe the actual changes and validation. Do not claim that all audit findings are fixed if the audit still reports advisories.

   ```bash
   VERSION=0.5.2
   MAIN_SHA="$(git rev-parse origin/main)"
   RELEASE_NOTES_FILE=/tmp/sommelier-arena-release-notes.md
   cat > "$RELEASE_NOTES_FILE" <<'EOF'
   # Release summary

   Describe the changes in this version and list the CI checks that passed.
   Include known audit advisories when they remain unresolved.
   EOF
   gh release create "$VERSION" \
     --target "$MAIN_SHA" \
     --title "v$VERSION" \
     --verify-tag \
     --notes-file "$RELEASE_NOTES_FILE"
   ```

3. Verify that `https://github.com/sommelier-arena/sommelier-arena/releases` contains the published release and that its tag points to the intended `main` commit. A pushed tag by itself does not create a GitHub Release.
4. If GitHub returns `403 Resource not accessible by personal access token`, the tag may exist but the release does not. Do not report the release as published. Ask for a GitHub connection/token with release write access or provide the manual release URL:
   `https://github.com/sommelier-arena/sommelier-arena/releases/new?tag=<new-version>`.

## Verify deployment

- GitHub test CI passing does not prove that Cloudflare Pages has deployed the docs.
- Check the public docs version selector for both the new current version and the previous archived version.
- Check that `/docs/v<previous-version>/` returns successfully and serves the archived docs.
- If the site is stale, inspect the Pages deployment status or cache and report the deployment as pending until the public page is verified.
