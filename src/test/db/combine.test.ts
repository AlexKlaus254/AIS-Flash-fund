// @vitest-environment node
/**
 * Database tests for combining projects, run against every real migration in an in-memory
 * Postgres. Covers who may suggest, consent from every creator, the $10,000 limit, moving
 * pledges (incl. matching funds), notifications and visibility.
 */
import { beforeAll, describe, expect, it } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { as, loadDb, LOAD_TIMEOUT } from "./harness";

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const [ALICE, BOB, CARA, DAN, ERIN, FAY, STRANGER] = [1, 2, 3, 4, 5, 6, 7].map(id) as [
  string,
  string,
  string,
  string,
  string,
  string,
  string,
];
const [P1, P2, P3, BIG, DEMO] = [101, 102, 103, 104, 105].map(id) as [
  string,
  string,
  string,
  string,
  string,
];

let db: PGlite;

async function mkProject(
  pid: string,
  creator: string,
  title: string,
  target: number,
  cause = "travel",
) {
  await db.query(
    `insert into public.projects (id, creator_id, title, pitch, description, cause_area, type, cover_image,
       target, duration_days, budget_items, milestones, goals, partial_plan, status)
     values ($1,$2,$3,'pitch','about ' || $3,$4,'travel','preset:travel',$5,30,$6,'[]','go','smaller','in_review')`,
    [
      pid,
      creator,
      title,
      cause,
      target,
      JSON.stringify([{ id: "b1", label: "Costs", amount: target }]),
    ],
  );
  await db.query(`update public.projects set status = 'live' where id = $1`, [pid]);
}
const pledge = (pid: string, donor: string, amount: number, region: string) =>
  db.query(
    `insert into public.pledges (project_id, donor_id, amount, fee, charge, method, region)
     values ($1,$2,$3,0,$3,'card',$4)`,
    [pid, donor, amount, region],
  );
const suggest = (uid: string, ids: string[], title = "Delegation to NeurIPS 2026") =>
  as(db, uid, `select public.suggest_merge($1::uuid[], $2, $3) as id`, [
    `{${ids.join(",")}}`,
    title,
    "All of them are travelling to the same conference.",
  ]);
const respond = (uid: string, s: string, pid: string, accept: boolean) =>
  as(db, uid, `select public.respond_to_merge($1, $2, $3) as r`, [s, pid, accept]);
const err = (r: { ok: boolean; err?: string }) => (r.ok ? "ok" : r.err);
/** Rows from a call that must have succeeded. */
function rowsOf<T>(r: Awaited<ReturnType<typeof as>>): T[] {
  if (!r.ok) throw new Error(r.err);
  return r.rows as T[];
}

beforeAll(async () => {
  db = await loadDb();
  const users: [string, string, string][] = [
    [ALICE, "Alice", "KE"],
    [BOB, "Bob", "NG"],
    [CARA, "Cara", "GB"],
    [DAN, "Dan", "IN"],
    [ERIN, "Erin", "BR"],
    [FAY, "Fay", "DE"],
    [STRANGER, "Sam", "FR"],
  ];
  for (const [u, name, c] of users) {
    await db.query(
      `insert into auth.users (id, email, phone, phone_confirmed_at, raw_user_meta_data)
       values ($1, $2, '1', now(), $3)`,
      [u, `${name.toLowerCase()}@x.org`, JSON.stringify({ full_name: name })],
    );
    await db.query(`update public.profiles set country = $2 where id = $1`, [u, c]);
  }
  await mkProject(P1, ALICE, "Alice to NeurIPS", 1500);
  await mkProject(P2, BOB, "Bob to NeurIPS", 1200);
  await mkProject(P3, CARA, "Cara to NeurIPS", 800);
  await mkProject(BIG, DAN, "Large sprint", 9000, "technical-alignment");
  await mkProject(DEMO, FAY, "Demo", 500);
  await db.query(`update public.projects set is_demo = true where id = $1`, [DEMO]);
  await pledge(P1, DAN, 300, "IN");
  await pledge(P2, DAN, 200, "IN");
  await pledge(P1, ERIN, 50, "BR");
  await pledge(P2, FAY, 100, "DE");
}, LOAD_TIMEOUT);

describe("suggesting a combination", () => {
  it("is only open to people who pledged to one of the projects", async () => {
    expect(err(await suggest(STRANGER, [P1, P2]))).toBe("merge_needs_pledge");
  });
  it("keeps the combined budget within $10,000", async () => {
    expect(err(await suggest(DAN, [P1, BIG]))).toBe("merge_over_limit");
  });
  it("never includes demo projects, and needs 2-5 projects", async () => {
    expect(err(await suggest(DAN, [P1, DEMO]))).toBe("merge_not_combinable");
    expect(err(await suggest(DAN, [P1]))).toBe("merge_count");
  });
});

