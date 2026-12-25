import { getUser, verifyRequestOrigin } from "@netlify/identity";
import { getDatabase } from "@netlify/database";
import { valid } from "../../src/model.ts";
export default async function (request: Request) {
  const reply = (x: unknown, status = 200) =>
    Response.json(x, {
      status,
      headers: { "Cache-Control": "private, no-store" },
    });
  try {
    if (request.method !== "GET" && request.method !== "PUT")
      return reply({}, 405);
    if (request.method === "PUT") verifyRequestOrigin(request);
    const user = await getUser();
    const allowed = (process.env.BAR_EMAILS || "")
      .toLowerCase()
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    if (!user?.email || !allowed.includes(user.email.toLowerCase()))
      return reply({}, 403);
    const { sql } = getDatabase();
    await sql`CREATE TABLE IF NOT EXISTS fox_household(id integer PRIMARY KEY, rev integer NOT NULL, data jsonb)`;
    await sql`INSERT INTO fox_household VALUES(1,0,null) ON CONFLICT DO NOTHING`;
    if (request.method === "GET")
      return reply(
        (await sql`SELECT rev,data FROM fox_household WHERE id=1`)[0],
      );
    const body = await request.text();
    if (body.length > 250000) return reply({}, 413);
    const { data, rev } = JSON.parse(body);
    if (!valid(data) || !Number.isInteger(rev)) return reply({}, 400);
    const rows =
      await sql`UPDATE fox_household SET rev=rev+1,data=${JSON.stringify(data)}::jsonb WHERE id=1 AND rev=${rev} RETURNING rev`;
    return rows.length ? reply(rows[0]) : reply({}, 409);
  } catch {
    return reply({}, 503);
  }
}
