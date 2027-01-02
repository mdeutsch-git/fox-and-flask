# The Fox & Flask

The menu, search, serving controls and manual recipe entry work without an account. Choose **Explore → Add recipe** to enter a recipe or sign in for a photo scan. After the first successful hosted visit the public menu works offline. On iPhone, use Safari → Share → Add to Home Screen.

For [bartender.deutschlan.ca](https://bartender.deutschlan.ca/), use **Settings → Continue with Google** after completing [Household setup](#household-setup). If you already set up Auth0 and Netlify, start with [Connect Google to Auth0](#3-connect-google-to-auth0). Device mode also works without sign-in.

## Keep your bar after a reload

- **Home → Fresh & pantry** suggests up to eight common ingredients missing from your bar and used in visible recipes. Tap an ingredient to stock it. The list shrinks as you run out of suggestions and disappears when complete. To remove an item, tap it in **My bar → In stock**.
- **Session only** means Google sign-in works but shared storage is off. If you have already entered stock, use **Settings → Export JSON** before reloading. The site owner can enable storage by setting `BAR_SYNC` to exactly `yes` in the intended Netlify deploy context and deploying after review. [Netlify applies environment changes on the next deploy](https://docs.netlify.com/build/functions/environment-variables/). No second household member or photo import key is required.
- **Shared bar** saves stock changes automatically, including removing stocked items from the shopping list. Wait for **Stock saved** before reloading. If a shared recipe, shopping edit or restored backup is awaiting review, use **Settings → Save changes** to save it together with your stock. On versions without autosave, use **Save changes** after every batch of stock edits.
- **Recovering session-only stock** works with the same signed-in membership. If the shared bar is empty, use **Settings → Restore JSON**, review the cabinet and profile, then **Save changes**. A restore replaces the displayed contents. If the bar already has data, export it first and reconcile changes before saving. Guest stock is kept separately.
- **Reloading a signed-in tab** asks Auth0 to restore the session. If the browser blocks background access to Auth0, the app may briefly visit Auth0 and return. A valid session can resume without choosing a Google account again. If Auth0 requires interaction, sign in again to see the saved shared bar. The device cabinet shown while signed out is separate.

## Make the menu yours

These controls work offline in device mode. No additional services or schema changes are required.

- **Explore → Add recipe → Enter manually** adds a drink. Enter the amounts for the whole batch and the number of servings it makes.
- Under the recipe name, tap **Recipe photo → Change**, choose one of the 16 built-in photos, then save the recipe. You can do this while adding, editing, copying or reviewing a scan. Copies start with the source photo. Only the chosen photo number is saved. Scans never become cover photos.
- **Edit recipe** opens a saved drink with its one-serving quantities, even when you were viewing several servings. Change the name, ingredients, amounts, units, directions or garnish, then tap **Save changes**. Favourites, ratings, notes and history stay attached.
- **Create my version** starts a separate copy with a suggested name. Change it to taste and select **Save my version**. The source stays intact. A copy starts with its own blank notes and ratings.
- **Explore → My recipes** brings together manual entries, scans, copies and edited menu drinks. This replaces the Imported filter.
- **Restore original** appears below the method on edited built-in drinks. Confirm to undo the recipe edits. Your notes and separate versions stay intact. Original menu names remain reserved so they can always be restored.
- **Hide recipe** removes a drink from your profile’s menu, favourites view, recommendations and shopping suggestions. Go to **Explore → Hidden → Show recipe** to bring it back. Existing shopping list items and personal records stay in place.

Recipes and edits belong to the cabinet. The two local profiles see the same recipes. When household sync is enabled, **Settings → Save changes** sends recipe changes to the shared cabinet and hidden choices to your personal record. Use **Delete recipe** only to remove a custom drink for everyone using that cabinet.

After updating, reopen the app on each device before sharing a new photo choice. Older builds reject the new optional `photoId` field. Existing recipes and backups keep their previous images until you choose another.

## Where the data goes

- **Device mode** keeps two local profiles for compatibility with earlier backups. Anyone using the device can read them. The app reads the old `localStorage.fox` if necessary and writes device edits to `fox.device.v2`. Export before clearing site storage. Signing in never uploads the device cabinet.
- **Approved members** share stock, shopping and recipes when sync is on. Favourites, notes, ratings, recent drinks, hidden choices and the profile name belong to the signed-in member. The empty household starts with no inventory. Stock taps can save automatically. Use **Settings → Save changes** for other edits, then **Refresh** on another device. Unsaved edits stay in memory. The cabinet and personal record have independent revisions. On a conflict, export your edits, refresh and compare before reapplying them. A successful save of the first record stands if the second conflicts.
- **Backups** in device mode include both local profiles. A signed-in member’s backup contains the shared cabinet and only that member’s profile, and restores to the same membership. A restore replaces the displayed data after confirmation. Review it before saving to the server. Store exports outside Git.
- **Photo scans** require online household verification before the camera or photo selector appears. The phone resizes a picture of one written recipe to JPEG, up to 1600 pixels on its longest side. Crop out sensitive details. Only **Scan recipe** sends the preview to the function, Tetrate and the model provider. A reserved attempt counts even if the provider times out. The app never automatically retries a paid request. Review the full batch, yield, quantities, units, garnish and directions, then select **Save recipe**. Ingredient quantities scale to one serving. Amounts written in free text stay unchanged. Use manual entry after a failed scan.

## Development

Use Node 24 and npm from the repository root.

```sh
npm ci
npm test
npm run build
npm run preview
```

`npm run dev` starts the Vite UI. For both functions use the Netlify CLI with `netlify dev --port 8888` in an isolated development project. A local environment file or exported variables can supply the settings below. Never point tests at a household database. Automated tests use an in-memory PostgreSQL instance, ephemeral test keys and simulated external services.

A static upload supports device mode only. Keep it on a separate origin from hosted sharing. For the standalone edition, run `VITE_LOCAL=yes npm run build` on macOS or Linux and then `node standalone.mjs` to write `../Fox-and-Flask.html`. Use a secure origin or localhost for hosted sign-in.

## Household setup

The production values below are for **`https://bartender.deutschlan.ca/`**. You can enable Google sign-in first, shared storage second and paid photo imports last. Device mode stays available without an account. Before switching modes, use **Settings → Export JSON** on any device with recipes or stock you want to keep. Signing in starts a separate cabinet.

### Set up an isolated preview

Rehearse these steps on a stable HTTPS preview with a separate Auth0 application, API, Action, empty database and test addresses. Replace `preview.example.org` throughout with the real preview host, including in the audience and claim namespace. Keep localhost and preview URLs in the test application only. Avoid wildcard redirects. Keep secrets out of untrusted builds. Check the Netlify production branch, deploy previews, branch deploys and build hooks **before pushing**. Apply production settings only after review.

### 1. Create the Auth0 application

In the [Auth0 Dashboard](https://manage.auth0.com/), open **Applications → Applications → Create Application**. Name it **The Fox & Flask**, select **Single Page Application**, then open **Settings**. Copy the **Domain** and **Client ID** for Netlify. Use the same Auth0 host throughout. The [React SDK](https://auth0.com/docs/quickstart/spa/react) uses Authorization Code with PKCE. Leave the client secret out of the app and Netlify.

| Auth0 application setting | Production | Test application only |
| --- | --- | --- |
| Allowed Callback URLs | `https://bartender.deutschlan.ca/` | `https://preview.example.org/`, `http://localhost:8888/` |
| Allowed Logout URLs | `https://bartender.deutschlan.ca/` | `https://preview.example.org/`, `http://localhost:8888/` |
| Allowed Web Origins | `https://bartender.deutschlan.ca` | `https://preview.example.org`, `http://localhost:8888` |
| Allowed Origins (CORS) | `https://bartender.deutschlan.ca` | `https://preview.example.org`, `http://localhost:8888` |

[The app](src/auth.tsx) returns to the root for both login and logout. Keep the trailing slash on those two URLs and omit it on origins. Under **Advanced Settings → Grant Types**, enable **Authorization Code** and **Refresh Token**. Enable [refresh token rotation](https://auth0.com/docs/secure/tokens/refresh-tokens/configure-refresh-token-rotation) and expiration, then save. Tokens stay in memory. Safari may prompt again after a restart.

The SDK checks for an existing session when the app starts. After a successful sign-in, the tab keeps a single `fox.resume.<client ID>` flag in session storage. If the SDK cannot restore the session online, the app consumes this flag before one [silent authentication redirect](https://auth0.com/docs/authenticate/login/configure-silent-authentication) with `prompt=none`. No tokens, member details or stock are stored in the flag. Sign-out clears it. A return from Auth0 always requires a fresh server membership check. Browser restrictions, clearing site data, closing the tab or an expired Auth0 session can still require sign-in.

### 2. Register the household API

1. Open **Applications → APIs → Create API**. Name it **The Fox & Flask Household API**, set **Identifier** to `https://bartender.deutschlan.ca/api` and choose **RS256**. For the preview API use `https://preview.example.org/api`.
2. In the API settings, turn on **Allow Offline Access** for refresh tokens. Under [Application Access Policy](https://auth0.com/docs/get-started/apis/api-access-policies-for-applications) choose **Per-app authorization** for **User-Delegated Access** and save.
3. On the same API, open **Application Access**. Find **The Fox & Flask** single-page application by matching its Client ID to `VITE_AUTH0_CLIENT_ID`. Select **Edit → User-Delegated Access → Grant Access → Save**. Reopen the entry to verify the [user-delegated grant](https://auth0.com/docs/get-started/applications/application-access-to-apis-client-grants). The app asks for no custom API permissions and needs no machine-to-machine **Client Access** grant. Repeat for the test application on its own API.
4. The identifier is the token audience. It needs no new DNS record, route or Netlify redirect. If you already registered a different API identifier, use that exact value in the Action and both audience variables below. It must differ from the SPA Client ID.

### 3. Connect Google to Auth0

For the existing site, keep the Auth0 SPA, API, Netlify database and eight sign-in variables. The live Auth0 tenant already redirected the new client to Google in a preflight check. Check **Authentication → Social → Google / Gmail** for the existing connection and confirm it uses your own Google credentials before release. If already configured, go to [step 4](#4-install-the-google-post-login-action). If the database already has approved members, read the account transition note below first.

1. In [Google Cloud Console](https://console.cloud.google.com/), select a project and open **Google Auth Platform**. Under **Branding**, use **The Fox & Flask**, supply the support and developer contact addresses and follow [Auth0's Google instructions](https://auth0.com/docs/authenticate/identity-providers/social-identity-providers/google) for authorized domains. For personal Google accounts choose **External** under **Audience**. Add the household test accounts while testing. Request only basic identity, email and profile access.
2. Under **Clients**, create an OAuth client of type **Web application**. Use the Auth0 host configured for this environment. The current production tenant uses these values.

| Google OAuth client field | Value |
| --- | --- |
| Authorized JavaScript origins | `https://dev-kb0rpcmphxitnm6q.us.auth0.com` |
| Authorized redirect URIs | `https://dev-kb0rpcmphxitnm6q.us.auth0.com/login/callback` |

Google returns to Auth0 at `/login/callback`. Auth0 then returns to the SPA at `https://bartender.deutschlan.ca/` using step 1. If you change Auth0 hosts, update the Google URLs and issuer settings together.

3. In Auth0, open **Authentication → Social → Google / Gmail**. Edit the existing connection or create one with **Create Connection**. The app requests the connection named `google-oauth2`. Use your Google OAuth **Client ID** and **Client Secret** here only. Use your own credentials for production. Keep the SPA's Auth0 Client ID in Netlify.
4. On the Google connection's **Applications** tab, enable the matching **The Fox & Flask** SPA and save. Check the SPA's **Connections** tab. At cutover, disable passwordless email and unused connections for this SPA only. Leave connections used by other apps intact. No separate email sender is needed.

**Existing accounts.** Auth0 treats [identities from different providers](https://auth0.com/docs/manage-users/user-accounts/user-account-linking) separately. An empty `fox_members` table needs no migration. If a member previously signed in via email, the same address with a new Google subject is blocked. Back up the database and verify control of both identities before arranging a reviewed account transition. Preserve the member UUID, profile, history and scan usage. Never delete the member row or automatically link accounts by email. Signing out of the app ends the Auth0 session. Google can remain signed in on that device.

### 4. Install the Google Post Login Action

In **Actions → Library**, edit the existing **Fox & Flask household claims** Action or create a **Login / Post Login** Action. Replace the old email-only code with the full contents of [auth0/post-login.cjs](auth0/post-login.cjs). In the Action editor's **Secrets** panel, add the following three entries. Auth0 reads these independently of Netlify. Use the matching test values for a separate preview Action.

| Action secret name | Production value |
| --- | --- |
| `AUTH0_CLIENT_ID` | The **Auth0 SPA Client ID** from step 1, matching `VITE_AUTH0_CLIENT_ID` |
| `AUTH0_AUDIENCE` | `https://bartender.deutschlan.ca/api` |
| `AUTH0_CLAIM_NAMESPACE` | `https://bartender.deutschlan.ca/claims` |

Select **Deploy** in the Auth0 editor. Under **Actions → Flows → Login** (or **Triggers → Post Login**), [attach the Action](https://auth0.com/docs/customize/actions/write-your-first-action) once and select **Apply**. Remove any superseded email-only Action for this app. Sign out and start a fresh Google sign-in so the browser obtains new tokens.

The Action sets the namespaced `/provider`, `/email` and `/email_verified` [access token claims](https://auth0.com/docs/actions/reference/post-login/post-login-api-object) only for verified Google accounts on this SPA and API. Both [protected functions](netlify/lib/auth.ts) require `google-oauth2`, a verified address in `BAR_EMAILS` and a valid signed access token. Google sign-in alone grants no household access. Old tokens without the provider claim are rejected.

**Verify the Action after a Google sign-in.** In Auth0, go to **Monitoring → Logs → latest Successful Login for The Fox & Flask → Action Details**. [Check the execution](https://auth0.com/docs/customize/actions/test-actions) for **Fox & Flask household claims**. A missing entry means you should check the Login flow. Even a successful execution can skip all three claims if an Action secret is missing, the SPA or audience differs, or the Google email is unverified. Check the deployed code for `google-oauth2` and `api.accessToken.setCustomClaim`. After changing Auth0, sign out of the app and sign in again. Retrying with the current token keeps its old claims. Auth0-only changes require no Netlify build.

### 5. Prepare the existing Netlify database

Use the source build in `netlify.toml` with Node 24, `npm run build`, publish directory `dist` and functions under `netlify/functions`. Keep `VITE_LOCAL` unset. Protect or disable the old Identity deployment during migration. This code has no Netlify Identity dependency.

**Use the Git deploy workflow.** The [initial migration](netlify/database/migrations/0001_fox_household.sql) is in Netlify's [automatic migrations directory](https://docs.netlify.com/build/data-and-storage/netlify-database/migrations/). Netlify supplies the database connection for each branch. Leave its managed variables in place. This workflow requires no local PostgreSQL installation, copied connection string or manual SQL paste.

1. In Netlify, confirm the project for `bartender.deutschlan.ca` has **Data & Storage → Database** and that Deploy Previews are enabled. Check the production branch and automatic publishing settings.
2. Push the feature branch and open a pull request. Wait for the **Deploy Preview** to succeed. Netlify applies the migration to the preview database branch before making the preview available. A preview branch can contain a copy of production data. Use a separate empty test project for household tests if needed.
3. Open **Data & Storage → Database → Database branches**. Choose **View/edit** on the branch for that **pull request**, then verify the five tables below. If the preview failed, check its deploy log for migration errors before proceeding.
4. **Stop for review before merging.** When approved, back up any existing production data. Publishing the production deploy applies pending migrations to production. With automatic publishing enabled, merging to the production branch can trigger this immediately. Verify the same tables on the production branch before enabling household access.

| Table | Expected on a new database |
| --- | --- |
| `fox_cabinet` | One empty cabinet with `id = 1` and `rev = 0` |
| `fox_members` | Empty until an approved member signs in |
| `fox_personal` | Empty until an approved member signs in |
| `fox_scan_usage` | Empty until the first scan reservation |
| `fox_legacy_import` | Empty unless the optional legacy import runs |

The migration preserves an existing cabinet and leaves the old `fox_household` table untouched. If you already ran [db/schema.sql](db/schema.sql) manually, keep the tables. Netlify can apply this initial migration over that schema. Keep published migrations unchanged and add a new numbered migration for future changes.

**Local CLI.** With the default local setup, [`netlify database migrations apply`](https://docs.netlify.com/build/data-and-storage/netlify-database/cli/) operates on a development database. Its success does not establish that the hosted branch has the tables. Keep `NETLIFY_DB_URL` unset when testing locally. Never reset a database to troubleshoot a missing hosted migration.

### 6. Configure Netlify and enable features in stages

**Netlify Free works with this app. Leave Scopes set to All scopes.** The “Used by” column below describes which part of the app reads each variable. You can skip the paid scope selector. [Netlify Functions can read variables set to all scopes](https://docs.netlify.com/build/functions/environment-variables/).

1. Open **Project configuration → Environment variables → Add a variable** on the site. For sign-in, add only the first eight entries through `BAR_EMAILS`. Netlify manages `NETLIFY_DB_URL`. Leave the sync and scan variables unset for now.
2. Under **Values**, choose **Different value for each deploy context**. [Deploy contexts](https://docs.netlify.com/build/environment-variables/overview/#value-per-deploy-context) control which deploy gets a value. Use test settings only on a trusted preview. After approval, fill in **Production** for `bartender.deutschlan.ca`. Leave unused contexts empty. If you already entered a production value for all contexts, edit it to remove it from previews and branch deploys.
3. Save the variables and rebuild the intended deploy. For a schema-only preview, you can skip the eight sign-in variables and stay in device mode.

With **All scopes**, build scripts can read the variables. Only run trusted builds with private values. The [Vite client](https://vite.dev/guide/env-and-mode#env-variables) exposes the three `VITE_AUTH0_*` settings publicly. Keep the other names exactly as listed. Never add a `VITE_` prefix to the email list, database URL or Tetrate key. The SPA needs no Auth0 client secret.

Replace `YOUR_AUTH0_DOMAIN` with the Auth0 host from step 1. The current live site uses `dev-kb0rpcmphxitnm6q.us.auth0.com`. Replace `YOUR_SPA_CLIENT_ID` with the same Auth0 SPA Client ID used in the Action. For the preview use the test application's values and replace the site host in both audiences and the namespace.

| Variable | Used by | Value |
| --- | --- | --- |
| `VITE_AUTH0_DOMAIN` | Builds | `YOUR_AUTH0_DOMAIN` (host only) |
| `VITE_AUTH0_CLIENT_ID` | Builds | `YOUR_SPA_CLIENT_ID` |
| `VITE_AUTH0_AUDIENCE` | Builds | `https://bartender.deutschlan.ca/api` |
| `AUTH0_ISSUER` | Functions | `https://dev-kb0rpcmphxitnm6q.us.auth0.com/` for production. Use `https://YOUR_AUTH0_DOMAIN/` for other tenants. |
| `AUTH0_AUDIENCE` | Functions | `https://bartender.deutschlan.ca/api` |
| `AUTH0_CLIENT_ID` | Functions | `YOUR_SPA_CLIENT_ID` |
| `AUTH0_CLAIM_NAMESPACE` | Functions | `https://bartender.deutschlan.ca/claims` (no final slash) |
| `BAR_EMAILS` | Functions | Verified Google account addresses separated by commas. Use each account's primary address. |
| `NETLIFY_DB_URL` | Functions | Supplied by Netlify Database. Keep the connection string private. |
| `BAR_SYNC` | Functions | Leave unset for sign-in testing. Set to `yes` for sharing. |
| `SCAN_DAILY_LIMIT` | Functions | Leave unset to disable paid scans. Later use a positive integer per member per UTC day. |
| `TETRATE_API_KEY` | Functions | Leave unset until step 7. Use a dedicated private key per environment. |
| `TETRATE_MODEL` | Functions | Leave unset until step 7. Use an image-capable model ID verified for this key. |

**Sign-in only.** Rebuild the isolated preview with the Auth0 settings and `BAR_EMAILS`. Open **Settings → Continue with Google**, choose an approved Google account and confirm Settings shows your email and **Cabinet sync is off**. The database now has a membership and personal record. Edits in this mode last only for the session. Sign out and check that your device cabinet returns. Approved members may see the photo picker, but the scan function rejects requests before calling the model while `SCAN_DAILY_LIMIT` is unset.

**Shared cabinet.** Set `BAR_SYNC=yes` and redeploy the preview. If migrating an old cabinet, follow [the migration instructions](#optional-migration-of-a-legacy-two-profile-cabinet) before saving edits. Otherwise add an ingredient in **My bar**, wait for **Stock saved**, then reload and verify the ingredient is still stocked. Save a test recipe with **Settings → Save changes**. To test sharing, add another approved address to `BAR_EMAILS`, redeploy the preview and sign in as the second member on another device. Select **Refresh**. Check the shared recipe appears and the first member's notes stay private. Keep scans disabled until the spending limit is ready.

#### Troubleshoot sign-in

If Google returns you to the app but your household doesn't load, open **Account settings → Retry shared cabinet**. In the browser's **Network** panel, filter for `bar?membership` and note the HTTP status and any `code` in the JSON response. Never share request headers, tokens or a network export. Opening the endpoint in a new tab omits the access token and returns 401.

Older builds say “Could not verify membership. Retry when online.” for any HTTP error other than 401 or 403. For a 503 without a code, first check the five function settings from `AUTH0_ISSUER` through `BAR_EMAILS` in the affected deploy context. Keep the final slash on the issuer and leave it off the claim namespace. Confirm the published deploy includes the latest values. Next check that the [database branch](https://docs.netlify.com/build/data-and-storage/netlify-database/dashboard/) for that deploy has both `fox_members` and `fox_personal`. Membership requires PostgreSQL even with sync and photo imports disabled. No manual member insert is needed.

| Symptom | First check |
| --- | --- |
| Settings still shows **Device mode** | Check all three `VITE_AUTH0_*` build values, leave `VITE_LOCAL` unset and rebuild the intended context. Reopen the app after the new service worker activates. |
| Auth0 reports a callback mismatch | Compare the exact host and root slash with step 1. Start login on the registered domain. |
| Sign-in returns to the menu before reaching Google | Check the **User-Delegated Access** grant in [step 2](#2-register-the-household-api). Save the grant and retry sign-in. Changing only this Auth0 grant requires no Netlify rebuild. |
| Auth0 reports `the connection is not enabled` | Under **Authentication → Social → Google / Gmail → Applications**, enable the matching SPA. Verify the connection is named `google-oauth2`. |
| Google reports `redirect_uri_mismatch` | Verify the OAuth web client in Google Cloud uses the Auth0 callback from [step 3](#3-connect-google-to-auth0), including `/login/callback`. |
| Membership returns 401 after login | Check the issuer, audience, RS256 signing, SPA Client ID and token renewal. A signed-out 401 is expected. |
| 403 · older build says “This account is not approved” | Check the **Response** tab for `bar?membership`. If it also says “not approved”, check both the Google Action and the email list below. If it says “Account binding changed”, review the existing membership. |
| 403 · `google_claims` | Follow [step 4](#4-install-the-google-post-login-action). The verified Google details are missing or invalid. Check that the Action and Netlify use the same namespace without a trailing slash. |
| 403 · `email_not_approved` | In Auth0 **User Management → Users**, check the primary email of the Google identity you selected. Compare it with the intended `BAR_EMAILS` entry in Netlify for this deploy context. Use plain comma-separated addresses without quotes, brackets, display names or aliases. Redeploy after reviewing any changes to Netlify settings. |
| 403 · `binding_changed` | Follow the [existing account guidance](#3-connect-google-to-auth0) before moving an email-based membership to Google. Keep the existing member record. |
| 403 · `site_origin` | Open the registered household site directly and sign in again. |
| 503 · `auth_config` | In [Cloud compute → Functions → bar](https://docs.netlify.com/build/functions/logs/), look for “Check household settings in Netlify” after a retry. The log lists only missing or invalid variable names. Correct the values for this deploy context and [redeploy after review](https://docs.netlify.com/build/functions/environment-variables/). |
| 503 · `signing_keys` | Verify the tenant host in `AUTH0_ISSUER` against `VITE_AUTH0_DOMAIN`. Retry after the tenant's signing keys are available. |
| 503 · `database_config` | Check that Netlify Database is attached to the project for this deploy. Netlify manages the connection. See [database troubleshooting](https://docs.netlify.com/build/data-and-storage/netlify-database/troubleshooting/). |
| 503 · `database_schema` | Check the deploy's migration log and [step 5](#5-prepare-the-existing-netlify-database) for missing tables or columns. Use the production branch for `bartender.deutschlan.ca`. |
| 503 · `database_unavailable` | Check database availability and usage limits. Retry when available. Leave existing member records intact. |

### 7. Optional Tetrate photo imports

Create a dedicated key in the [Tetrate console](https://docs.tetrate.ai/agent-router-service/quickstarts/make-an-api-call/). Set a spending cap and check provider and fallback policies, retention and image handling. Check `GET /v1/models` with that key in a trusted environment and verify the selected model supports image URL input with a JPEG data URL. Set `TETRATE_API_KEY`, `TETRATE_MODEL` and a small `SCAN_DAILY_LIMIT` such as `1` in the preview, then redeploy it. The function calls `https://api.router.tetrate.ai/v1/chat/completions` once per accepted request. Never put the key in the browser.

The function rejects payloads over 2,900,000 bytes, reserves quota atomically by member and UTC date, and returns HTTP 429 with a retry delay at the cap. Verify the additional six-per-minute IP and domain rule in the [Netlify deploy log](https://docs.netlify.com/manage/security/secure-access-to-sites/rate-limiting/). Local tests exercise the database cap separately from the platform rule.

## Optional migration of a legacy two-profile cabinet

Skip for a fresh household. Use a secure directory outside the repository and an explicit database target. Rehearse against disposable copies first. Never use profile names to infer ownership.

1. Freeze legacy writes and take a database snapshot. Export the old device JSON from Settings, or point `NETLIFY_DB_URL` at the **old** database and export the row to a new file. The export refuses to overwrite a file.
2. Review counts offline. Identify which person owns each profile by inspecting the backup privately.

```sh
node scripts/migrate.mjs --export /secure/fox-bar.json
node scripts/migrate.mjs --dry-run /secure/fox-bar.json
```

3. Switch `NETLIFY_DB_URL` to the **new** database with the schema applied. Have both approved accounts sign in once before any edits. In the trusted database console, use `SELECT id, issuer, subject, email FROM fox_members` to verify each identity. Create `/secure/owners.json` containing a JSON array of two distinct member UUID strings in the order of legacy `people[0]` and `people[1]`.
4. Confirm the target, mapping and snapshot, then run the following command only when ready to import.

```sh
node scripts/migrate.mjs --apply /secure/fox-bar.json /secure/owners.json --confirm
```

The transaction requires untouched destination revisions. It converts recipe-name references to stable IDs, keeps unresolved names under a legacy prefix and imports both profiles and the cabinet together. Repeating the same backup and mapping is a no-op. A changed mapping, existing edits or missing membership stops the import. Refresh both accounts, compare counts and verify private notes separately. Keep exports, mapping files and snapshots encrypted and outside source control.

## Verification and release checks

| Check | Verification record |
| --- | --- |
| Baseline | All 13 existing tests passed on Node 24.24.0. The tracked commit built. The working copy initially lacked the handover's photo parser required by the untracked scan function. |
| Initial recipe editor release | Clean npm install, 35 tests and production build passed. Vite reported dependency directive and bundle size warnings. |
| Recipe photo gallery | All 58 tests and the Node 24 build passed locally. Chrome loaded all 16 choices offline at 320 and 390 px wide and in the standalone HTML. Save, cancel, edit, reload and display checks passed. Automated tests covered backup restoration and sharing with a disposable database. |
| Device-mode review of `8f7d1f1` | The live JS and CSS matched the Node 24 build. Offline reload, manual entry and local stock changes passed in Chrome. The Netlify badge intercepted mobile navigation taps. 34 of 35 local tests passed. The Mezcal Margarita's `tsb` unit blocked edits and copies. |
| Google sign-in | All 42 tests and the Node 24 build passed locally. Mobile Chrome with the real Auth0 SDK and simulated OAuth and function responses verified Google redirects, PKCE, error handling, account sign-out and return to the scan picker without uploading a photo. |
| Membership troubleshooting | All 49 tests and the Node 24 build passed locally. The Netlify Database emulator reproduced the old 503 for an omitted issuer slash and a missing schema. Tests distinguish missing Google claims, unapproved email addresses and membership conflicts. The site owner confirmed Google sign-in on the hosted site. |
| Stock and reload | 54 tests passed and the Node 24 build succeeded. Mobile-sized Chrome with the real SDK, a simulated Auth0 tenant, the local bar function and a disposable Netlify Database saved an ingredient and reloaded it after a blocked iframe check. Logout and session expiry did not trigger a redirect loop. The tests also cover rapid taps, conflicts, pending restores and disabled sync. |
| Netlify migration | CLI 27.33.0 applied the migration to two disposable local databases. A fresh install created five tables and one cabinet, a second run skipped the migration, and an existing manual installation kept its stock and revision. The Node 24 build passed. 35 of 36 tests passed with the same Mezcal Margarita failure. Hosted migration verification is pending. |
| Functions | Netlify Dev served both endpoints locally with HTTP 401 and private no-store headers for missing credentials. |
| Simulated | Local RS256 keys, mocked JWKS, router and SDK responses, and disposable PGlite PostgreSQL verified invalid tokens, eligibility, isolation, revision conflicts, concurrent quota requests, migration rollback and repeat import. PGlite serializes database execution. |
| Browser | Headless Chrome at mobile sizes with the real SDK and simulated issuer verified PKCE, cancellation, return to picker, authorized save and logout. Offline reload, manual entry, scaling, persistence and cache contents passed. The standalone HTML opened with manual entry available. The recipe editor, variations, restore and hide/show flows were also checked offline at mobile widths. |
| Live Auth0 redirect | A local build with the deployed SPA's public settings requested `google-oauth2` from the current Auth0 tenant. The browser received a redirect to Google and stopped before sending a request to Google. |
| Pending | Hosted stock saves and session restoration, token renewal, hosted PostgreSQL concurrency, Netlify edge rule, Tetrate billing and extraction, and physical iPhone Safari and installed mode. |

Verify a stable isolated preview with two approved Google accounts and one outsider. Test consent, cancellation, token renewal, restart, account switching and logout on iPhone. Save and refresh as the second member, then check that only shared data is visible. Confirm the outsider cannot open the picker or incur charges.

If enabling photo imports, scan one non-sensitive written test recipe in the preview. For two servings with 90 ml bourbon, 40 ml lemon and 30 ml syrup, expect 45, 20 and 15 ml per serving.

**Production requires separate approval.** After verification and approval, take a database snapshot, retain a compatible previous deploy and repeat the chosen stages with the production values. Rebuild and deploy the approved version after each Netlify configuration change. Verify sign-in and logout from `https://bartender.deutschlan.ca/` before enabling sharing. To stop scan spending, disable the router key and unset the daily limit. Keep public browsing available. Roll back only to compatible code or device mode. Never expose migrated data to the legacy whole-profile endpoint.

## Recipe data

The 91 built-in entries include simplified methods and home measures. Classics link to [IBA recipes](https://iba-world.com/). Images illustrate drink families. Imported recipes use custom steps. Water and ice are assumed, Cointreau covers triple sec and stock tracks presence. US fluid ounces are derived from millilitres. Taste ratings and favourites break ties within availability groups. Recent lists unique drinks in last-made order.
