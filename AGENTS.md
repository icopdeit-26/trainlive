# AGENTS.md — TrainLive

## Source of truth
- Repository: `serayamg/trainlive`
- Default integration branch: `main`
- All substantive TrainLive project file changes requested in ChatGPT must be reflected in this repository, not left only in chat, whenever the connected GitHub tools support the required file operations.

## Required workflow on every project-file change
1. **Sync / inspect**: Confirm the repository and default branch, read latest versions of target files, and inspect related dependencies before editing.
2. **Implement**: Apply requested changes to the actual repository files. Keep the smallest sensible diff and preserve existing work.
3. **Validate**: Run applicable checks (tests, build, lint, preview, manual validation) whenever available. State any checks that could not be run.
4. **Commit and push in the same interaction**: Use available GitHub tools to commit all completed, validated project file updates to the repository. Use concise descriptive commit messages. Prefer `main` for low-risk, non-breaking changes when permitted. For high-risk, disruptive or protected-branch changes, use a branch and PR; merge only after required checks/approval.
5. **Verify**: Read back or inspect the successful commit and changed file content where practical. Report branch, commit SHA, paths changed, checks, and any blockers.
6. **Transparency**: Never say a change is live, pushed, merged, or synchronized without a successful corresponding operation. If GitHub cannot be reached, provide changed content as a fallback and explicitly say it is **not yet committed**.

## Chat / GitHub boundary
- Chat messages, generated images, presentation outputs, and files are **not automatically mirrored** by GitHub simply because they appear in the conversation. GitHub synchronization requires an actual connector write for each deliverable.
- When a change produces a document, image, slide, or binary asset, upload the actual verified artifact using a supported file workflow; do not commit an empty placeholder or claim upload if the connector cannot write it.
- These instructions govern subsequent TrainLive work when the agent can access and modify this repository; they do not install a persistent webhook or autonomous background synchronization.

## Safety and quality
- Never commit secrets, credentials, tokens, personal data, or environment files.
- Avoid destructive or force pushes. Respect branch protection, approvals and CI.
- Preserve attribution and project document fidelity; avoid unrequested content rewrites.
- When implementation is blocked, disclose what was and was not completed.

## Production deployment target — Hostinger
- **Production URL:** https://trainlive.rtiinstitute.id/
- **Git source:** GitHub `serayamg/trainlive`, branch `main`; app root `apps/trainlive`.
- Hostinger managed Node.js 22 is supported subject to the checks in `deploy/hostinger/MANAGED-NODE.md`; the VPS Compose option remains supported.
- The older CustomerTrust/Vercel deployment is independent and must not be overwritten or retired as part of this migration.
- Preserve interactive training, class isolation, staff MFA and existing data. Keep the existing LMS feature default-off for TrainLive. Any new enterprise LMS must use its own repo, host-only sessions, origin, database and secrets.
- Merge only after integration CI succeeds for the current head. Verify the deployed commit, HTTPS, `/api/health` ready:true, admin login, class UAT, backup/restore and privacy approval before public release. Do not treat a build or placeholder page as go-live.
