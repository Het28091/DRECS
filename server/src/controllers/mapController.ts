import { page } from '../utils/page';
import { publicArea, publicTitle } from '../utils/publicIncident';
import { Response } from 'express';
import { Incident } from '../models/Incident';
import { asyncHandler } from '../utils/asyncHandler';
import { AuthRequest } from '../middleware/authMiddleware';

/**
 * @desc    Lightweight incident list for map markers
 * @route   GET /api/map/incidents
 * @access  Authenticated
 */
export const getMapIncidents = asyncHandler(async (_req: AuthRequest, res: Response) => {
  const management = ['authority', 'admin'].includes(_req.user?.role ?? '');
  const pagination = page(_req);
  const incidents = await Incident.find({ ...pagination.filter, ...(!management && { approvalStatus: 'APPROVED' }) })
    .select('title category severity status location')
    .sort({ _id: -1 }).limit(pagination.size + 1)
    .lean();

  res.status(200).json({
    success: true,
    nextCursor: pagination.cursor(incidents),
    count: incidents.length,
    incidents: incidents.map((incident) => ({
      id: incident._id.toString(),
      title: management ? incident.title : publicTitle(incident.category),
      category: incident.category,
      severity: incident.severity,
      status: incident.status,
      location: !management ? publicArea(incident.location, incident.category) : {
        latitude: incident.location.latitude,
        longitude: incident.location.longitude,
        address: incident.location.address,
      },
    })),
  });
});
