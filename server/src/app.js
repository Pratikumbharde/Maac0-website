import path from 'node:path';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import compression from 'compression';
import cookieParser from 'cookie-parser';
import env from './config/env.js';
import { loadUser } from './middleware/auth.js';
import { notFound, errorHandler } from './middleware/errorHandler.js';
import authRoutes from './routes/auth.js';
import publicRoutes from './routes/public.js';
import adminRoutes from './routes/admin/index.js';
import mcpRoutes from './routes/mcp.js';
import { seoRouter, spaRouter } from './seo/index.js';

const app = express();
if (env.trustProxy) app.set('trust proxy', 1);
app.disable('x-powered-by');

app.use(
  helmet({
    contentSecurityPolicy: {
      useDefaults: true,
      directives: {
        'img-src': ["'self'", 'data:', 'blob:', 'https:'],
        'media-src': ["'self'", 'https:'],
        'frame-src': ["'self'", 'https:'],
        'script-src': ["'self'"],
        'style-src': ["'self'", "'unsafe-inline'"],
        'connect-src': ["'self'"],
      },
    },
    crossOriginEmbedderPolicy: false,
  }),
);
app.use(compression());
// Only needed when the client is served from a different origin (e.g. vite preview on another host).
app.use(cors({ origin: env.allowedOrigins, credentials: true }));
// Remote MCP for product teams: Bearer key only (no cookies, so no CSRF checks), its own rate limit and body
// size (pictures arrive as base64). Mounted before the cookie and JSON middleware on purpose.
app.use('/api/mcp', mcpRoutes);
app.use(express.json({ limit: '1mb' }));
app.use(cookieParser());
if (!env.isTest) app.use(morgan(env.isProd ? 'combined' : 'dev'));

app.use('/uploads', express.static(path.resolve(env.uploadDir), { maxAge: '30d', immutable: true, fallthrough: false }));

app.get('/api/health', (req, res) => res.json({ status: 'ok' }));
app.use('/api', loadUser);
app.use('/api/auth', authRoutes);
app.use('/api/public', publicRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api', notFound);

app.use(seoRouter());
app.use(spaRouter());

app.use(notFound);
app.use(errorHandler);

export default app;
