# Repository instructions

These instructions apply to work in this repository regardless of which agent or editor performs it.

- Read the relevant package scripts and CI workflow before changing dependencies or build configuration.
- For release and versioning work, follow the root [`RELEASE_PROCESS.md`](RELEASE_PROCESS.md). It is the canonical, provider-neutral procedure for SemVer, Docusaurus version archives, CI, tags, GitHub Releases, and deployment verification.
- Treat a Git tag, GitHub Release, Docusaurus archive, and live deployment as distinct states. Report each accurately.
- Do not publish a release unless the required CI checks pass. After publishing, verify the release page and public docs version selector.
- Keep `.github/copilot-instructions.md` aligned with these repository-level instructions; it should link here rather than maintain a separate release process.
