# Security and release policy

## Reporting

Contact the project author privately using the author contact in package.json. Include the version, platform, impact and a minimal description. Omit credentials, keyboard input, screenshots and personal files. Use GitHub private vulnerability reporting when enabled. Avoid publishing sensitive reports in issues.

## Code signing policy

The local preview is unsigned. No certificate or signing provider is configured. A checksum detects differences from a trusted copy but does not authenticate a publisher. GitHub provenance is separate from Windows Authenticode. Do not install test root certificates or disable Windows protections.

For public signing, request SignPath Foundation review after documenting all licenses, CI permissions, release reviewers and the project privacy policy. Verify its current terms before enrollment. Never place credentials in repository files or grant signing access to pull requests. Require independent review of the source revision and verify signatures of the installed executable, helper binaries, uninstaller and final installer before announcing a signed release.

## Release controls

Use a clean supported Node environment, npm ci, npm run check, npm run smoke and npm run dist:win. Inspect the complete npm audit separately. Build commands disable publishing. The workflow uses read-only build permissions and separates provenance from compilation. Public repository tags matching the package version produce a short-lived Windows artifact, dependency inventory and checksums. No release is uploaded automatically. Avoid running duplicate CodeQL default and advanced configurations.

Before publishing, enable protected main and release tags, require reviewed changes and successful checks, protect maintainer accounts with MFA, and verify secret scanning, push protection and Dependabot alerts. Review GitHub billing controls before enabling additional services. This build does not download or install updates automatically.
