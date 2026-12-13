# Clean release checklist

## Review gates

- [ ] Dry-run test results approved by the owner before any live Gmail action.
- [ ] Public repository name, contents, and visibility explicitly approved before GitHub publication.
- [ ] No license grant unless separately approved by the owner.
- [ ] Live authorization and GitHub publication tracked as separate decisions.

## Prepare a clean public copy

1. Start from a fresh export directory. Copy only the audited runtime source, manifest, public example configuration, synthetic tests, README, and this checklist. Add the approved license only after approval. Do not export a personal workspace or its Git history.
2. Review the exact manifest: include only required services and scopes. Look for any `UrlFetchApp`, external AI integration, webhooks, or other network destinations. If externally transmitted content exists, do not release until it is removed or appropriately documented and approved. The base project should send nothing to third-party services.
3. Check file contents, filenames, Git history, and staged changes for personal addresses and domains, personal label names, vehicle identifiers, private account or project IDs, OAuth tokens, screenshots, message bodies, subject lines, logs, local paths, copies of the private configuration, and accidental dependencies/lockfiles. Example addresses should use reserved example domains; test data should be synthetic.
4. From the clean copy, run `node --test`. Verify the install and customization instructions against the final filenames, function names, default mode, and actual Apps Script editor behavior.
5. Review the final file tree and diffs before asking for approval. Publish only the approved snapshot to the approved GitHub destination. Confirm the public remote, file tree, and license after publication. Do not publish a personal Apps Script project or make an OAuth client public as part of publishing source.
