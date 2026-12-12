import env from './config/env.js';
import app from './app.js';
import connectDB from './config/db.js';
import { ensureBaseline } from './seed/bootstrap.js';

connectDB()
  .then(async () => {
    await ensureBaseline(); // roles + Super Admin from env, idempotent
    app.listen(env.port, () => console.log(`Server running on http://localhost:${env.port}`));
  })
  .catch((err) => {
    console.error('Startup failed:', err.message);
    process.exit(1);
  });
