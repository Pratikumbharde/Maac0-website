// Vercel serverless entry: the whole Express app (API, sitemap, robots, SEO-injected HTML) runs as one function.
// Static files (JS/CSS/images in client/dist) are served by Vercel's CDN before this function is reached.
import app from '../server/src/app.js';
import connectDB from '../server/src/config/db.js';
import { ensureBaseline } from '../server/src/seed/bootstrap.js';

// Reused across warm invocations of the same function instance.
let ready;
const init = () =>
  (ready ??= connectDB()
    .then(() => ensureBaseline())
    .catch((err) => {
      ready = undefined; // retry on the next request
      throw err;
    }));

export default async function handler(req, res) {
  try {
    await init();
  } catch (err) {
    console.error('Startup failed:', err.message);
    res.statusCode = 503;
    res.setHeader('Content-Type', 'application/json');
    return res.end(JSON.stringify({ message: 'Service temporarily unavailable' }));
  }
  return app(req, res);
}
