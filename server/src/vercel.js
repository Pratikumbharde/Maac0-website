// Vercel "server" service entrypoint (see /vercel.json). Exports an Express app that connects to
// MongoDB on first use (reused across warm invocations) and then delegates to the main app.
// Local development still uses src/server.js.
import express from 'express';
import app from './app.js';
import connectDB from './config/db.js';
import { ensureBaseline } from './seed/bootstrap.js';

// Requests only wait for the database connection. The baseline check (roles, built-in pages, first
// Super Admin) runs in the background so a cold start doesn't make the first visitor wait for it;
// everything it creates already exists on any site that has run once.
let ready;
const init = () =>
  (ready ??= connectDB()
    .then(() => {
      ensureBaseline().catch((err) => console.error('Baseline check failed:', err.message));
    })
    .catch((err) => {
      ready = undefined; // retry on the next request
      throw err;
    }));

const handler = express();
handler.use(async (req, res, next) => {
  try {
    await init();
    next();
  } catch (err) {
    console.error('Startup failed:', err.message);
    res.status(503).json({ message: 'Service temporarily unavailable' });
  }
});
handler.use(app);

export default handler;
