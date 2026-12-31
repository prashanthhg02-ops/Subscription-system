import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";
import Database from "better-sqlite3";
import request from "supertest";
import { createApp } from "../src/app.js";
import { initializeDatabase } from "../src/db.js";

let db: Database.Database;
let api: ReturnType<typeof createApp>;

beforeEach(() => {
  db = new Database(":memory:");
  initializeDatabase(db);
  api = createApp(db);
});

afterEach(() => db.close());

test("creates a plan, then creates and retrieves a subscription", async () => {
  const planResponse = await request(api).post("/api/plans").send({
    name: "Standard",
    description: "Standard access",
    priceCents: 1200,
    billingInterval: "monthly"
  });
  assert.equal(planResponse.status, 201);
  assert.equal(planResponse.body.priceCents, 1200);
  assert.equal(planResponse.body.billingInterval, "monthly");
  assert.equal(planResponse.body.active, true);

  const subscriptionResponse = await request(api).post("/api/subscriptions").send({
    planId: planResponse.body.id,
    customerName: "Ada Lovelace",
    customerEmail: "ada@example.com",
    startDate: "2026-01-15"
  });
  assert.equal(subscriptionResponse.status, 201);
  assert.equal(subscriptionResponse.body.status, "active");
  assert.equal(subscriptionResponse.body.customerEmail, "ada@example.com");

  const fetched = await request(api).get(`/api/subscriptions/${subscriptionResponse.body.id}`);
  assert.equal(fetched.status, 200);
  assert.equal(fetched.body.planName, "Standard");
});

test("rejects invalid subscription input and prevents deleting a referenced plan", async () => {
  const plan = await request(api).post("/api/plans").send({
    name: "Basic",
    priceCents: 500,
    billingInterval: "monthly"
  });
  const invalidSubscription = await request(api).post("/api/subscriptions").send({
    planId: plan.body.id,
    customerName: "Customer",
    customerEmail: "not-an-email",
    startDate: "2026-02-31"
  });
  assert.equal(invalidSubscription.status, 400);

  await request(api).post("/api/subscriptions").send({
    planId: plan.body.id,
    customerName: "Customer",
    customerEmail: "customer@example.com",
    startDate: "2026-02-28"
  });
  const deletion = await request(api).delete(`/api/plans/${plan.body.id}`);
  assert.equal(deletion.status, 409);
});
