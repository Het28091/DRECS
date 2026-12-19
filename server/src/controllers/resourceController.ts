import { audit } from '../utils/audit';
import { StorageLocation } from '../models/Logistics';
import { Shelter } from '../models/Shelter';
import { canOfferHelp } from '../utils/incidentPolicy';
import { Response } from 'express';
import { Types } from 'mongoose';
import { Resource, IResourceDocument, RESOURCE_CATEGORIES, RESOURCE_STATUSES } from '../models/Resource';
import { Incident } from '../models/Incident';
import { asyncHandler } from '../utils/asyncHandler';
import { createError } from '../middleware/errorHandler';
import { AuthRequest } from '../middleware/authMiddleware';
import { dispatchNotificationToRoles } from '../socket';

export const formatResource = (resource: IResourceDocument) => ({
  id: resource._id.toString(),
  storageId: resource.storageId?.toString(),
  shelterReserved: resource.shelterReserved || 0,
  name: resource.name,
  category: resource.category,
  quantity: resource.quantity,
  availableQuantity: resource.availableQuantity,
  unit: resource.unit,
  location: resource.location ?? null,
  status: resource.status,
  allocations: (resource.allocations ?? []).map((alloc) => {
    const incRef = alloc.incidentId as any;
    const isPopulated = incRef && typeof incRef === 'object' && '_id' in incRef;
    return {
      incidentId: isPopulated ? incRef._id.toString() : String(incRef ?? ''),
      incidentTitle: isPopulated ? incRef.title : undefined,
      quantity: alloc.quantity,
      allocatedAt: alloc.allocatedAt,
      notes: alloc.notes ?? '',
    };
  }),
  createdAt: resource.createdAt,
  updatedAt: resource.updatedAt,
});

/**
 * @desc    Get all resources
 * @route   GET /api/resources
 * @access  Authenticated
 */
export const getAllResources = asyncHandler(async (req: AuthRequest, res: Response) => {
  const filter: Record<string, unknown> = {};

  if (typeof req.query.category === 'string' && req.query.category) {
    filter.category = req.query.category;
  }
  if (typeof req.query.status === 'string' && req.query.status) {
    filter.status = req.query.status;
  }

  const resources = await Resource.find(filter)
    .sort({ name: 1 })
    .populate('allocations.incidentId', 'title category severity status');

  res.status(200).json({
    success: true,
    count: resources.length,
    resources: resources.map(r => ({ ...formatResource(r), ...(!['authority', 'admin'].includes(req.user?.role ?? '') && { allocations: [], location: null, storageId: undefined }) })),
  });
});

/**
 * @desc    Get resource by ID
 * @route   GET /api/resources/:id
 * @access  Authenticated
 */
export const getResourceById = asyncHandler(async (req: AuthRequest, res: Response) => {
  if (!Types.ObjectId.isValid(req.params.id)) {
    throw createError('Invalid resource ID', 400);
  }

  const resource = await Resource.findById(req.params.id)
    .populate('allocations.incidentId', 'title category severity status');

  if (!resource) {
    throw createError('Resource not found', 404);
  }

  res.status(200).json({
    success: true,
    resource: { ...formatResource(resource), ...(!['authority', 'admin'].includes(req.user?.role ?? '') && { allocations: [], location: null, storageId: undefined }) },
  });
});

/**
 * @desc    Create new resource item
 * @route   POST /api/resources
 * @access  Authority / Admin
 */
