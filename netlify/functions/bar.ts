import { membership, verify } from "../lib/auth.ts";
import { failure, readLimited, reply, unavailable } from "../lib/http.ts";
import { validCabinet, validProfile, exact } from "../../src/model.ts";

async function readUpdate(request: Request) {
  const body = await readLimited(request, 250000);
  if (body instanceof Response) return body;
  try {
    const update: unknown = JSON.parse(body);
    if (
      exact(update, ["scope", "rev", "data"]) &&
      typeof update.rev === "number" &&
      Number.isSafeInteger(update.rev) &&
      update.rev >= 0 &&
      update.rev < 2147483647 &&
      ((update.scope === "cabinet" && validCabinet(update.data)) ||
        (update.scope === "personal" && validProfile(update.data, true)))
    )
      return update;
  } catch {}
  return failure(400, "Invalid cabinet update.");
}

export default async function bar(request: Request) {
  if (!["GET", "PUT"].includes(request.method)) return reply({}, 405);
  const identity = await verify(request);
  if (identity instanceof Response) return identity;
  const update = request.method === "PUT" ? await readUpdate(request) : null;
  if (update instanceof Response) return update;
  try {
    const member = await membership(identity);
    if (member instanceof Response) return member;
    const { sql, id } = member;
    const sync = process.env.BAR_SYNC === "yes";
    // URL serializers can turn a bare ?membership flag into ?membership=.
    if (!update && new URL(request.url).searchParams.get("membership") === "")
      return reply({ email: identity.email, id, sync });
    if (!sync) return failure(403, "Cabinet sync is disabled.");
    if (!update) {
      const [row] = await sql`SELECT c.data AS cabinet, c.rev AS cabinet_rev,
        p.data AS personal, p.rev AS personal_rev FROM fox_cabinet c
        CROSS JOIN fox_personal p WHERE c.id=1 AND p.member_id=${id}`;
      if (
        !row ||
        !validCabinet(row.cabinet) ||
        !validProfile(row.personal, true)
      )
        return unavailable();
      return reply({
        cabinet: { data: row.cabinet, rev: row.cabinet_rev },
        personal: { data: row.personal, rev: row.personal_rev },
      });
    }
    const value = JSON.stringify(update.data);
    const rows =
      update.scope === "cabinet"
        ? await sql`UPDATE fox_cabinet SET rev=rev+1,data=${value}::jsonb
          WHERE id=1 AND rev=${update.rev} RETURNING rev`
        : await sql`UPDATE fox_personal SET rev=rev+1,data=${value}::jsonb
          WHERE member_id=${id} AND rev=${update.rev} RETURNING rev`;
    return rows.length
      ? reply(rows[0])
      : failure(409, "Another device saved changes. Review before refreshing.");
  } catch {
    return unavailable();
  }
}