describe("combining three trips to the same event", () => {
  let S = "";
  let J = "";

  beforeAll(async () => {
    const r = await suggest(DAN, [P1, P2, P3]);
    expect(r.ok).toBe(true);
    S = rowsOf<{ id: string }>(r)[0]!.id;
  });

  it("is private to the suggester and the creators involved", async () => {
    const stranger = await as(db, STRANGER, `select count(*)::int n from public.merge_suggestions`);
    expect(rowsOf<{ n: number }>(stranger)[0]!.n).toBe(0);
    expect(err(await suggest(ERIN, [P3, P2, P1]))).toBe("merge_already_suggested");
  });

  it("needs every creator, and only they can answer for their project", async () => {
    expect(err(await respond(BOB, S, P1, true))).toBe("forbidden");
    expect((await respond(ALICE, S, P1, true)) as unknown).toMatchObject({
      rows: [{ r: "waiting" }],
    });
    expect((await respond(BOB, S, P2, true)) as unknown).toMatchObject({
      rows: [{ r: "waiting" }],
    });
    expect((await respond(CARA, S, P3, true)) as unknown).toMatchObject({
      rows: [{ r: "merged" }],
    });
    J = (
      await db.query<{ m: string }>(
        `select merged_project_id m from public.merge_suggestions where id = $1`,
        [S],
      )
    ).rows[0]!.m;
    expect(J).toBeTruthy();
  });

  it("creates one live joint project with the combined budget and labelled lines", async () => {
    const j = (
      await db.query<{ status: string; target: string; creator_id: string; first: string }>(
        `select status, target, creator_id, budget_items->0->>'label' first from public.projects where id = $1`,
        [J],
      )
    ).rows[0]!;
    expect(j).toMatchObject({ status: "live", creator_id: ALICE, first: "Alice: Costs" });
    expect(Number(j.target)).toBe(3500);
    const shares = (
      await db.query<{ share: string }>(
        `select share from public.project_members where project_id = $1 order by share desc`,
        [J],
      )
    ).rows.map((r) => Number(r.share));
    expect(shares).toEqual([0.428571, 0.342857, 0.228571]);
  });

  it("moves every open pledge across and marks the originals as merged", async () => {
    const moved = (
      await db.query<{ n: number; total: number }>(
        `select count(*)::int n, sum(amount)::int total from public.pledges where project_id = $1 and status = 'pending'`,
        [J],
      )
    ).rows[0]!;
    expect(moved).toEqual({ n: 4, total: 650 });
    const originals = (
      await db.query<{ status: string }>(
        `select distinct status::text from public.projects where id = any($1::uuid[])`,
        [`{${P1},${P2},${P3}}`],
      )
    ).rows;
    expect(originals).toEqual([{ status: "merged" }]);
    await expect(pledge(P1, FAY, 20, "DE")).rejects.toThrow(/project_not_live/);
  });

  it("tells each backer once, even if they backed several of the projects", async () => {
    const dan = (
      await db.query<{ n: number }>(
        `select count(*)::int n from public.notifications where user_id = $1 and type = 'pledge_update'`,
        [DAN],
      )
    ).rows[0]!;
    expect(dan.n).toBe(1);
  });
});

describe("declining and withdrawing", () => {
  it("one creator declining ends the suggestion; suggesters can withdraw", async () => {
    await mkProject(id(201), ALICE, "Alice workshop", 400, "field-building");
    await mkProject(id(202), BOB, "Bob workshop", 400, "field-building");
    await pledge(id(201), FAY, 20, "DE");
    const s1 = {
      rows: rowsOf<{ id: string }>(await suggest(FAY, [id(201), id(202)], "Joint workshop")),
    };
    expect((await respond(BOB, s1.rows[0]!.id, id(202), false)) as unknown).toMatchObject({
      rows: [{ r: "declined" }],
    });
    expect(err(await respond(ALICE, s1.rows[0]!.id, id(201), true))).toBe("merge_not_open");
    const s2 = {
      rows: rowsOf<{ id: string }>(await suggest(FAY, [id(201), id(202)], "Joint workshop again")),
    };
    expect(err(await as(db, ERIN, `select public.withdraw_merge($1)`, [s2.rows[0]!.id]))).toBe(
      "forbidden",
    );
    expect(err(await as(db, FAY, `select public.withdraw_merge($1)`, [s2.rows[0]!.id]))).toBe("ok");
  });
});
