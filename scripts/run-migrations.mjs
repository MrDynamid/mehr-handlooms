import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import pg from "pg";

const { Client } = pg;

const connectionString =
  process.env.POSTGRES_URL_NON_POOLING || process.env.POSTGRES_URL;

if (!connectionString) {
  console.error("[migrate] No POSTGRES_URL_NON_POOLING / POSTGRES_URL in env.");
  process.exit(1);
}

const dir = join(process.cwd(), "supabase", "migrations");
const files = readdirSync(dir)
  .filter((f) => f.endsWith(".sql"))
  .sort();

const client = new Client({
  connectionString,
  ssl: { rejectUnauthorized: false },
});

async function main() {
  await client.connect();
  console.log("[migrate] connected");

  // Ensure the review-photos storage bucket exists (referenced by RLS policies).
  await client.query(`
    INSERT INTO storage.buckets (id, name, public)
    VALUES ('review-photos', 'review-photos', true)
    ON CONFLICT (id) DO NOTHING;
  `);
  console.log("[migrate] ensured review-photos bucket");

  for (const file of files) {
    const sql = readFileSync(join(dir, file), "utf8");
    console.log(`[migrate] applying ${file} (${sql.length} bytes)`);
    try {
      await client.query(sql);
      console.log(`[migrate] ✓ ${file}`);
    } catch (err) {
      console.error(`[migrate] ✗ ${file}: ${err.message}`);
      throw err;
    }
  }

  const { rows } = await client.query(
    "SELECT count(*)::int AS products FROM public.products",
  );
  console.log(`[migrate] products seeded: ${rows[0].products}`);
  await client.end();
  console.log("[migrate] done");
}

main().catch((err) => {
  console.error("[migrate] FAILED:", err.message);
  process.exit(1);
});
