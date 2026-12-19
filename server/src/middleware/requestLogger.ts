import morgan from 'morgan';

// Exclude raw URLs, query strings, credentials and request bodies.
export const requestLogger = morgan((tokens, req, res) => {
  const status = Number(tokens.status(req, res));
  return JSON.stringify({
    time: new Date().toISOString(), method: tokens.method(req, res),
    status, durationMs: tokens['response-time'](req,res),
    route: (req as import('express').Request).route?.path || 'unmatched',
    event: [401,403,429].includes(status) ? 'access_denied' : status >= 500 ? 'server_error' : 'request',
  });
});
