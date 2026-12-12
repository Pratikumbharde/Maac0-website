// Vercel "server" service entrypoint (see /vercel.json). Exports an Express app that connects to
// MongoDB on first use (reused across warm invocations) and then delegates to the main app.
// Local development still uses src/server.js.
import express from 'express';
import app from './app.js';
import connectDB from './config/db.js';
import { ensureBaseline } from './seed/bootstrap.js';

let ready;
const init = () =>
  (ready ??= connectDB()
    .then(() => ensureBaseline())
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
