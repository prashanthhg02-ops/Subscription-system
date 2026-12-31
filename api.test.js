"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const strict_1 = __importDefault(require("node:assert/strict"));
const node_test_1 = require("node:test");
const better_sqlite3_1 = __importDefault(require("better-sqlite3"));
const supertest_1 = __importDefault(require("supertest"));
const app_js_1 = require("../src/app.js");
const db_js_1 = require("../src/db.js");
let db;
let api;
(0, node_test_1.beforeEach)(() => {
    db = new better_sqlite3_1.default(":memory:");
    (0, db_js_1.initializeDatabase)(db);
    api = (0, app_js_1.createApp)(db);
});
(0, node_test_1.afterEach)(() => db.close());
(0, node_test_1.test)("creates a plan, then creates and retrieves a subscription", async () => {
    const planResponse = await (0, supertest_1.default)(api).post("/api/plans").send({
        name: "Standard",
        description: "Standard access",
        priceCents: 1200,
        billingInterval: "monthly"
    });
    strict_1.default.equal(planResponse.status, 201);
    strict_1.default.equal(planResponse.body.priceCents, 1200);
    strict_1.default.equal(planResponse.body.billingInterval, "monthly");
    strict_1.default.equal(planResponse.body.active, true);
    const subscriptionResponse = await (0, supertest_1.default)(api).post("/api/subscriptions").send({
        planId: planResponse.body.id,
        customerName: "Ada Lovelace",
        customerEmail: "ada@example.com",
        startDate: "2026-01-15"
    });
    strict_1.default.equal(subscriptionResponse.status, 201);
    strict_1.default.equal(subscriptionResponse.body.status, "active");
    strict_1.default.equal(subscriptionResponse.body.customerEmail, "ada@example.com");
    const fetched = await (0, supertest_1.default)(api).get(`/api/subscriptions/${subscriptionResponse.body.id}`);
    strict_1.default.equal(fetched.status, 200);
    strict_1.default.equal(fetched.body.planName, "Standard");
});
(0, node_test_1.test)("rejects invalid subscription input and prevents deleting a referenced plan", async () => {
    const plan = await (0, supertest_1.default)(api).post("/api/plans").send({
        name: "Basic",
        priceCents: 500,
        billingInterval: "monthly"
    });
    const invalidSubscription = await (0, supertest_1.default)(api).post("/api/subscriptions").send({
        planId: plan.body.id,
        customerName: "Customer",
        customerEmail: "not-an-email",
        startDate: "2026-02-31"
    });
    strict_1.default.equal(invalidSubscription.status, 400);
    await (0, supertest_1.default)(api).post("/api/subscriptions").send({
        planId: plan.body.id,
        customerName: "Customer",
        customerEmail: "customer@example.com",
        startDate: "2026-02-28"
    });
    const deletion = await (0, supertest_1.default)(api).delete(`/api/plans/${plan.body.id}`);
    strict_1.default.equal(deletion.status, 409);
});
