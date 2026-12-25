# The Fox & Flask

A two-profile cocktail cabinet built with React, Vite, TypeScript and Netlify Functions. Both members can read and edit both profiles. This project serves one household. The menu is public. The household endpoint checks both Netlify Identity and a server-side email list.

## Choose how to run it

- For a static Netlify site, extract Fox-and-Flask-Netlify.zip and drag the folder containing index.html to https://app.netlify.com/drop. Each browser stores its own cabinet. Settings → Export JSON lets you transfer data.
- For two devices sharing one cabinet, use the source project below. Keep the static and shared versions on separate site origins to avoid mixing local data. The initial inventory is embedded in the public bundle, so remove personal labels in src/model.ts and src/main.tsx before deployment if desired.

## Deploy with sharing

1. Extract the source archive and commit its contents to a private GitHub repository. Keep package.json and netlify.toml at the repository root. No secrets belong in Git.
2. From Netlify, add a project from that repository. Netlify reads netlify.toml for Node 24, npm run build, dist and the Functions directory. Leave VITE_LOCAL unset. Check plan eligibility and credit usage before enabling the database.
3. Enable Netlify Identity under project configuration and change registration to Invite only. Use the production site URL. Configure Netlify Database for the project and verify NETLIFY_DB_URL is available to Functions. The included @netlify/database package supports automatic provisioning on eligible builds. The function initializes its table on first authorized access.
4. Set BAR_EMAILS in the Netlify environment for Functions on production to the two invited email addresses separated by a comma. Do not prefix this variable with VITE_. Redeploy. Leave preview access unconfigured.
5. Invite each email from Netlify Identity. Open each invitation at the site root, set a password in Settings and select the appropriate profile. The first member should save the initial cabinet before the second signs in. Use Settings → Save changes after edits and Refresh on the other device. Concurrent changes are rejected. Export unsaved edits before refreshing to resolve a conflict. Cloud edits remain in memory until saved. Signing out returns to the separate local cabinet.
6. Verify in two browsers. Add mint on one, save and refresh the other. Confirm that a signed-out GET to /.netlify/functions/bar returns 403. The API is never served from the offline cache. Do not use a shared device for private notes.
7. On iPhone, use Safari → Share → Add to Home Screen. The menu and images cache after the first successful online visit. Offline users can work in device mode. Back up local data before clearing site storage.

## Development

Use Node 24. Run npm ci, npm test, npm run build and npm run preview. npm run dev starts Vite for local UI development. For Functions use netlify dev with a separate test project. For a device-only build run VITE_LOCAL=yes npm run build on macOS or Linux. Running node standalone.mjs after that build writes the standalone HTML one directory above the project.

## Recipe data

src/drinks.json contains 91 entries. Each classic links to https://iba-world.com/iba-cocktail/{source}/ (reviewed 2026-12-23). Measurements use home defaults for dashes, top-ups and spoons. Methods are simplified original instructions. Variations link to a base recipe where applicable. House and zero-proof originals have no external source. The generated photographs illustrate drink families and repeat across the menu.

Water, ice and basic tools are assumed. Cointreau satisfies triple sec. Related variants appear within recipe details. Stock is tracked by presence, without decrementing quantities. US fluid ounces are converted from millilitres. Taste ratings and favourites break ties within availability groups. Recent records the most recent order of unique drinks made.