export const createResource = asyncHandler(async (req: AuthRequest, res: Response) => {
  const { name, category, quantity, unit = 'units', location, status = 'AVAILABLE' } = req.body;

  if (!name || !category || quantity === undefined) {
    throw createError('Name, category, and quantity are required', 400);
  }

  if (!RESOURCE_CATEGORIES.includes(category)) {
    throw createError('Invalid resource category', 400);
  }

  const numQuantity = Number(quantity);
  if (!Number.isFinite(numQuantity) || numQuantity < 0) {
    throw createError('Quantity must be a positive number', 400);
  }

  const create = (storage?: any, session?: any) => Resource.create([{ name, category, quantity: numQuantity, availableQuantity: numQuantity, unit, location: storage ? { latitude: storage.latitude, longitude: storage.longitude, address: storage.address } : location, status, allocations: [], ...(storage && { storageId: storage._id, logisticsLinked: true }) }], session ? { session } : {}).then(rows => rows[0]);
  const resource = req.body.storageId ? await Resource.db.transaction(async session => {
    const storage = await StorageLocation.findById(req.body.storageId).session(session);
    if (!storage) throw createError('Choose an existing storage location', 400);
    if (storage.shelterId) {
      const shelter = await Shelter.findOneAndUpdate({ _id: storage.shelterId, status: { $ne: 'INACTIVE' } }, { $set: { logisticsLinked: true }, $inc: { __v: 1 } }, { session });
      if (!shelter) throw createError('Source shelter is inactive', 409);
    }
    return create(storage, session);
  }) : await create();

  res.status(201).json({
    success: true,
    message: 'Resource created successfully',
    resource: formatResource(resource),
  });
});

/**
 * @desc    Update resource details
 * @route   PATCH /api/resources/:id
 * @access  Authority / Admin
 */
export const updateResource = asyncHandler(async (req: AuthRequest, res: Response) => {
  if (!Types.ObjectId.isValid(req.params.id)) {
    throw createError('Invalid resource ID', 400);
  }

  const resource = await Resource.findById(req.params.id);
  if (!resource) {
    throw createError('Resource not found', 404);
  }

  const previousQuantity = resource.quantity;
  const { name, category, quantity, unit, location, status } = req.body;

  if (resource.logisticsLinked && ((name !== undefined && name !== resource.name) || (category !== undefined && category !== resource.category) || (unit !== undefined && unit !== resource.unit) || location !== undefined)) throw createError('Linked inventory identity and storage cannot be changed; create a separate resource lot', 409);
  if (name !== undefined) resource.name = name;
  if (category !== undefined) {
    if (!RESOURCE_CATEGORIES.includes(category)) {
      throw createError('Invalid resource category', 400);
    }
    resource.category = category;
  }
  if (quantity !== undefined) {
    const newQuantity = Number(quantity);
    if (!Number.isFinite(newQuantity) || newQuantity < 0) {
      throw createError('Quantity must be a non-negative number', 400);
    }
    // Calculate total currently allocated
    const currentlyAllocated = resource.allocations.reduce((sum, a) => sum + a.quantity, resource.shelterReserved || 0);
    if (newQuantity < currentlyAllocated) {
      throw createError(
        `Total quantity cannot be less than currently allocated quantity (${currentlyAllocated})`,
        400,
      );
    }
    resource.quantity = newQuantity;
    resource.availableQuantity = newQuantity - currentlyAllocated;
  }

  if (unit !== undefined) resource.unit = unit;
  if (location !== undefined) resource.location = location;
  if (status !== undefined) {
    if (!RESOURCE_STATUSES.includes(status)) {
      throw createError('Invalid resource status', 400);
    }
    resource.status = status;
  }

  if (previousQuantity !== resource.quantity && !req.body.reason)
    throw createError('Enter a reason for changing stock.', 400);
  await Resource.db.transaction(async session => {
    await resource.save({ session });
    if (previousQuantity !== resource.quantity)
      await audit('stock_adjustment', { actor:req.user!.id, target:String(resource._id),
        before:previousQuantity, after:resource.quantity, reason:req.body.reason }, session);
  });

  res.status(200).json({
    success: true,
    message: 'Resource updated successfully',
    resource: formatResource(resource),
  });
});

/**
 * @desc    Delete a resource
 * @route   DELETE /api/resources/:id
 * @access  Authority / Admin
 */
