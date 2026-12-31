import { getDatabase } from "@netlify/database";
import { createRemoteJWKSet, jwtVerify, errors } from "jose";
import { failure, unavailable } from "./http.ts";

let keys: ReturnType<typeof createRemoteJWKSet> | undefined;
let trustedIssuer: string | undefined;
type Identity = { issuer: string; subject: string; email: string };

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
    return failure(403, "Use the household site for this request.");

  const {
    AUTH0_ISSUER: issuer,
    AUTH0_AUDIENCE: audience,
    AUTH0_CLAIM_NAMESPACE: ns,
    AUTH0_CLIENT_ID: clientId,
    BAR_EMAILS,
  } = process.env;
  if (
    !issuer ||
    !/^https:\/\/[a-z0-9.-]+\/$/i.test(issuer) ||
    !audience ||
    !clientId ||
    audience === clientId ||
    !ns ||
    !ns.startsWith("https://") ||
    ns.endsWith("/") ||
    !BAR_EMAILS
  )
    return unavailable();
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
    const allowed = BAR_EMAILS.split(",").map((s) => s.trim().toLowerCase());
    // Require the signed connection claim even for previously issued tokens.
    if (
      payload[ns + "/provider"] !== "google-oauth2" ||
      payload[ns + "/email_verified"] !== true ||
      !email ||
      !allowed.includes(email)
    )
      return failure(403, "This account is not approved for the household.");
    return { issuer, subject, email };
  } catch (error) {
    if (error instanceof errors.JWKSTimeout || error instanceof TypeError)
      return unavailable();
    return unauthorized();
  }
}

let database: ReturnType<typeof getDatabase> | undefined;
export async function membership({ issuer, subject, email }: Identity) {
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
    );
  await sql`INSERT INTO fox_personal (member_id) VALUES (${member.id}) ON CONFLICT DO NOTHING`;
  return { id: member.id as string, sql };
}
