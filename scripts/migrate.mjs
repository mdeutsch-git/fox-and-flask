import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { getDatabase } from "@netlify/database";
import {
  cabinetOf,
  restoreDevice,
  validCabinet,
  validProfile,
} from "../src/model.ts";

export function preview(backup) {
  const bar = restoreDevice(backup);
  if (
    !validCabinet(cabinetOf(bar)) ||
    !bar.people.every((p) => validProfile(p, true))
  )
    throw Error("Invalid legacy data");
  return {
    stock: bar.stock.length,
    list: bar.list.length,
    imports: bar.imports.length,
    profiles: bar.people.map((p, index) => ({
      index,
      favourites: p.fav.length,
      ratings: Object.keys(p.ratings).length,
      notes: Object.keys(p.notes).length,
      history: p.history.length,
    })),
  };
}

// The caller supplies a single, dedicated database connection for the transaction.
export async function migrate(client, backup, owners) {
  preview(backup);
  const bar = restoreDevice(backup);
  if (
    !Array.isArray(owners) ||
    owners.length !== 2 ||
    owners.some((id) => typeof id !== "string" || !id) ||
    owners[0] === owners[1]
  )
    throw Error("Map both profile positions to distinct, existing member IDs.");
  const fingerprint = createHash("sha256")
    .update(JSON.stringify({ bar, owners }))
    .digest("hex");
  await client.query("BEGIN");
  try {
    const {
      rows: [cabinet],
    } = await client.query("SELECT rev FROM fox_cabinet WHERE id=1 FOR UPDATE");
    const {
      rows: [previous],
    } = await client.query(
      "SELECT fingerprint FROM fox_legacy_import WHERE id=1",
    );
    if (previous?.fingerprint === fingerprint) {
      await client.query("ROLLBACK");
      return "Already imported";
    }
    if (previous || cabinet?.rev !== 0)
      throw Error("Cabinet has already been written");
    for (const [index, id] of owners.entries()) {
      const result = await client.query(
        "UPDATE fox_personal SET rev=1, data=$1::jsonb WHERE member_id=$2 AND rev=0 RETURNING member_id",
        [JSON.stringify(bar.people[index]), id],
      );
      if (!result.rows.length)
        throw Error("Unknown or non-empty member record");
    }
    await client.query(
      "UPDATE fox_cabinet SET rev=1,data=$1::jsonb WHERE id=1",
      [JSON.stringify(cabinetOf(bar))],
    );
    await client.query("INSERT INTO fox_legacy_import VALUES(1,$1)", [
      fingerprint,
    ]);
    await client.query("COMMIT");
    return "Imported";
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  }
}

async function main([action, path, mapping, confirm]) {
  if (!path || !["--export", "--dry-run", "--apply"].includes(action))
    throw Error("Check migration options");
  const read = async (file) => JSON.parse(await readFile(file, "utf8"));
  const backup = action === "--export" ? null : await read(path);
  if (action !== "--export") console.log(preview(backup));
  if (action === "--dry-run") return;
  if (action === "--apply" && (!mapping || confirm !== "--confirm"))
    throw Error("Confirmation required");
  const { pool } = getDatabase();
  const client = await pool.connect();
  try {
    if (action === "--export") {
      const {
        rows: [old],
      } = await client.query("SELECT data FROM fox_household WHERE id=1");
      const counts = preview(old.data);
      await writeFile(path, JSON.stringify(old.data), {
        flag: "wx",
        mode: 0o600,
      });
      console.log(counts);
    } else console.log(await migrate(client, backup, await read(mapping)));
  } finally {
    client.release();
    await pool.end();
  }
}

if (import.meta.main) {
  main(process.argv.slice(2)).catch(() => {
    console.error(
      "Migration failed. Check the backup, mapping, confirmation, database and revisions. No private data was printed.",
    );
    process.exitCode = 1;
  });
}
