import { getUser, verifyRequestOrigin } from "@netlify/identity";
import { getDatabase } from "@netlify/database";
import { type Bar, valid } from "../../src/model.ts";

const reply = (x: unknown, status = 200) =>
  Response.json(x, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });

async function readUpdate(
  request: Request,
): Promise<Response | { data: Bar; rev: number }> {
  const body = await request.text();
  if (body.length > 250000) return reply({}, 413);
  try {
    const update = JSON.parse(body);
    if (valid(update?.data) && Number.isInteger(update.rev))
      return { data: update.data, rev: update.rev };
  } catch (error) {
    if (!(error instanceof SyntaxError)) throw error;
  }
  return reply({}, 400);
}

export default async function (request: Request) {
  if (request.method !== "GET" && request.method !== "PUT")
    return reply({}, 405);
  if (request.method === "PUT") {
    try {
      verifyRequestOrigin(request);
    } catch {
      return reply({}, 403);
    }
  }
  try {
    const user = await getUser();
    const allowed = (process.env.BAR_EMAILS || "")
      .toLowerCase()
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    if (!user?.email || !allowed.includes(user.email.toLowerCase()))
      return reply({}, 403);
    const update = request.method === "PUT" ? await readUpdate(request) : null;
    if (update instanceof Response) return update;
    const { sql } = getDatabase();
    await sql`CREATE TABLE IF NOT EXISTS fox_household(id integer PRIMARY KEY, rev integer NOT NULL, data jsonb)`;
    await sql`INSERT INTO fox_household VALUES(1,0,null) ON CONFLICT DO NOTHING`;
    if (!update)
      return reply(
        (await sql`SELECT rev,data FROM fox_household WHERE id=1`)[0],
      );
    const { data, rev } = update;
    const rows =
      await sql`UPDATE fox_household SET rev=rev+1,data=${JSON.stringify(data)}::jsonb WHERE id=1 AND rev=${rev} RETURNING rev`;
    return rows.length ? reply(rows[0]) : reply({}, 409);
  } catch {
    return reply({}, 503);
  }
}
