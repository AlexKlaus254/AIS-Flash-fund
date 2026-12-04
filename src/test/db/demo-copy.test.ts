// @vitest-environment node
/** The demo-wording migration only edits demo projects and keeps their timestamps. */
import { beforeAll, describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { PGlite } from "@electric-sql/pglite";
import { loadDb, LOAD_TIMEOUT, MIGRATIONS_DIR } from "./harness";

const FILE = "20261114150000_demo_copy_dashes.sql";
const U = "00000000-0000-4000-8000-000000000001";
const DEMO = "00000000-0000-4000-8000-000000000101";
const REAL = "00000000-0000-4000-8000-000000000102";
let db: PGlite;

beforeAll(async () => {
  db = await loadDb(MIGRATIONS_DIR, { upTo: "20261114145959" });
  await db.query(`insert into auth.users (id, email) values ($1, 'a@x.org')`, [U]);
  await db.exec(`set app.seeding = 'on'`);
  for (const [id, demo] of [
    [DEMO, true],
    [REAL, false],
  ] as const)
    await db.query(
      `insert into public.projects (id, creator_id, title, pitch, description, cause_area, type, cover_image,
         target, duration_days, budget_items, milestones, goals, partial_plan, status, is_demo)
       values ($1,$2,'T','P','Everything — code, notebooks, and a write-up — will be public.','travel','travel',
         'preset:travel',500,30,'[{"id":"b","label":"x","amount":500}]','[]','Goal — one','smaller','in_review',$3)`,
      [id, U, demo],
    );
  await db.query(
    `insert into public.questions (project_id, asker_id, text, answer, created_at, answered_at)
     values ($1,$2,'Open source?','Yes — MIT licensed, repo goes public at launch.', now() - interval '9 days', now() - interval '8 days')`,
    [DEMO, U],
  );
  await db.exec(`reset app.seeding`);
  await db.exec(readFileSync(join(MIGRATIONS_DIR, FILE), "utf8"));
}, LOAD_TIMEOUT);

describe("demo wording migration", () => {
  it("rewrites demo text without long dashes", async () => {
    const p = (
      await db.query<{ description: string; goals: string }>(
        `select description, goals from public.projects where id = $1`,
        [DEMO],
      )
    ).rows[0]!;
    expect(p).toEqual({
      description: "The code, notebooks and write-up will all be public.",
      goals: "Goal, one",
    });
    const q = (
      await db.query<{ answer: string; old: boolean }>(
        `select answer, answered_at < now() - interval '7 days' as old from public.questions where project_id = $1`,
        [DEMO],
      )
    ).rows[0]!;
    expect(q).toEqual({ answer: "Yes, MIT licensed. The repo goes public at launch.", old: true });
  });

  it("leaves real projects alone", async () => {
    const r = (
      await db.query<{ description: string }>(
        `select description from public.projects where id = $1`,
        [REAL],
      )
    ).rows[0]!;
    expect(r.description).toContain("—");
  });
});
