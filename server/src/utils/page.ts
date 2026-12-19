import type { Request } from 'express';
import { createError } from '../middleware/errorHandler';

export function page(req: Request) {
  const { before, limit } = req.query;
  if (before !== undefined && !/^[0-9a-f]{24}$/i.test(String(before)))
    throw createError('Invalid page cursor', 400);
  const size = Number(limit || 100);
  if (!Number.isInteger(size) || size < 1 || size > 100) throw createError('Invalid page size', 400);
  return {
    filter: before ? { _id: { $lt: String(before) } } : {},
    size,
    cursor(rows: { _id: unknown }[]) {
      if (rows.length <= size) return null;
      rows.pop();
      return String(rows[size - 1]._id);
    },
  };
}
