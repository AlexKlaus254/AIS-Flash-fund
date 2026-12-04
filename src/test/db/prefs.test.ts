// @vitest-environment node
import { beforeAll, describe, expect, it } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { as, loadDb, LOAD_TIMEOUT } from "./harness";

const ME = "00000000-0000-4000-8000-000000000001";
const OTHER = "00000000-0000-4000-8000-000000000002";
let db: PGlite;

beforeAll(async () => {
  db = await loadDb();
  for (const u of [ME, OTHER])
    await db.query(`insert into auth.users (id, email) values ($1, $2)`, [u, `${u}@x.org`]);
}, LOAD_TIMEOUT);

describe("sign-up usernames", () => {
  it("never clash, even for the same email name and similar ids", async () => {
    const ids = ["00000000-0000-4000-8000-0000000000a1", "00000000-0000-4000-8000-0000000000a2"];
    for (const [i, u] of ids.entries())
      await db.query(`insert into auth.users (id, email) values ($1, $2)`, [
        u,
        `john@site${i}.org`,
      ]);
    const handles = (
      await db.query<{ handle: string }>(
        `select handle from public.profiles where id = any($1::uuid[])`,
        [`{${ids.join(",")}}`],
      )
    ).rows.map((r) => r.handle);
    expect(handles).toHaveLength(2);
    expect(new Set(handles).size).toBe(2);
    expect(handles.every((h) => /^john_[a-z0-9]{6,8}$/.test(h))).toBe(true);
  });
});

describe("user role preference", () => {
  it("users can set their own role to backer, creator or both", async () => {
    for (const role of ["backer", "creator", "both"]) {
      const r = await as(
        db,
        ME,
        `update public.user_prefs set role = $1 where user_id = $2 returning role`,
        [role, ME],
      );
      expect(r).toMatchObject({ ok: true, rows: [{ role }] });
    }
  });
  it("rejects anything else", async () => {
    const r = await as(db, ME, `update public.user_prefs set role = 'admin' where user_id = $1`, [
      ME,
    ]);
    expect(r.ok).toBe(false);
  });
  it("can't change someone else's", async () => {
    const r = await as(
      db,
      ME,
      `update public.user_prefs set role = 'creator' where user_id = $1 returning role`,
      [OTHER],
    );
    expect(r).toMatchObject({ ok: true, rows: [] });
  });
});
