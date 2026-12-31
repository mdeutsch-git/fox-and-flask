import { getDatabase, MissingDatabaseConnectionError } from "@netlify/database";
import { createRemoteJWKSet, jwtVerify, errors } from "jose";
import { failure, unavailable } from "./http.ts";

let keys: ReturnType<typeof createRemoteJWKSet> | undefined;
let trustedIssuer: string | undefined;
type Identity = { issuer: string; subject: string; email: string };

function authConfig() {
  const host = process.env.AUTH0_ISSUER?.trim() ?? "";
  const audience = process.env.AUTH0_AUDIENCE?.trim() ?? "";
  const clientId = process.env.AUTH0_CLIENT_ID?.trim() ?? "";
  const ns = process.env.AUTH0_CLAIM_NAMESPACE?.trim() ?? "";
  const allowed = (process.env.BAR_EMAILS ?? "")
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  const invalid = [];
  if (!/^https:\/\/[a-z0-9.-]+\/?$/i.test(host)) invalid.push("AUTH0_ISSUER");
  if (!audience || audience === clientId) invalid.push("AUTH0_AUDIENCE");
  if (!clientId) invalid.push("AUTH0_CLIENT_ID");
  if (!ns.startsWith("https://") || ns.endsWith("/"))
    invalid.push("AUTH0_CLAIM_NAMESPACE");
  if (!allowed.length) invalid.push("BAR_EMAILS");
  if (invalid.length) {
    // Only log static setting names. Never log values or the request.
    console.error("Check household settings in Netlify", invalid.join(", "));
    return;
  }
  // Normalize the setting only. The signed issuer must still match exactly.
  const issuer = host.endsWith("/") ? host : host + "/";
  return { issuer, audience, clientId, ns, allowed };
}

export async function verify(request: Request): Promise<Identity | Response> {
  const token = /^Bearer ([^\s]+)$/i.exec(
    request.headers.get("authorization") ?? "",
  )?.[1];
  const unauthorized = () => failure(401, "Sign in again to continue.");
  if (!token) return unauthorized();
  const origin = request.headers.get("origin");
  if (
    (request.method !== "GET" || origin !== null) &&
    origin !== new URL(request.url).origin
  )
    return failure(
      403,
      "Use the household site for this request.",
      "site_origin",
    );

  const config = authConfig();
  if (!config) return unavailable("auth_config");
  const { issuer, audience, clientId, ns, allowed } = config;
  try {
    if (!keys || issuer !== trustedIssuer) {
      keys = createRemoteJWKSet(new URL(".well-known/jwks.json", issuer));
      trustedIssuer = issuer;
    }
    const { payload } = await jwtVerify(token, keys, {
      algorithms: ["RS256"],
      issuer,
      audience,
      requiredClaims: ["exp", "sub"],
    });
    // Auth0's default access token profile uses azp. RFC 9068 uses client_id.
    const subject = payload.sub;
    if (
      typeof subject !== "string" ||
      !subject.trim() ||
      (payload.azp ?? payload.client_id) !== clientId ||
      [payload.aud].flat().includes(clientId)
    )
      return unauthorized();
    const address = payload[ns + "/email"];
    const email =
      typeof address === "string" ? address.toLowerCase().trim() : "";
    // Require the signed connection claim even for previously issued tokens.
    if (
      payload[ns + "/provider"] !== "google-oauth2" ||
      payload[ns + "/email_verified"] !== true ||
      !email
    )
      return failure(
        403,
        "Verified Google account details are missing.",
        "google_claims",
      );
    if (!allowed.includes(email))
      return failure(
        403,
        "This account is not approved for the household.",
        "email_not_approved",
      );
    return { issuer, subject, email };
  } catch (error) {
    if (
      error instanceof errors.JWKSTimeout ||
      error instanceof errors.JWKSInvalid ||
      error instanceof TypeError ||
      (error instanceof errors.JOSEError &&
        error.code === errors.JOSEError.code)
    )
      return unavailable("signing_keys");
    return unauthorized();
  }
}

let database: ReturnType<typeof getDatabase> | undefined;
export async function membership(identity: Identity) {
  try {
    return await findOrCreateMember(identity);
  } catch (error) {
    // The SQL adapter wraps errors with query parameters, including addresses.
    // Inspect SQLSTATE only. Never forward or log the exception.
    if (error instanceof MissingDatabaseConnectionError)
      return unavailable("database_config");
    const cause = error instanceof Error && error.cause ? error.cause : error;
    if (
      cause instanceof Error &&
      "code" in cause &&
      (cause.code === "42P01" || cause.code === "42703")
    )
      return unavailable("database_schema");
    return unavailable("database_unavailable");
  }
}

async function findOrCreateMember({ issuer, subject, email }: Identity) {
  const { sql } = (database ??= getDatabase());
  // Both identifiers and the initial email binding are immutable. A collision
  // requires operator review, including a new Auth0 subject for an old email.
  await sql`INSERT INTO fox_members (issuer, subject, email)
    VALUES (${issuer}, ${subject}, ${email}) ON CONFLICT DO NOTHING`;
  const [member] = await sql`SELECT id FROM fox_members
    WHERE issuer=${issuer} AND subject=${subject} AND email=${email}`;
  if (!member)
    return failure(
      403,
      "Account binding changed. Ask the household owner to review it.",
      "binding_changed",
    );
  await sql`INSERT INTO fox_personal (member_id) VALUES (${member.id}) ON CONFLICT DO NOTHING`;
  return { id: member.id as string, sql };
}
