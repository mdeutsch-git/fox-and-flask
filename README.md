# The Fox & Flask

The menu, search, serving controls and manual recipe entry work without an account. Choose **Explore → Add recipe** to enter a recipe or sign in for a photo scan. After the first successful hosted visit the public menu works offline. On iPhone, use Safari → Share → Add to Home Screen.

The [live site](https://bartender.deutschlan.ca/) works in device mode. To enable email sign-in with the existing Netlify database, follow [Household setup](#household-setup). See [Verification and release checks](#verification-and-release-checks) for the checks still pending.

## Make the menu yours

These controls work offline in device mode. No additional services or schema changes are required.

- **Explore → Add recipe → Enter manually** adds a drink. Enter the amounts for the whole batch and the number of servings it makes.
- **Edit recipe** opens a saved drink with its one-serving quantities, even when you were viewing several servings. Change the name, ingredients, amounts, units, directions or garnish, then tap **Save changes**. Favourites, ratings, notes and history stay attached.
- **Create my version** starts a separate copy with a suggested name. Change it to taste and select **Save my version**. The source stays intact. A copy starts with its own blank notes and ratings.
- **Explore → My recipes** brings together manual entries, scans, copies and edited menu drinks. This replaces the Imported filter.
- **Restore original** appears below the method on edited built-in drinks. Confirm to undo the recipe edits. Your notes and separate versions stay intact. Original menu names remain reserved so they can always be restored.
- **Hide recipe** removes a drink from your profile’s menu, favourites view, recommendations and shopping suggestions. Go to **Explore → Hidden → Show recipe** to bring it back. Existing shopping list items and personal records stay in place.

Recipes and edits belong to the cabinet. The two local profiles see the same recipes. When household sync is enabled, **Settings → Save changes** sends recipe changes to the shared cabinet and hidden choices to your personal record. Use **Delete recipe** only to remove a custom drink for everyone using that cabinet.

## Where the data goes

- **Device mode** keeps two local profiles for compatibility with earlier backups. Anyone using the device can read them. The app reads the old `localStorage.fox` if necessary and writes device edits to `fox.device.v2`. Export before clearing site storage. Signing in never uploads the device cabinet.
- **Approved members** share stock, shopping and recipes. Favourites, notes, ratings, recent drinks, hidden choices and the profile name belong to the signed-in member. The empty household starts with no inventory. Use **Settings → Save changes** to publish edits, then **Refresh** on another device. Edits stay in memory until saved. The cabinet and personal record have independent revisions. On a conflict, export your edits, refresh and compare before reapplying them. A successful save of the first record stands if the second conflicts.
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

The production values below are for **`https://bartender.deutschlan.ca/`**. You can enable email sign-in first, shared storage second and paid photo imports last. Device mode stays available without an account. Before switching modes, use **Settings → Export JSON** on any device with recipes or stock you want to keep. Signing in starts a separate cabinet.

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

### 2. Register the household API

1. Open **Applications → APIs → Create API**. Name it **The Fox & Flask Household API**, set **Identifier** to `https://bartender.deutschlan.ca/api` and choose **RS256**. For the preview API use `https://preview.example.org/api`.
2. In the API settings, turn on **Allow Offline Access** for refresh tokens. Where [application access policies](https://auth0.com/docs/get-started/apis/api-access-policies-for-applications) are available, choose **Per-app authorization** for **User-Delegated Access**, then authorize the matching SPA under **Application Access**. The app needs no machine-to-machine grant.
3. The identifier is the token audience. It needs no new DNS record, route or Netlify redirect. If you already registered a different API identifier, use that exact value in the Action and both audience variables below. It must differ from the SPA Client ID.

### 3. Enable email codes

1. Use [Universal Login](https://auth0.com/docs/authenticate/passwordless/passwordless-with-universal-login). Under **Authentication → Authentication Profile**, select **Identifier First**. Check other apps in the tenant before changing shared settings.
2. Open **Authentication → Passwordless → Email** and enable [email one-time passwords](https://auth0.com/docs/authenticate/passwordless/authentication-methods/email-otp). Keep the code in the email template. The app requests the `email` connection and users enter the code in the original browser window.
3. In the connection's **Applications** tab, enable **The Fox & Flask**. Disable unused database and social connections for this application only. For first-time sign-in, allow passwordless sign-ups or provision the approved email identities in advance.
4. Use Auth0's built-in email provider only for testing. For production, configure your own email provider and verified sender. Use **The Fox & Flask** and the [public fox mark](https://bartender.deutschlan.ca/fox.svg) for branding. Test delivery, resend, invalid and expired codes.

### 4. Add the verified email to the access token

In **Actions → Library → Create Action → Create Custom Action**, name the Action **Fox & Flask household claims** and select **Login / Post Login**. In this production example replace `REPLACE_WITH_SPA_CLIENT_ID` with the Client ID from step 1. For the test Action also substitute the preview audience and namespace. The functions read [access token claims](https://auth0.com/docs/actions/reference/post-login/post-login-api-object).

```js
exports.onExecutePostLogin = async (event, api) => {
  const audience = "https://bartender.deutschlan.ca/api";
  const clientId = "REPLACE_WITH_SPA_CLIENT_ID";
  const namespace = "https://bartender.deutschlan.ca/claims";
  if (event.resource_server?.identifier !== audience ||
      event.client.client_id !== clientId ||
      event.connection?.strategy !== "email" ||
      !event.user.email) return;
  api.accessToken.setCustomClaim(namespace + "/email", event.user.email);
  api.accessToken.setCustomClaim(namespace + "/email_verified", event.user.email_verified === true);
};
```

Select **Deploy** in the Auth0 editor. Then [attach the Action](https://auth0.com/docs/customize/actions/write-your-first-action) under **Actions → Flows → Login** (or **Triggers → Post Login**), drag it into the flow and select **Apply**. Verify the Action runs on sign-in and token renewal.

Auth0 can send a code to someone outside the household. [The functions](netlify/lib/auth.ts) check `BAR_EMAILS` on every protected request in addition to signature, issuer, audience, expiry, subject, authorized SPA and verified email. First access binds issuer and subject to one normalized address. Review changes to those bindings with a database backup. Reusing an email cannot transfer ownership.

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

Open **Project configuration → Environment variables**. Use the [deploy context](https://docs.netlify.com/build/environment-variables/overview/) for the environment you're preparing. Choose **Production** for the live domain only after preview verification and approval. The scope column identifies where each value is used. Limit scopes where available. Vite embeds every `VITE_` value in public assets.

Replace `YOUR_AUTH0_DOMAIN` with the Auth0 host from step 1, such as `your-tenant.ca.auth0.com`. Use the actual domain suffix Auth0 assigned. Replace `YOUR_SPA_CLIENT_ID` with the same Client ID used in the Action. For the preview use the test application's values and replace the site host in both audiences and the namespace.

| Variable | Scope | Value |
| --- | --- | --- |
| `VITE_AUTH0_DOMAIN` | Builds | `YOUR_AUTH0_DOMAIN` (host only) |
| `VITE_AUTH0_CLIENT_ID` | Builds | `YOUR_SPA_CLIENT_ID` |
| `VITE_AUTH0_AUDIENCE` | Builds | `https://bartender.deutschlan.ca/api` |
| `AUTH0_ISSUER` | Functions | `https://YOUR_AUTH0_DOMAIN/` (include the final slash) |
| `AUTH0_AUDIENCE` | Functions | `https://bartender.deutschlan.ca/api` |
| `AUTH0_CLIENT_ID` | Functions | `YOUR_SPA_CLIENT_ID` |
| `AUTH0_CLAIM_NAMESPACE` | Functions | `https://bartender.deutschlan.ca/claims` (no final slash) |
| `BAR_EMAILS` | Functions | Approved addresses separated by commas. Start with your own address. |
| `NETLIFY_DB_URL` | Functions | Supplied by Netlify Database. Keep the connection string private. |
| `BAR_SYNC` | Functions | Leave unset for sign-in testing. Set to `yes` for sharing. |
| `SCAN_DAILY_LIMIT` | Functions | Leave unset to disable paid scans. Later use a positive integer per member per UTC day. |
| `TETRATE_API_KEY` | Functions | Leave unset until step 7. Use a dedicated private key per environment. |
| `TETRATE_MODEL` | Functions | Leave unset until step 7. Use an image-capable model ID verified for this key. |

**Sign-in only.** Rebuild the isolated preview with the Auth0 settings and `BAR_EMAILS`. Open **Settings → Sign in with email**, enter the code and confirm Settings shows your approved email and **Cabinet sync is off**. The database now has a membership and personal record. Edits in this mode last only for the session. Sign out and check that your device cabinet returns. Approved members may see the photo picker, but the scan function rejects requests before calling the model while `SCAN_DAILY_LIMIT` is unset.

**Shared cabinet.** Add the second approved address to `BAR_EMAILS`, set `BAR_SYNC=yes` and redeploy the preview. If migrating an old cabinet, follow [the migration instructions](#optional-migration-of-a-legacy-two-profile-cabinet) before saving edits. Otherwise save a test recipe with **Settings → Save changes**. Sign in as the second member on another device and select **Refresh**. Check the shared recipe appears and the first member's notes stay private. Keep scans disabled until the spending limit is ready.

| Symptom | First check |
| --- | --- |
| Settings still shows **Device mode** | Check all three `VITE_AUTH0_*` build values, leave `VITE_LOCAL` unset and rebuild the intended context. Reopen the app after the new service worker activates. |
| Auth0 reports a callback mismatch | Compare the exact host and root slash with step 1. Start login on the registered domain. |
| Membership returns 401 after login | Check the issuer, audience, RS256 signing, SPA Client ID and token renewal. A signed-out 401 is expected. |
| Membership returns 403 | Check the email connection, applied Action, verified email claim, namespace, `BAR_EMAILS` and existing account binding. |
| Membership returns 503 | Check the function variables, Netlify database branch and schema. Membership needs PostgreSQL even when sync is off. |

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
| Device-mode review of `8f7d1f1` | The live JS and CSS matched the Node 24 build. Offline reload, manual entry and local stock changes passed in Chrome. The Netlify badge intercepted mobile navigation taps. 34 of 35 local tests passed. The Mezcal Margarita's `tsb` unit blocked edits and copies. |
| Auth0 setup example | Nine simulated Action and function checks passed using the documented domain, a test issuer and ephemeral keys. No live tenant or database credentials were used. |
| Netlify migration | CLI 27.33.0 applied the migration to two disposable local databases. A fresh install created five tables and one cabinet, a second run skipped the migration, and an existing manual installation kept its stock and revision. The Node 24 build passed. 35 of 36 tests passed with the same Mezcal Margarita failure. Hosted migration verification is pending. |
| Functions | Netlify Dev served both endpoints locally with HTTP 401 and private no-store headers for missing credentials. |
| Simulated | Local RS256 keys, mocked JWKS, router and SDK responses, and disposable PGlite PostgreSQL verified invalid tokens, eligibility, isolation, revision conflicts, concurrent quota requests, migration rollback and repeat import. PGlite serializes database execution. |
| Browser | Headless Chrome at mobile sizes with the real SDK and simulated issuer verified PKCE, cancellation, return to picker, authorized save and logout. Offline reload, manual entry, scaling, persistence and cache contents passed. The standalone HTML opened with manual entry available. The recipe editor, variations, restore and hide/show flows were also checked offline at mobile widths. |
| Pending | Live tenant, email delivery, token renewal, hosted PostgreSQL concurrency, Netlify edge rule, Tetrate billing and extraction, and physical iPhone Safari and installed mode. |

Verify a stable isolated preview with two approved accounts and one outsider. Test email delivery, invalid codes, resend, cancellation, restart, account switching and logout on iPhone. Save and refresh as the second member, then check that only shared data is visible. Confirm the outsider cannot open the picker or incur charges.

If enabling photo imports, scan one non-sensitive written test recipe in the preview. For two servings with 90 ml bourbon, 40 ml lemon and 30 ml syrup, expect 45, 20 and 15 ml per serving.

**Production requires separate approval.** After verification and approval, take a database snapshot, retain a compatible previous deploy and repeat the chosen stages with the production values. Rebuild and deploy the approved version after each Netlify configuration change. Verify sign-in and logout from `https://bartender.deutschlan.ca/` before enabling sharing. To stop scan spending, disable the router key and unset the daily limit. Keep public browsing available. Roll back only to compatible code or device mode. Never expose migrated data to the legacy whole-profile endpoint.

## Recipe data

The 91 built-in entries include simplified methods and home measures. Classics link to [IBA recipes](https://iba-world.com/). Images illustrate drink families. Imported recipes use custom steps. Water and ice are assumed, Cointreau covers triple sec and stock tracks presence. US fluid ounces are derived from millilitres. Taste ratings and favourites break ties within availability groups. Recent lists unique drinks in last-made order.
