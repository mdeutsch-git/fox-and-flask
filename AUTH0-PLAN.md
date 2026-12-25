# Fox & Flask | Auth0 and photo import implementation plan

**Status** — Implemented locally on the review branch. Hosted verification and production approval remain pending. See [README.md](README.md) for the current setup, migration and test record.

## Release goal

An approved household member can tap **Scan recipe**, sign in with a one-time email code, return to the photo picker and save a reviewed recipe to the shared cabinet. A second member sees the recipe and keeps independent favourites, ratings, history and notes. Guests retain the public menu and offline manual entry.

Use Auth0 Universal Login with an emailed code. A code can be entered in the original iPhone app window even when Mail opens separately. No password or clickable magic link is needed.

| Capability | Guest | Approved member |
| --- | --- | --- |
| Browse, search, scale, read instructions | Yes | Yes |
| Manual entry and device-only drafts | Yes | Yes |
| Camera, photo selection and paid scan | Sign in first | Yes, online |
| Household ingredients, shopping list and recipes | No server access | Shared |
| Cloud favourites, notes, ratings and history | No server access | Own records only |

An authenticated account outside the household gets guest access only. Signing in must never silently publish guest data.

## 1. Check the baseline and configure a test environment

- Compare the connected repository with the supplied project. Keep its existing package manager and deployment conventions if they differ. Run the baseline tests and capture current behavior.
- Create a separate Auth0 Single Page Application and a custom API with a unique audience and RS256 signing. Use Authorization Code with PKCE through @auth0/auth0-react. Configure Universal Login, Identifier First and the passwordless email connection with one-time codes. Enable it for this app and disable unused sign-in methods for this client. Check the impact of tenant-wide changes on any other applications.
- Brand the hosted page with the Fox & Flask name and fox mark. Configure a production email provider and verified sender before launch. Test delivery, resend, expiration and invalid codes.
- Register exact callback, logout and web origins for local development and a stable HTTPS test site. For example, with Netlify Dev at http://localhost:8888 use http://localhost:8888/ for callback and logout and http://localhost:8888 for the origin. Repeat for production only after verification. Avoid wildcard preview domains.
- Configure a post-login Auth0 Action scoped to this API to include verified email and email_verified as namespaced access-token claims. Use a namespace controlled by the operator. Require a verified address on the server. An allowlist controls household access even if Auth0 creates an account for another address.

| Proposed configuration | Location | Purpose |
| --- | --- | --- |
| VITE_AUTH0_DOMAIN, VITE_AUTH0_CLIENT_ID, VITE_AUTH0_AUDIENCE | Public Vite build | Tenant host, SPA client ID and API identifier |
| AUTH0_ISSUER, AUTH0_AUDIENCE, AUTH0_CLIENT_ID, AUTH0_CLAIM_NAMESPACE | Netlify Functions | Exact HTTPS issuer including trailing slash, matching audience, SPA client ID and claim prefix |
| BAR_EMAILS | Netlify Functions | Approved household addresses, comma separated |
| TETRATE_API_KEY, TETRATE_MODEL | Netlify Functions | Dedicated key and verified image-capable model ID |
| BAR_SYNC, SCAN_DAILY_LIMIT | Netlify Functions | Enable shared storage with yes and configure a positive per-member daily cap |
| Netlify Database | Hosting integration | PostgreSQL for membership, quotas, shared cabinet and personal records |

Use separate preview and production data. Leave VITE_LOCAL unset for hosted builds. No Auth0 client secret is needed in the SPA. Never expose a model key to the browser. Set an upstream spending cap and confirm provider retention terms before uploading personal photos.

**Exit check** — An approved test user receives a code and obtains an access token for the intended API. Configuration errors leave guest features available and protected endpoints closed.

## 2. Replace both authentication paths together

1. Add @auth0/auth0-react and jose. Introduce a shared server authorization helper for bar and scan. Validate bearer access tokens using the configured issuer's trusted JWKS, RS256, issuer, audience, expiry and subject. Reject missing or invalid access tokens with 401. Reject unverified or unapproved accounts with 403. Never accept an ID token for API access.
2. Normalize verified email for the allowlist check. Bind membership to issuer plus subject. Use email only to establish and recheck eligibility. Never silently reassign an existing membership to a different subject. Provide an authenticated membership check before opening the picker, including when shared sync is disabled.
3. Replace the old settings password form, invitations and manual signed-in profile switching with sign-in, current member and logout. Remove @netlify/identity and legacy handlers once both endpoints use Auth0. Keep any existing origin checks compatible with the new flow.
4. Store only an allowed return action such as open-scan in SDK appState. On callback, clear authorization parameters, verify membership and reopen the picker. Cancel or failure returns to the menu with a retry option. Never put a photo, token or arbitrary redirect URL in return state.
5. Use SDK-managed in-memory tokens and automatic renewal. Configure rotating refresh tokens and offline access if enabled for this API. Test reload and relaunch on iPhone. Memory is cleared on restart, and Safari can restrict silent renewal. Attempt session restoration once, then offer interactive login without a redirect loop. If reliable persistence across restarts is mandatory, evaluate a server-managed HttpOnly session before launch.
6. Logout clears member data from the screen and client cache, cancels pending requests and ends the Auth0 session. Ignore stale responses from the previous member. Keep public assets available offline.

