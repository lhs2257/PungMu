import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
test("PostgreSQL 접근 제한·회원 수·원자적 저장·알림 중복 방지", async () => {
  const db = new PGlite();
  try {
    await db.exec(
      `create schema auth; create table auth.users(id uuid primary key); create role anon; create role authenticated; create role service_role bypassrls; grant usage on schema public to anon,authenticated,service_role; create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$; grant usage on schema auth to authenticated,service_role; grant execute on function auth.uid() to authenticated,service_role;`,
    );
    await db.exec(
      await readFile(
        new URL("../supabase/schema.sql", import.meta.url),
        "utf8",
      ),
    );
    const first = "00000000-0000-0000-0000-000000000001",
      second = "00000000-0000-0000-0000-000000000002",
      stranger = "00000000-0000-0000-0000-000000000003";
    await db.exec(
      `insert into auth.users values('${first}'),('${second}'),('${stranger}'); insert into public.members values('${first}',1,'이호섭'),('${second}',2,'박서윤');`,
    );
    await assert.rejects(
      db.exec(`insert into public.members values('${stranger}',3,'외부인')`),
    );
    await db.query("insert into public.push_devices(endpoint,user_id,keys) values ('device-test',$1,'{}')",[first]);
    await db.query("insert into public.push_devices(endpoint,user_id,keys) values ('second-phone',$1,'{}')",[second]);
    await db.query("update public.members set push_time='00:07' where user_id=$1",[second]);
    const due = async (utc:string) => (await db.query<{endpoint:string}>(
      "select endpoint from public.due_push_devices($1::timestamptz)",[utc]
    )).rows.map(row=>row.endpoint);
    assert.deepEqual(await due("2026-12-10T11:59:00Z"),[]);
    assert.deepEqual(await due("2026-12-10T12:00:00Z"),["device-test"]);
    assert.deepEqual(await due("2026-12-10T12:10:00Z"),[]);
    assert.deepEqual(await due("2026-12-10T15:07:00Z"),["second-phone"]);
    await db.query("update public.ledger_state set data=$1::jsonb where id=1",[
      JSON.stringify({version:1,transactions:[{date:"2026-12-11"}]})
    ]);
    assert.deepEqual(await due("2026-12-10T15:07:00Z"),[]);
    await db.exec("update public.ledger_state set data=null where id=1");
    const claim = async (date:string) => (await db.query<{ok:boolean}>("select public.claim_push('device-test',$1) as ok",[date])).rows[0].ok;
    assert.equal(await claim("2026-12-10"),true);
    assert.equal(await claim("2026-12-10"),false);
    assert.equal(await claim("2026-12-11"),true);
    await db.exec("set role anon");
    await assert.rejects(db.query("select * from public.push_devices"));
    await assert.rejects(db.query("select public.claim_push('device-test',current_date)"));
    await assert.rejects(db.query("select * from public.ledger_state"));
    await db.exec("reset role");
    await db.exec(
      `set request.jwt.claim.sub='${stranger}';set role authenticated;`,
    );
    assert.equal(
      (await db.query("select * from public.ledger_state")).rows.length,
      0,
    );
    assert.equal(
      (await db.query("select * from public.members")).rows.length,
      0,
    );
    await assert.rejects(
      db.exec(`insert into public.members values('${stranger}',1,'이호섭')`),
    );
    await assert.rejects(
      db.query(`select public.save_ledger(' {"version":1}',0,'${first}')`),
    );
    await db.exec(
      `reset role;set request.jwt.claim.sub='${first}';set role authenticated;`,
    );
    assert.equal(
      (await db.query("select * from public.ledger_state")).rows.length,
      1,
    );
    assert.equal(
      (await db.query("select * from public.members")).rows.length,
      1,
    );
    await assert.rejects(
      db.exec(`update public.ledger_state set data='{"version":1}'`),
    );
    await assert.rejects(
      db.query(`select public.save_ledger('{"version":1}',0,'${first}')`),
    );
    await db.exec(`reset role;set role service_role;`);
    await assert.rejects(
      db.query(`select public.save_ledger('{"version":1}',0,'${stranger}')`),
      /membership_required/,
    );
    assert.equal(
      (
        await db.query<{ revision: number }>(
          `select public.save_ledger('{"version":1}',0,'${first}') as revision`,
        )
      ).rows[0].revision,
      1,
    );
    await assert.rejects(
      db.query(`select public.save_ledger('{"version":1}',0,'${second}')`),
      /revision_conflict/,
    );
    assert.equal(
      (await db.query("select * from public.audit_events")).rows.length,
      1,
    );
    assert.equal(
      (
        await db.query<{ claimed: boolean }>(
          `select public.claim_reminder('${first}','2026-12-10') as claimed`,
        )
      ).rows[0].claimed,
      true,
    );
    assert.equal(
      (
        await db.query<{ claimed: boolean }>(
          `select public.claim_reminder('${first}','2026-12-10') as claimed`,
        )
      ).rows[0].claimed,
      false,
    );
    await db.exec(
      `update public.reminder_deliveries set status='failed' where user_id='${first}'`,
    );
    assert.equal(
      (
        await db.query<{ claimed: boolean }>(
          `select public.claim_reminder('${first}','2026-12-10') as claimed`,
        )
      ).rows[0].claimed,
      true,
    );
    await db.exec(
      `update public.reminder_deliveries set status='sent' where user_id='${first}'`,
    );
    assert.equal(
      (
        await db.query<{ claimed: boolean }>(
          `select public.claim_reminder('${first}','2026-12-10') as claimed`,
        )
      ).rows[0].claimed,
      false,
    );
    await db.exec(
      `reset role;set request.jwt.claim.sub='${stranger}';set role authenticated;`,
    );
    assert.equal(
      (await db.query("select * from public.audit_events")).rows.length,
      0,
    );
    assert.equal(
      (await db.query("select * from public.reminder_deliveries")).rows.length,
      0,
    );
    await db.exec(
      `reset role;set request.jwt.claim.sub='${second}';set role authenticated;`,
    );
    assert.equal(
      (await db.query("select * from public.ledger_state")).rows.length,
      1,
    );
  } finally {
    await db.close();
  }
});
