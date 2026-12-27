# The Fox & Flask

The menu, search, serving controls and manual recipe entry work without an account. Choose **Explore → Add recipe** to enter a recipe or sign in for a photo scan. After the first successful hosted visit the public menu works offline. On iPhone, use Safari → Share → Add to Home Screen.

This branch is ready for review. Production has not been changed. [Verification and release checks](#verification-and-release-checks) distinguish local tests from live checks.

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

## Set up an isolated preview

Use a stable HTTPS test origin, a test Auth0 app and API, an independent empty database, test addresses and a dedicated router key. Keep secrets out of previews built from untrusted code. Check the Netlify production branch, branch deploys, deploy previews and build hooks **before pushing**. The connected site's automatic deploy settings are external to this repository.

### 1. Auth0

1. Create a **Single Page Application** and a **custom API** with a distinct audience such as `https://api.preview.example.org`. Select RS256. Use a tenant host or custom domain consistently. The [React SDK](https://auth0.com/docs/libraries/auth0-react) uses Authorization Code with PKCE. The SPA has no client secret.
2. Enable [passwordless Email with one-time codes](https://developer.auth0.com/resources/labs/authentication/passwordless-with-email) for this client. Use Universal Login and Identifier First. Disable unused database, social and other connections for this app. Check the impact of tenant-wide changes first. Brand the hosted page with The Fox & Flask and the public fox mark. Configure a verified sender and production mail provider before launch. Test resend, wrong and expired codes.
3. Register exact URLs. The app always returns to the site root. Substitute the actual stable preview host. Avoid wildcard preview URLs.

| Auth0 application field | Netlify Dev | HTTPS preview example |
| --- | --- | --- |
| Allowed Callback URLs | `http://localhost:8888/` | `https://preview.example.org/` |
| Allowed Logout URLs | `http://localhost:8888/` | `https://preview.example.org/` |
| Allowed Web Origins | `http://localhost:8888` | `https://preview.example.org` |
| Allowed Origins (CORS) | `http://localhost:8888` | `https://preview.example.org` |

4. Enable the Authorization Code and Refresh Token grants, API **Allow Offline Access**, and [refresh token rotation](https://auth0.com/docs/secure/tokens/refresh-tokens/configure-refresh-token-rotation) with expiration. The SDK uses memory for tokens and attempts silent restoration on startup. Safari may require interactive sign-in after a restart. The only optional return action is `open-scan`.
5. Create a **Post Login** Action, replace the three example constants, deploy it in Auth0 and attach it to the Login flow. Use a namespace under your control with no trailing slash. Set these [custom claims on the access token](https://auth0.com/docs/actions/reference/post-login/post-login-api-object) for this API and app. Verify that refreshed tokens also include them.

```js
exports.onExecutePostLogin = async (event, api) => {
  const audience = "https://api.preview.example.org";
  const clientId = "REPLACE_WITH_SPA_CLIENT_ID";
  const namespace = "https://preview.example.org/claims";
  if (event.resource_server?.identifier !== audience ||
      event.client.client_id !== clientId ||
      event.connection.strategy !== "email") return;
  api.accessToken.setCustomClaim(namespace + "/email", event.user.email);
  api.accessToken.setCustomClaim(namespace + "/email_verified", event.user.email_verified === true);
};
```

6. Approve addresses separately through `BAR_EMAILS`. The functions verify signature, issuer, audience, expiry, subject and the [authorized SPA client](https://auth0.com/docs/secure/tokens/access-tokens/access-token-profiles). A verified address must still be on the list on every request. First access binds issuer and subject to a single normalized address. Changes of address or subject require operator review of the binding and a database backup. Reusing an email cannot transfer ownership.

### 2. Netlify and PostgreSQL

Use the source build in `netlify.toml` with Node 24, `npm run build`, publish directory `dist` and functions under `netlify/functions`. Keep `VITE_LOCAL` unset. Protect or disable the old Identity deployment during migration. This code has no Netlify Identity dependency.

Provision [Netlify Database](https://docs.netlify.com/build/data-and-storage/netlify-database/) or an isolated compatible PostgreSQL database. Verify which database each deploy context uses. **Apply [db/schema.sql](db/schema.sql) once to each target database before enabling access**, using the database SQL console or a trusted machine with the appropriate connection in the environment.

```sh
psql "$NETLIFY_DB_URL" -v ON_ERROR_STOP=1 -f db/schema.sql
```

The schema creates a single empty cabinet, membership, personal, daily usage and migration tables. It leaves the old `fox_household` table untouched. The functions have no automatic legacy import. The database is required even with sharing disabled. Missing configuration or unavailable accounting blocks scans.

Set Netlify environment variables by context and scope. Vite embeds all `VITE_` values into public assets. Rebuild the preview after changing settings.

| Variable | Scope | Value |
| --- | --- | --- |
| `VITE_AUTH0_DOMAIN` | Builds | Tenant or custom host only, e.g. `tenant.us.auth0.com` |
| `VITE_AUTH0_CLIENT_ID` | Builds | SPA client ID |
| `VITE_AUTH0_AUDIENCE` | Builds | Exact custom API identifier |
| `AUTH0_ISSUER` | Functions | Exact HTTPS issuer with trailing slash, e.g. `https://tenant.us.auth0.com/` |
| `AUTH0_AUDIENCE` | Functions | Same API identifier as the build and Action |
| `AUTH0_CLIENT_ID` | Functions | Same public SPA client ID, checked against `azp` or `client_id` |
| `AUTH0_CLAIM_NAMESPACE` | Functions | Same prefix as the Action, e.g. `https://preview.example.org/claims` |
| `BAR_EMAILS` | Functions | Comma-separated household email addresses |
| `NETLIFY_DB_URL` | Functions and trusted migration shell | Private connection string, usually injected by the database integration |
| `BAR_SYNC` | Functions | `yes` enables cloud reads and writes. Otherwise approved members can scan and export a session-only cabinet that clears on logout or reload. |
| `SCAN_DAILY_LIMIT` | Functions | Positive integer per member per UTC day, e.g. `5`. Leave unset to disable paid scans. |
| `TETRATE_API_KEY` | Functions | Private key dedicated to this environment |
| `TETRATE_MODEL` | Functions | Exact image-capable model ID verified for this key |

### 3. Tetrate Agent Router

Create a dedicated key in the [Tetrate console](https://docs.tetrate.ai/agent-router-service/quickstarts/make-an-api-call/). Set a spending cap and check provider and fallback policies, retention and image handling. Check `GET /v1/models` with that key in a trusted environment and verify the selected model supports image URL input with a JPEG data URL. The function calls `https://api.router.tetrate.ai/v1/chat/completions` once per accepted request. Never put the key in the browser.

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

| Check | Result on this branch |
| --- | --- |
| Baseline | All 13 existing tests passed on Node 24.24.0. The tracked commit built. The working copy initially lacked the handover's photo parser required by the untracked scan function. |
| Local | Clean npm install, 35 tests and production build passed. Vite reported dependency directive and bundle size warnings. |
| Functions | Netlify Dev served both endpoints locally with HTTP 401 and private no-store headers for missing credentials. |
| Simulated | Local RS256 keys, mocked JWKS, router and SDK responses, and disposable PGlite PostgreSQL verified invalid tokens, eligibility, isolation, revision conflicts, concurrent quota requests, migration rollback and repeat import. PGlite serializes database execution. |
| Browser | Headless Chrome at mobile sizes with the real SDK and simulated issuer verified PKCE, cancellation, return to picker, authorized save and logout. Offline reload, manual entry, scaling, persistence and cache contents passed. The standalone HTML opened with manual entry available. The recipe editor, variations, restore and hide/show flows were also checked offline at mobile widths. |
| Pending | Live tenant, email delivery, token renewal, hosted PostgreSQL concurrency, Netlify edge rule, Tetrate billing and extraction, and physical iPhone Safari and installed mode. |

After review, verify a stable isolated preview with two approved accounts and one outsider. Test email delivery, invalid codes, resend, cancellation, restart, account switching and logout on iPhone. Scan one non-sensitive written test recipe. For two servings with 90 ml bourbon, 40 ml lemon and 30 ml syrup, expect 45, 20 and 15 ml per serving. Save and refresh as the second member, then check that only shared data is visible. Confirm the outsider cannot open the picker or incur charges.

**Production requires separate approval.** After verification, register exact production URLs, set production-only configuration, take a snapshot and retain a compatible previous deploy. To stop spending, disable the router key and unset the daily limit. Keep public browsing available. Roll back only to compatible code or device mode. Never expose migrated data to the legacy whole-profile endpoint.

## Recipe data

The 91 built-in entries include simplified methods and home measures. Classics link to [IBA recipes](https://iba-world.com/). Images illustrate drink families. Imported recipes use custom steps. Water and ice are assumed, Cointreau covers triple sec and stock tracks presence. US fluid ounces are derived from millilitres. Taste ratings and favourites break ties within availability groups. Recent lists unique drinks in last-made order.
