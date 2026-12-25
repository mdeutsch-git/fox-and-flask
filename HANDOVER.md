> **Archive note** — This handover describes the original snapshot. See [README.md](README.md) for the implemented feature branch, configuration and verification results.

# Start here · Git repository session

## Prompt for the next coding session

> Read AGENTS.md and AUTH0-PLAN.md from this handoff. Inspect the connected repository and compare it with the supplied source. Work on a feature branch. Bring over missing photo import functionality and implement the Auth0 email-code plan, preserving existing changes. Run tests and build, then report the diff, configuration still required and any unverified checks. Leave publishing and production deployment for a separate instruction.

## Bring the files across

1. Attach the single Fox-and-Flask-Repo-Handoff.zip to the Git-connected session. Extract it into a temporary directory outside the checkout. No previous files are needed.
2. Check the repository root, branch, working tree, applicable instructions and build settings. If empty, copy the archive contents including .gitignore to the root. If populated, compare by file and merge selectively. Preserve existing README and agent rules. Avoid creating a nested application or replacing newer code.
3. Establish a baseline with Node 24, npm ci, npm test and npm run build. Inspect any existing auth, hosting or data migrations before choosing what to reuse.
4. Follow the implementation order in AUTH0-PLAN.md. If tenant credentials are unavailable, use mocked identity and router responses for local tests. Document remaining live checks. Never add a production bypass.

## Status at transfer

| Area | Evidence |
| --- | --- |
| Source | Full React app, assets, photo capture, editable drafts, Netlify functions and automated tests included |
| Local verification | Six tests passed and production build completed on Node 24.24.0 with existing dependencies matching the lockfile. Build emitted dependency directive warnings. Clean install remains unverified. |
| Authentication | Netlify Identity remains in code. Auth0, personal data separation and per-user quotas are planned. |
| External systems | Repository state, tenant, hosting, database, email delivery, iPhone behavior and live router access are unverified. No remote changes made. |

## Where to work

| Files | Responsibility |
| --- | --- |
| src/main.tsx, src/style.css | Profile selection, settings, sign-in, sync, backups and UI |
| src/Scan.tsx, src/import.ts | Camera, preview, review, normalization and serving conversion |
| src/model.ts, src/methods.ts, src/drinks.json | Bar validation, recipe logic and built-in drinks |
| netlify/functions/scan.ts, netlify/functions/bar.ts | Photo extraction and revision-checked shared saves |
| public/sw.js, offline.mjs | Offline asset caching |
| tests.mjs, netlify.toml | Tests and Netlify build configuration |

At completion, update README.md with the actual deployment steps and record which checks were simulated, run live or still pending.