export const deleteResource = asyncHandler(async (req: AuthRequest, res: Response) => {
  if (!Types.ObjectId.isValid(req.params.id)) {
    throw createError('Invalid resource ID', 400);
  }

  const resource = await Resource.findOneAndDelete({ _id: req.params.id, logisticsLinked: { $ne: true }, 'allocations.0': { $exists: false } });
  if (!resource && await Resource.exists({ _id: req.params.id })) throw createError('Release allocations before deleting. Linked logistics inventory must be retained for audit history.', 409);
  if (!resource) {
    throw createError('Resource not found', 404);
  }

  res.status(200).json({
    success: true,
    message: 'Resource deleted successfully',
  });
});

/**
 * @desc    Allocate resource to an incident
 * @route   POST /api/resources/:id/allocate
 * @access  Authority / Admin
 */
export const allocateResource = asyncHandler(async (req: AuthRequest, res: Response) => {
  if (!Types.ObjectId.isValid(req.params.id)) {
    throw createError('Invalid resource ID', 400);
  }

  const { incidentId, quantity, notes } = req.body;

  if (!Types.ObjectId.isValid(incidentId)) {
    throw createError('Invalid incident ID', 400);
  }

  const allocQty = Number(quantity);
  const { resource, incident } = await Resource.db.transaction(async session => {
    const incident = await Incident.findById(incidentId).session(session);
    if (!incident || !(incident.approvalStatus !== 'REJECTED' && !['RESOLVED','CLOSED'].includes(incident.status))) throw createError('Resources require an active incident', 409);
    const resource = await Resource.findById(req.params.id).session(session);
    if (!resource) throw createError('Resource not found', 404);
    if (resource.status === 'MAINTENANCE') throw createError('Resource is under maintenance', 409);
    if (!Number.isSafeInteger(allocQty) || allocQty <= 0 || allocQty > resource.availableQuantity) throw createError('Insufficient stock or invalid quantity', 409);
    // One allocation per incident/item. Explicit release is required before replacing it.
    if (resource.allocations.some(a => String(a.incidentId) === incidentId)) throw createError('This incident already has an allocation of this item', 409);
    resource.availableQuantity -= allocQty;
    resource.allocations.push({ incidentId: new Types.ObjectId(incidentId), quantity: allocQty, allocatedAt: new Date(), notes: notes || '' });
    await resource.save({ session }); incident.updatedAt = new Date(); await incident.save({ session });
    return { resource, incident };
  });

  // Trigger notification
  await dispatchNotificationToRoles({
    roles: ['authority', 'admin'],
    title: 'Resource Allocated',
    message: `${allocQty} ${resource.unit} of ${resource.name} allocated to incident: ${incident.title}`,
    type: 'RESOURCE_UPDATE',
    link: `/incidents/${incidentId}`,
  });

  await resource.populate('allocations.incidentId', 'title category severity status');

  res.status(200).json({
    success: true,
    message: 'Resource allocated successfully',
    resource: formatResource(resource),
  });
});

/**
 * @desc    Release resource allocation from an incident
 * @route   POST /api/resources/:id/release
 * @access  Authority / Admin
 */
export const releaseResource = asyncHandler(async (req: AuthRequest, res: Response) => {
  if (!Types.ObjectId.isValid(req.params.id)) {
    throw createError('Invalid resource ID', 400);
  }

  const { incidentId } = req.body;

  if (!Types.ObjectId.isValid(incidentId)) {
    throw createError('Invalid incident ID', 400);
  }

  const resource = await Resource.findById(req.params.id);
  if (!resource) {
    throw createError('Resource not found', 404);
  }

  const allocIndex = resource.allocations.findIndex(
    (a) => a.incidentId.toString() === incidentId,
  );

  if (allocIndex === -1) {
    throw createError('No allocation found for this incident', 404);
  }

  const releasedQty = resource.allocations[allocIndex].quantity;
  resource.allocations.splice(allocIndex, 1);
  resource.availableQuantity = Math.min(resource.quantity, resource.availableQuantity + releasedQty);

  await resource.save();

  res.status(200).json({
    success: true,
    message: `Released ${releasedQty} ${resource.unit} back to available stock`,
    resource: formatResource(resource),
  });
});
