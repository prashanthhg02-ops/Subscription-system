"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.createApp = createApp;
const express_1 = __importDefault(require("express"));
function presentPlan(plan) {
    return { ...plan, active: plan.active === 1 };
}
function isRecord(value) {
    return typeof value === "object" && value !== null && !Array.isArray(value);
}
function isNonEmptyString(value) {
    return typeof value === "string" && value.trim().length > 0;
}
function isIsoDate(value) {
    if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value))
        return false;
    const date = new Date(`${value}T00:00:00.000Z`);
    return !Number.isNaN(date.valueOf()) && date.toISOString().slice(0, 10) === value;
}
function validatePlan(value) {
    if (!isRecord(value))
        return "Request body must be an object.";
    if (!isNonEmptyString(value.name))
        return "name is required.";
    if (value.description !== undefined && typeof value.description !== "string") {
        return "description must be a string.";
    }
    if (!Number.isSafeInteger(value.priceCents) || value.priceCents < 0) {
        return "priceCents must be a non-negative integer.";
    }
    if (value.billingInterval !== "monthly" && value.billingInterval !== "yearly") {
        return "billingInterval must be monthly or yearly.";
    }
    if (value.active !== undefined && typeof value.active !== "boolean") {
        return "active must be a boolean.";
    }
    return {
        name: value.name.trim(),
        description: value.description ?? "",
        priceCents: value.priceCents,
        billingInterval: value.billingInterval,
        active: value.active ?? true
    };
}
function validateSubscription(value) {
    if (!isRecord(value))
        return "Request body must be an object.";
    if (!Number.isSafeInteger(value.planId) || value.planId <= 0) {
        return "planId must be a positive integer.";
    }
    if (!isNonEmptyString(value.customerName))
        return "customerName is required.";
    if (typeof value.customerEmail !== "string" ||
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.customerEmail)) {
        return "customerEmail must be a valid email address.";
    }
    if (!isIsoDate(value.startDate))
        return "startDate must be a valid YYYY-MM-DD date.";
    if (value.endDate !== undefined && value.endDate !== null && !isIsoDate(value.endDate)) {
        return "endDate must be null or a valid YYYY-MM-DD date.";
    }
    if (value.endDate !== undefined &&
        value.endDate !== null &&
        isIsoDate(value.endDate) &&
        value.endDate < value.startDate) {
        return "endDate cannot be earlier than startDate.";
    }
    if (value.status !== undefined &&
        value.status !== "active" &&
        value.status !== "canceled" &&
        value.status !== "expired") {
        return "status must be active, canceled, or expired.";
    }
    return {
        planId: value.planId,
        customerName: value.customerName.trim(),
        customerEmail: value.customerEmail.trim().toLowerCase(),
        startDate: value.startDate,
        endDate: value.endDate ?? null,
        status: value.status ?? "active"
    };
}
function sendDatabaseError(error, res) {
    if (error instanceof Error && error.message.includes("UNIQUE constraint failed")) {
        res.status(409).json({ error: "A plan with that name already exists." });
        return;
    }
    if (error instanceof Error && error.message.includes("FOREIGN KEY constraint failed")) {
        res.status(409).json({ error: "This plan is in use and cannot be deleted." });
        return;
    }
    console.error("Database operation failed:", error);
    res.status(500).json({ error: "An internal database error occurred." });
}
function createApp(db) {
    const app = (0, express_1.default)();
    app.use(express_1.default.json({ limit: "32kb" }));
    app.get("/health", (_req, res) => res.json({ status: "ok" }));
    app.get("/api/plans", (_req, res) => {
        const plans = db.prepare(`
      SELECT id, name, description, price_cents AS priceCents,
             billing_interval AS billingInterval, active = 1 AS active, created_at AS createdAt,
             updated_at AS updatedAt
      FROM plans ORDER BY id
    `).all();
        res.json(plans.map(presentPlan));
    });
    app.post("/api/plans", (req, res) => {
        const input = validatePlan(req.body);
        if (typeof input === "string")
            return res.status(400).json({ error: input });
        try {
            const result = db.prepare(`
        INSERT INTO plans (name, description, price_cents, billing_interval, active)
        VALUES (?, ?, ?, ?, ?)
      `).run(input.name, input.description, input.priceCents, input.billingInterval, input.active ? 1 : 0);
            const plan = db.prepare(`
        SELECT id, name, description, price_cents AS priceCents,
               billing_interval AS billingInterval, active = 1 AS active, created_at AS createdAt,
               updated_at AS updatedAt
        FROM plans WHERE id = ?
      `).get(result.lastInsertRowid);
            return res.status(201).json(presentPlan(plan));
        }
        catch (error) {
            return sendDatabaseError(error, res);
        }
    });
    app.get("/api/plans/:id", (req, res) => {
        const plan = db.prepare(`
      SELECT id, name, description, price_cents AS priceCents,
             billing_interval AS billingInterval, active = 1 AS active, created_at AS createdAt,
             updated_at AS updatedAt
      FROM plans WHERE id = ?
    `).get(Number(req.params.id));
        return plan ? res.json(presentPlan(plan)) : res.status(404).json({ error: "Plan not found." });
    });
    app.put("/api/plans/:id", (req, res) => {
        const input = validatePlan(req.body);
        if (typeof input === "string")
            return res.status(400).json({ error: input });
        try {
            const result = db.prepare(`
        UPDATE plans
        SET name = ?, description = ?, price_cents = ?, billing_interval = ?,
            active = ?, updated_at = datetime('now')
        WHERE id = ?
      `).run(input.name, input.description, input.priceCents, input.billingInterval, input.active ? 1 : 0, Number(req.params.id));
            if (result.changes === 0)
                return res.status(404).json({ error: "Plan not found." });
            const plan = db.prepare(`
        SELECT id, name, description, price_cents AS priceCents,
               billing_interval AS billingInterval, active = 1 AS active, created_at AS createdAt,
               updated_at AS updatedAt
        FROM plans WHERE id = ?
      `).get(Number(req.params.id));
            return res.json(presentPlan(plan));
        }
        catch (error) {
            return sendDatabaseError(error, res);
        }
    });
    app.delete("/api/plans/:id", (req, res) => {
        try {
            const result = db.prepare("DELETE FROM plans WHERE id = ?").run(Number(req.params.id));
            return result.changes ? res.status(204).end() : res.status(404).json({ error: "Plan not found." });
        }
        catch (error) {
            return sendDatabaseError(error, res);
        }
    });
    app.get("/api/subscriptions", (req, res) => {
        const status = req.query.status;
        if (status !== undefined && status !== "active" && status !== "canceled" && status !== "expired") {
            return res.status(400).json({ error: "status must be active, canceled, or expired." });
        }
        const query = `
      SELECT s.id, s.plan_id AS planId, p.name AS planName,
             s.customer_name AS customerName, s.customer_email AS customerEmail,
             s.start_date AS startDate, s.end_date AS endDate, s.status,
             s.created_at AS createdAt, s.updated_at AS updatedAt
      FROM subscriptions s JOIN plans p ON p.id = s.plan_id
      ${status ? "WHERE s.status = ?" : ""}
      ORDER BY s.id
    `;
        return res.json(status ? db.prepare(query).all(status) : db.prepare(query).all());
    });
    app.post("/api/subscriptions", (req, res) => {
        const input = validateSubscription(req.body);
        if (typeof input === "string")
            return res.status(400).json({ error: input });
        const plan = db.prepare("SELECT active FROM plans WHERE id = ?").get(input.planId);
        if (!plan)
            return res.status(404).json({ error: "Plan not found." });
        if (!plan.active)
            return res.status(409).json({ error: "Cannot subscribe to an inactive plan." });
        try {
            const result = db.prepare(`
        INSERT INTO subscriptions (plan_id, customer_name, customer_email, start_date, end_date, status)
        VALUES (?, ?, ?, ?, ?, ?)
      `).run(input.planId, input.customerName, input.customerEmail, input.startDate, input.endDate, input.status);
            return res.status(201).json(db.prepare(`
        SELECT s.id, s.plan_id AS planId, p.name AS planName,
               s.customer_name AS customerName, s.customer_email AS customerEmail,
               s.start_date AS startDate, s.end_date AS endDate, s.status,
               s.created_at AS createdAt, s.updated_at AS updatedAt
        FROM subscriptions s JOIN plans p ON p.id = s.plan_id WHERE s.id = ?
      `).get(result.lastInsertRowid));
        }
        catch (error) {
            return sendDatabaseError(error, res);
        }
    });
    app.get("/api/subscriptions/:id", (req, res) => {
        const subscription = db.prepare(`
      SELECT s.id, s.plan_id AS planId, p.name AS planName,
             s.customer_name AS customerName, s.customer_email AS customerEmail,
             s.start_date AS startDate, s.end_date AS endDate, s.status,
             s.created_at AS createdAt, s.updated_at AS updatedAt
      FROM subscriptions s JOIN plans p ON p.id = s.plan_id WHERE s.id = ?
    `).get(Number(req.params.id));
        return subscription
            ? res.json(subscription)
            : res.status(404).json({ error: "Subscription not found." });
    });
    app.patch("/api/subscriptions/:id", (req, res) => {
        if (!isRecord(req.body))
            return res.status(400).json({ error: "Request body must be an object." });
        const current = db.prepare("SELECT * FROM subscriptions WHERE id = ?").get(Number(req.params.id));
        if (!current)
            return res.status(404).json({ error: "Subscription not found." });
        const candidate = {
            planId: req.body.planId ?? current.plan_id,
            customerName: req.body.customerName ?? current.customer_name,
            customerEmail: req.body.customerEmail ?? current.customer_email,
            startDate: req.body.startDate ?? current.start_date,
            endDate: req.body.endDate !== undefined ? req.body.endDate : current.end_date,
            status: req.body.status ?? current.status
        };
        const input = validateSubscription(candidate);
        if (typeof input === "string")
            return res.status(400).json({ error: input });
        const plan = db.prepare("SELECT active FROM plans WHERE id = ?").get(input.planId);
        if (!plan)
            return res.status(404).json({ error: "Plan not found." });
        if (!plan.active && input.planId !== current.plan_id) {
            return res.status(409).json({ error: "Cannot move a subscription to an inactive plan." });
        }
        try {
            db.prepare(`
        UPDATE subscriptions
        SET plan_id = ?, customer_name = ?, customer_email = ?, start_date = ?,
            end_date = ?, status = ?, updated_at = datetime('now')
        WHERE id = ?
      `).run(input.planId, input.customerName, input.customerEmail, input.startDate, input.endDate, input.status, Number(req.params.id));
            return res.json(db.prepare(`
        SELECT s.id, s.plan_id AS planId, p.name AS planName,
               s.customer_name AS customerName, s.customer_email AS customerEmail,
               s.start_date AS startDate, s.end_date AS endDate, s.status,
               s.created_at AS createdAt, s.updated_at AS updatedAt
        FROM subscriptions s JOIN plans p ON p.id = s.plan_id WHERE s.id = ?
      `).get(Number(req.params.id)));
        }
        catch (error) {
            return sendDatabaseError(error, res);
        }
    });
    app.delete("/api/subscriptions/:id", (req, res) => {
        const result = db.prepare("DELETE FROM subscriptions WHERE id = ?").run(Number(req.params.id));
        return result.changes
            ? res.status(204).end()
            : res.status(404).json({ error: "Subscription not found." });
    });
    app.use((err, _req, res, _next) => {
        if (err instanceof SyntaxError)
            return res.status(400).json({ error: "Request body contains invalid JSON." });
        console.error("Request failed:", err);
        return res.status(500).json({ error: "An internal server error occurred." });
    });
    return app;
}
