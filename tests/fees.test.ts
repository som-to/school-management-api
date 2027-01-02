import { describe, expect, it } from "vitest";
import { MISSING_ID, as, createFee, createStudent, createUser } from "./helpers/factories.js";

describe("creating fees and recording payments", () => {
  it("works out the total from the amount, discount and fine", async () => {
    const admin = await createUser("admin");
    const { student } = await createStudent();
    const res = await as(admin).post("/fees", {
      studentId: student.id,
      feeType: "Tuition Fee",
      amount: 50000,
      discount: 5000,
      fine: 1000,
      dueDate: "2099-01-31",
      academicYear: "2025/2026",
      term: "Term 1",
    });
    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({ balance: 46000, paidAmount: 0, status: "pending" });
  });

  it("moves a fee from pending to partial to paid", async () => {
    const admin = await createUser("admin");
    const { student } = await createStudent();
    const fee = await createFee(student.id);
    const pay = (amount: number) => as(admin).post(`/fees/${fee.id}/pay`, { amount, paymentMode: "cash" });

    const receipt = await pay(20000.5);
    expect(receipt.status).toBe(201);
    expect(receipt.body.data.receiptNumber).toMatch(/^RCPT-/);
    expect((await as(admin).get(`/fees/${fee.id}`)).body.data).toMatchObject({ balance: 29999.5, status: "partial" });

    await pay(29999.5);
    expect((await as(admin).get(`/fees/${fee.id}`)).body.data).toMatchObject({
      balance: 0,
      paidAmount: 50000,
      status: "paid",
    });
  });

  it.each([0, -500])("refuses a payment of %d", async (amount) => {
    const admin = await createUser("admin");
    const { student } = await createStudent();
    const fee = await createFee(student.id);
    expect((await as(admin).post(`/fees/${fee.id}/pay`, { amount, paymentMode: "cash" })).status).toBe(400);
  });

  it("refuses a payment above the balance and leaves the fee alone", async () => {
    const admin = await createUser("admin");
    const { student } = await createStudent();
    const fee = await createFee(student.id);
    const pay = (amount: number) => as(admin).post(`/fees/${fee.id}/pay`, { amount, paymentMode: "cash" });

    expect((await pay(50000.01)).status).toBe(400);
    expect((await as(admin).get(`/fees/${fee.id}`)).body.data).toMatchObject({ paidAmount: 0, status: "pending" });

    // Sent together, only one of these fits in the balance.
    const statuses = (await Promise.all([pay(30000), pay(30000)])).map((res) => res.status);
    expect(statuses.sort()).toEqual([201, 400]);
  });

  it("answers 404 when paying a fee that does not exist", async () => {
    const admin = await createUser("admin");
    const res = await as(admin).post(`/fees/${MISSING_ID}/pay`, { amount: 100, paymentMode: "cash" });
    expect(res.status).toBe(404);
  });
});

describe("whose fees you can see", () => {
  it("shows students only their own fees", async () => {
    const mine = await createStudent();
    const other = await createStudent();
    const myFee = await createFee(mine.student.id);
    const otherFee = await createFee(other.student.id);
    const me = as(mine.user);

    const list = await me.get("/fees");
    expect(list.body.data.map((fee: { id: string }) => fee.id)).toEqual([myFee.id]);
    expect(list.body.meta.total).toBe(1);

    expect((await me.get(`/fees/${myFee.id}`)).status).toBe(200);
    expect((await me.get(`/fees/student/${mine.student.id}`)).status).toBe(200);
    expect((await me.get(`/fees/student/${other.student.id}`)).status).toBe(403);

    // Same answer as a fee that does not exist, so it gives nothing away.
    const hidden = await me.get(`/fees/${otherFee.id}`);
    const missing = await me.get(`/fees/${MISSING_ID}`);
    expect([hidden.status, hidden.body.message]).toEqual([missing.status, missing.body.message]);
  });

  it("shows a parent no fees that belong to other people", async () => {
    const parent = await createUser("parent");
    const { student } = await createStudent();
    await createFee(student.id);
    expect((await as(parent).get("/fees")).body.data).toEqual([]);
    expect((await as(parent).get(`/fees/student/${student.id}`)).status).toBe(403);
  });
});

describe("fee totals", () => {
  it("adds up collected, pending and overdue money", async () => {
    const admin = await createUser("admin");
    const { student } = await createStudent();
    const lastYear = new Date("2020-01-01");
    await createFee(student.id, { status: "paid", amountPaid: "50000", balance: "0", dueDate: lastYear });
    await createFee(student.id, { status: "partial", amountPaid: "10000", balance: "40000" });
    const late = await createFee(student.id, { dueDate: lastYear });
    await createFee(student.id, { status: "waived", dueDate: lastYear });

    expect((await as(admin).get("/fees/summary")).body.data).toEqual({
      totalCollected: 60000,
      totalPending: 90000,
      totalOverdue: 50000,
      totalWaived: 50000,
      paidCount: 1,
      pendingCount: 2,
      overdueCount: 1,
    });
    const overdue = await as(admin).get("/fees/overdue");
    expect(overdue.body.data.map((fee: { id: string }) => fee.id)).toEqual([late.id]);
  });

  it("counts each fee once in the dashboard chart", async () => {
    const admin = await createUser("admin");
    const { student } = await createStudent();
    await createFee(student.id, { status: "partial", amountPaid: "10000", balance: "40000" });
    await createFee(student.id, { dueDate: new Date("2020-01-01") });

    const { data } = (await as(admin).get("/dashboard/stats")).body;
    expect(data.feeBreakdown).toEqual({ collected: 10000, pending: 40000, overdue: 50000 });
  });

  it("shows money on the dashboard to admins only", async () => {
    const { student, user } = await createStudent();
    await createFee(student.id);
    const admin = await as(await createUser("admin")).get("/dashboard/stats");
    expect(admin.body.data).toMatchObject({ totalStudents: 1, feesPending: 50000 });

    for (const viewer of [user, await createUser("teacher"), await createUser("parent")]) {
      const { data } = (await as(viewer).get("/dashboard/stats")).body;
      expect(Object.keys(data).filter((key) => key.startsWith("fee"))).toEqual([]);
    }
  });
});
