"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const app_js_1 = require("./app.js");
const db_js_1 = require("./db.js");
const port = Number(process.env.PORT ?? 3000);
const db = (0, db_js_1.openDatabase)();
const app = (0, app_js_1.createApp)(db);
const server = app.listen(port, () => {
    console.log(`Subscription API listening on http://localhost:${port}`);
});
function shutdown() {
    server.close(() => {
        db.close();
        process.exit(0);
    });
}
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
