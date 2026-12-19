import { RequestHandler } from 'express';
// Query values are filters, never MongoDB expressions or arbitrary regex programs.
export const queryGuard: RequestHandler = (req, res, next) => {
  if (Object.keys(req.query).length > 16) {
    res.status(400).json({ message:'Too many filters.' }); return;
  }
  for (const [key, value] of Object.entries(req.query)) {
    if (!/^[a-zA-Z][a-zA-Z0-9]*$/.test(key) || typeof value !== 'string' || value.length > 300 || /[\u0000-\u001f\u007f\u202a-\u202e]/.test(value)) {
      res.status(400).json({ success: false, message: 'Query filters must be short, single text values' }); return;
    }
    if (['page','limit'].includes(key) && (!/^[1-9]\d{0,4}$/.test(value) || (key === 'limit' && Number(value) > 100))) {
      res.status(400).json({message:'Invalid pagination.'}); return;
    }
    if (key === 'isActive' && !['true','false'].includes(value)) { res.status(400).json({ success: false, message: 'isActive must be true or false' }); return; }
  }
  next();
};
