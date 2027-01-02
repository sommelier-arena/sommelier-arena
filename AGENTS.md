# Repository instructions

These instructions apply to work in this repository regardless of which agent or editor performs it.

- Read the relevant package scripts and CI workflow before changing dependencies or build configuration.
- For release and versioning work, follow the root [`RELEASE_PROCESS.md`](RELEASE_PROCESS.md). One command prepares the version on a branch; CI creates the tag and the GitHub Release after the merge. Do not create them by hand.
- Treat a Git tag, GitHub Release, Docusaurus archive, and live deployment as distinct states. Report each accurately.
- After a release, verify the release page and public docs version selector.
- Keep `.github/copilot-instructions.md` aligned with these repository-level instructions; it should link here rather than maintain a separate release process.
