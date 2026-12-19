import { audit, startDelivery } from './utils/audit';
import { prepareAccounts } from './config/demo';
import helmet from 'helmet';
import { rateLimit } from 'express-rate-limit';
import express from 'express';
import http from 'http';
import cors from 'cors';
import { env } from './config/env';
import { connectDB } from './config/db';
import { requestLogger } from './middleware/requestLogger';
import { errorHandler } from './middleware/errorHandler';
import { initSocket, getIO } from './socket';
import { apiRoutes } from './routes';

const app = express();
const httpServer = http.createServer(app);

// ─── Socket.IO ────────────────────────────────────────────────────────────────
initSocket(httpServer);

// ─── Core Middleware ──────────────────────────────────────────────────────────
app.disable('x-powered-by');
// The API listens only on loopback. The same-host TLS proxy must overwrite
// forwarded headers and supply the actual client IP as its last address.
if (env.NODE_ENV === 'production') {
  app.set('trust proxy', 'loopback');
  app.use((req, res, next) => {
    if (!req.secure) { res.status(403).json({message:'HTTPS is required.'}); return; }
    next();
  });
}
app.use(helmet({strictTransportSecurity: env.NODE_ENV === 'production' ? {} : false}));
app.use(requestLogger);
if (env.NODE_ENV === 'production') {
  app.use((req: import('./middleware/authMiddleware').AuthRequest, res, next) => {
    res.on('finish', () => {
      const status = res.statusCode;
      const denied = [401,403,429].includes(status);
      const write = ['POST','PATCH','PUT','DELETE'].includes(req.method);
      if (denied || status >= 500 || write) {
        const route = req.route?.path || 'unknown';
        const event = denied ? 'access_denied' : status >= 500 ? 'server_error' : 'write';
        void audit(event, { status, actor: req.user?.id, action: req.method + ' ' + route })
          .catch(() => console.error('Security event persistence failed'));
      }
    });
    next();
  });
}
app.use('/api', (_req, res, next) => { res.setHeader('Cache-Control','no-store'); next(); });
app.use(
  cors({
    origin: env.CLIENT_URL,
    credentials: true,
    methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
  }),
);
app.use('/api', rateLimit({windowMs:60000, limit:360, standardHeaders:true, legacyHeaders:false,
  message:{message:'Too many requests. Please try again shortly.'}}));
app.use(['/api/auth/register','/api/auth/login'], rateLimit({
  windowMs:900000, limit:15, skipSuccessfulRequests:true, standardHeaders:true, legacyHeaders:false,
  message:{message:'Too many unsuccessful attempts. Please wait 15 minutes.'},
}));
app.use('/api/auth/register', rateLimit({windowMs:3600000,limit:10, message:{message:'Registration limit reached.'}}));
app.use(express.json({ limit: '64kb', inflate: false }));
httpServer.requestTimeout = 30000;
httpServer.headersTimeout = 15000;

// ─── Health Check ─────────────────────────────────────────────────────────────
app.get('/health', (_req, res) => {
  res.json({
    status: 'ok',
    service: 'DRECS API',
    timestamp: new Date().toISOString(),

  });
});

// ─── API Routes ───────────────────────────────────────────────────────────────
app.use('/api', (req, res, next) => {
  res.on('finish', () => {
    if (!['/chatbot','/map/facilities','/locations/search'].includes(req.originalUrl.split('?')[0].slice(4)) && (req as import('./middleware/authMiddleware').AuthRequest).user && ['POST', 'PATCH', 'PUT', 'DELETE'].includes(req.method) && res.statusCode < 400) {
      // Invalidation only: each client re-fetches through its authorized API.
      getIO()?.to('authenticated').emit('data_changed');
    }
  });
  next();
}, apiRoutes);

// ─── 404 Handler ─────────────────────────────────────────────────────────────
app.use((_req, res) => {
  res.status(404).json({ success: false, message: 'Route not found' });
});

// ─── Global Error Handler ─────────────────────────────────────────────────────
app.use(errorHandler);

// ─── Start Server ─────────────────────────────────────────────────────────────
const start = async (): Promise<void> => {
  await connectDB();
  await prepareAccounts();
  startDelivery();

  const host = '127.0.0.1';
  httpServer.listen(Number(env.PORT), host, () => {
    console.log(`🚀 DRECS server running on http://localhost:${env.PORT}`);
    console.log(`📌 Environment: ${env.NODE_ENV}`);
    console.log(`🔗 Allowed origin: ${env.CLIENT_URL}`);
  });
};

// ─── Graceful Shutdown ────────────────────────────────────────────────────────
process.on('SIGTERM', () => {
  console.log('SIGTERM received — shutting down gracefully');
  httpServer.close(() => process.exit(0));
});

start().catch((err) => {
  console.error('Startup failed. Check configuration and agency database binding.');
  process.exit(1);
});
