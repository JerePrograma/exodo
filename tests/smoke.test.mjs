import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { basename, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { defaults, installments } from "../domain.mjs";

const testSeed = fileURLToPath(new URL("./fixtures/course.json", import.meta.url));

test("el recargo empieza después de vencer y se aplica según frecuencia", () => {
  const student = { status: "active", snapshots: [[null, null, { kind: "overdue" }, null, null], [null, null, { kind: "overdue" }, null, null]] };
  assert.equal(installments(student, { ...defaults, asOf: "2026-11-25" }, [])[2].balance, 27500);
  assert.equal(installments(student, { ...defaults, frequency: "weekly", asOf: "2026-12-03" }, [])[2].balance, 44000);
  assert.equal(installments(student, { ...defaults, frequency: "monthly", asOf: "2026-12-26" }, [])[2].balance, 44000);
  assert.equal(installments(student, defaults, [{ index: 2, date: "2026-11-25", amount: 27500, status: "confirmed" }])[2].status, "paid");
});

test("el alias y las fichas son privadas, un parcial se aplica sólo al confirmarse y la cuota se cierra", { timeout: 15000 }, async (t) => {
  const scratch = await mkdtemp(join(tmpdir(), "exodo-demo-test-"));
  const probe = createServer();
  probe.listen(0, "127.0.0.1");
  await once(probe, "listening");
  const port = probe.address().port;
  const probeClosed = once(probe, "close");
  probe.close();
  await probeClosed;
  const child = spawn(process.execPath, ["server.mjs"], {
    env: {
      ...process.env,
      EXODO_DEMO_PORT: String(port),
      EXODO_DEMO_STATE_DIR: scratch,
      EXODO_DEMO_SEED_PATH: testSeed,
    },
    stdio: ["ignore", "pipe", "pipe"],
  });
  const stopped = once(child, "exit");
  t.after(async () => {
    child.kill();
    await stopped;
    if (dirname(scratch) === tmpdir() && basename(scratch).startsWith("exodo-demo-test-")) {
      await rm(scratch, { recursive: true, force: true });
    }
  });

  await Promise.race([
    once(child.stdout, "data"),
    stopped.then(([code]) => assert.fail("No inició el servidor: " + code)),
  ]);
  const origin = "http://127.0.0.1:" + port;
  const privateUrl = new URL((await readFile(join(scratch, "panel-url.txt"), "utf8")).trim());
  const headers = { Authorization: "Bearer " + privateUrl.hash.slice(1), "Content-Type": "application/json" };
  const request = (path, options) => fetch(origin + path, options);
  const post = (path, body, authenticated = false) => request(path, {
    method: "POST",
    headers: authenticated ? headers : { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

  const landing = await (await request("/api/public")).json();
  assert.equal(landing.group.installmentCount, 5);
  assert.equal(landing.group.phone, undefined);
  assert.equal(landing.students, undefined);
  assert.equal(landing.transfer, undefined);
  assert.equal((await request("/seed.json")).status, 404);
  assert.equal((await request("/api/admin")).status, 401);
  assert.equal((await request("/api/family/AAAAAAAAAAAAAAAAAAAA")).status, 404);

  const dashboard = await (await request("/api/admin", { headers })).json();
  assert.equal(dashboard.students.length, 4);
  const [withDebt, rechecked, cash, crossed] = dashboard.students;
  assert.equal(cash.status, "cash");
  assert.ok(cash.installments.every(({ status, balance }) => status === "paid" && balance === 0));
  for (const [student, paid] of [[withDebt, 27000], [rechecked, 28000]]) {
    const september = student.installments[0];
    assert.equal(september.status, "paid");
    assert.equal(september.confirmed, paid);
    assert.equal(september.interest, 0);
    assert.equal(september.balance, 0);
  }
  const uncertainOctober = withDebt.installments[1];
  assert.equal(uncertainOctober.status, "verify");
  assert.equal(uncertainOctober.balance, 0);
  assert.equal(uncertainOctober.interest, 0);
  assert.equal(rechecked.installments[1].confirmed, 27500);
  assert.equal(rechecked.installments[2].status, "paid");
  assert.equal(rechecked.installments[2].confirmed, 27500);
  assert.ok(dashboard.students.every((student) => student.snapshots.length === 2));
  assert.equal(crossed.status, "crossed");
  assert.equal(crossed.code, null);
  const student = dashboard.students.find((entry) => entry.installments[2].status === "overdue" && entry.installments[2].balance === 35750);
  const family = "/api/family/" + student.code;
  const statement = await (await request(family)).json();
  assert.equal(statement.student.id, student.id);
  assert.equal(statement.students, undefined);
  assert.equal(statement.group.phone, undefined);
  assert.equal(statement.asOf, defaults.asOf);

  const first = {
    index: 2, amount: 10000, date: "2026-11-30", reference: "prueba-001",
    receipt: {
      name: "comprobante.png", type: "image/png",
      data: "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMB/6XClV8AAAAASUVORK5CYII=",
    },
  };
  const pending = await post(family + "/payments", first);
  assert.equal(pending.status, 201);
  const submitted = await pending.json();
  assert.equal(submitted.installments[2].balance, 35750);
  assert.equal(submitted.installments[2].status, "review");
  assert.equal(submitted.payments[0].receipt, undefined);
  assert.equal((await post(family + "/payments", first)).status, 409);

  const payment = "/api/admin/payments/" + submitted.payments[0].id;
  assert.equal((await request(payment + "/receipt")).status, 401);
  assert.equal((await request(payment + "/receipt", { headers })).headers.get("content-type"), "image/png");
  const approved = await post(payment, { action: "confirm" }, true);
  assert.equal(approved.status, 200);
  const afterApproval = await approved.json();
  assert.equal(afterApproval.students.find((entry) => entry.id === student.id).installments[2].balance, 25750);
  assert.equal((await post(payment, { action: "confirm" }, true)).status, 409);

  const directPayment = "/api/admin/students/" + student.id + "/payments";
  const partial = await post(directPayment, {
    index: 2, amount: 5750, date: "2026-11-30", reference: "prueba-002",
  }, true);
  assert.equal(partial.status, 201);
  const updated = await partial.json();
  const installment = updated.students.find((entry) => entry.id === student.id).installments[2];
  assert.equal(installment.status, "partial");
  assert.equal(installment.balance, 20000);

  const final = await post(directPayment, {
    index: 2, amount: 20000, date: "2026-11-30", reference: "prueba-003",
  }, true);
  assert.equal(final.status, 201);
  const paid = await (await request(family)).json();
  assert.equal(paid.installments[2].status, "paid");
  assert.equal(paid.installments[2].balance, 0);
  assert.equal(paid.installments[2].confirmed, 35750);
  assert.equal((await post("/api/admin/settings", { ...defaults, baseAmount: 30000, interestAmount: 5000, frequency: "monthly" }, true)).status, 200);
});
