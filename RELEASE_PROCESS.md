# Release process

Merging a pull request that changes the version publishes it. Other merges publish nothing, unless a version is still pending (see [Check](#check)).

## Publish a version

1. On a branch from the latest `main`, with the tags (`git fetch --tags`) and the docs dependencies (`npm --prefix docs-site ci`):

   ```bash
   npm run release:prepare 0.5.3                  # fixes, maintenance, dependencies
   npm run release:prepare 0.6.0 "Release name"   # new features
   ```

2. Commit, open a pull request, merge it once the checks are green.

On `main`, when every test job is green, CI creates the tag and the GitHub Release with notes listing the merged pull requests. The notes can be edited on GitHub afterwards.

## Which number

| Change | Example | Docs of the previous version |
| --- | --- | --- |
| Fixes, maintenance, dependencies | `0.5.2` → `0.5.3` | not archived |
| New features | `0.5.3` → `0.6.0` | archived under `/docs/v0.5.3/` |
| Deliberate break | `0.6.0` → `1.0.0` | archived under `/docs/v0.6.0/` |

Archives are taken from the published tag, so docs already written for the next version stay out of them.

The product version is the `current` label in `docs-site/docusaurus.config.ts`. The `version` fields of the `package.json` files are not used.

## Check

- The [releases page](https://github.com/sommelier-arena/sommelier-arena/releases) shows the new version.
- The [public docs](https://sommelier-arena.ducatillon.net/docs/) show it in the version menu. Cloudflare Pages deploys them separately: green CI does not prove that they are online.

If the "Publish the release" job fails or is skipped, the version stays pending and the next green merge publishes it, with its own commits included. Temporary cause: re-run the job before merging anything else. Cause in the code: merge only the fix, which publishes the version. The job does nothing when the tag already exists.