**Exit check** — Signed-out visitors see a sign-in prompt before file selection. Direct requests to either endpoint cannot bypass the same membership rules.

## 3. Separate household and personal data

The existing bar stores stock, list, imports and people together. Its shared API reads and replaces the whole document. A UI profile switch alone cannot enforce privacy.

- Start with one household. Use a membership table keyed by issuer and subject, a household record for stock, shopping list and recipes, and a personal record per member for favourites, ratings, notes and history. Use stable recipe IDs and preserve legacy references when converting names.
- Split the API payloads and allow only defined writable fields. Derive household and personal record keys server-side. Reject attempts to submit another member's data. Maintain separate revision numbers and return 409 for stale writes. Preserve unsaved edits and offer refresh and review.
- Keep guest storage separate. Avoid writing cloud profiles into the existing shared localStorage.fox key. Personal exports must omit the other member's information.
- For a new install, initialize an empty household and create each member's profile on first approved login. If legacy data exists, export it first. Offer a dry run with item counts, require explicit profile mapping and confirm before import. Never infer ownership from Host or Guest. Make retries idempotent and verify a restore with disposable data.

**Exit check** — Two test accounts see the same cabinet. Neither can retrieve, replace or export the other's private data, including after logout on the same phone.

## 4. Protect paid scans and preserve review

- Verify membership before processing any photo. Retain the existing IP rate limit, JPEG checks and size bound. Enforce body limits before expensive processing. Reject oversized requests with 413.
- Atomically reserve one daily scan per accepted request in PostgreSQL using member ID and UTC date before the model call. Enforce the configured ceiling under simultaneous requests. Return 429 with retry guidance at the limit. If accounting is unavailable, fail closed with 503. Keep quota storage active even if cabinet sync is off.
- Show a preview and disclosure before sending. Only the explicit Scan recipe action sends the JPEG to the function and onward to Tetrate. Keep the model key server-side. Do not log photos, authorization headers or complete provider responses.
- Validate structured output. Require editable review of yield, quantities, units and steps. Manual entry remains available after failure. Prevent accidental duplicate submissions and avoid automatically replaying paid requests after a timeout.

**Exit check** — Rejected users and over-limit requests generate zero upstream calls. A two-serving test recipe containing 90 ml bourbon, 40 ml lemon and 30 ml syrup displays 45, 20 and 15 ml for one serving.

## 5. Verify and release

| Test | Required result |
| --- | --- |
| Clean install, npm test, npm run build | Existing tests and new regression tests pass |
| Local test keys and mocked router | Reject forged, expired, wrong-issuer, wrong-audience and missing tokens. Verify allowlist removal and zero unauthorized model calls. |
| Two users and concurrent requests | Personal records stay isolated, stale writes return 409, simultaneous scans respect quota |
| Physical iPhone in Safari and installed mode | Email code, cancel, retry, return to picker, renewal, relaunch, logout and account switch work |
| Offline and backup | Public menu and manual entry work after caching. No private responses are cached. Restore preserves counts and ownership. |
| Isolated live preview | Both functions deployed, real email delivered, one approved non-sensitive test image scanned and saved, second account sees recipe only |

Release only after recording results and unresolved limitations. Review the branch diff, migration and Netlify deployment triggers before publishing. Keep a previous deploy and database snapshot if available. On failure disable paid scans, retain guest browsing and roll back compatible code. Never reopen the legacy whole-profile endpoint against migrated private data.

## Reference documentation

- [Auth0 passwordless email setup](https://developer.auth0.com/resources/labs/authentication/passwordless-with-email)
- [Auth0 magic link limitations](https://auth0.com/docs/authenticate/passwordless/authentication-methods/email-magic-link)
- [Access token validation](https://auth0.com/docs/secure/tokens/access-tokens/validate-access-tokens)
- [Auth0 React SDK](https://auth0.com/docs/libraries/auth0-react)
