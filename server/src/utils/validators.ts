import { z, ZodSchema } from "zod";
import { isValidMobile, normalizeContact } from "./phone";
import { RESOURCE_CATEGORIES, RESOURCE_STATUSES } from "../models/Resource";
import { Request, Response, NextFunction } from "express";

/**
 * Express middleware factory that validates req.body against a Zod schema.
 * Returns 400 with field-level errors if validation fails.
 */
export const validateBody = (schema: ZodSchema) => {
  return (req: Request, res: Response, next: NextFunction): void => {
    const result = schema.safeParse(req.body);
    if (!result.success) {
      res.status(400).json({
        success: false,
        message: result.error.issues[0]?.code === 'unrecognized_keys'
          ? 'Unexpected fields. Check the form and try again.'
          : result.error.issues[0]?.message || 'Validation failed',
        errors: result.error.flatten().fieldErrors,
      });
      return;
    }
    req.body = result.data;
    next();
  };
};

/**
 * Plain-text normalization. Output encoding remains required at HTML sinks.
 */
export const sanitizeInputText = (text: string): string => {
  if (!text) return "";
  return text
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, "")
    .replace(/<[^>]+>/g, "")
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F\u200B\u202A-\u202E\u2066-\u2069\uFEFF]/g, "")
    .trim();
};

export const plainText = (min: number, max: number) =>
  z
    .string()
    .max(max * 4)
    .transform(sanitizeInputText)
    .pipe(z.string().min(min).max(max));

export const contactSchema = z
  .string()
  .max(200)
  .transform(normalizeContact)
  .refine(
    (v) => isValidMobile(v) || z.string().email().safeParse(v).success,
    "Enter a valid international phone number starting with + or an email address",
  );

// ─── Auth Validation Schemas ──────────────────────────────────────────────────

export const registerSchema = z
  .strictObject({
    invitation: z.string().regex(/^[A-Za-z0-9_-]{32}$/, "Invalid registration code").optional(),
    name: z
      .string({ error: "Name is required" })
      .trim()
      .min(2, "Name must be at least 2 characters long")
      .max(100, "Name must be at most 100 characters")
      .transform(sanitizeInputText)
      .pipe(z.string().min(2).max(100).regex(/^\p{L}[\p{L}\p{M} .’'\-]*$/u, 'Enter a name using letters, spaces, apostrophes, periods or hyphens')),
    email: z
      .string({ error: "Email is required" })
      .trim()
      .toLowerCase()
      .email("Invalid email address format")
      .max(254),
    password: z
      .string({ error: "Password is required" })
      .min(8, "Password must be at least 8 characters long")
      .refine(v => !/[\u0000-\u001F\u007F]/.test(v), 'Password contains a control character')
      .refine(
        (v) => Buffer.byteLength(v, "utf8") <= 72,
        "Password must be at most 72 UTF-8 bytes",
      ),
  });

export const loginSchema = z.strictObject({
  otp: z.string().regex(/^[0-9]{6}$/, "Enter a six-digit authenticator code").optional(),
  email: z
    .string({ error: "Email is required" })
    .trim()
    .toLowerCase()
    .email("Invalid email address format")
    .max(254),
  password: z
    .string({ error: "Password is required" })
    .min(1, "Password is required")
    .refine(v => !v.includes('\0') && Buffer.byteLength(v, 'utf8') <= 72, 'Invalid password length'),
});

// ─── Incident Validation Schemas ──────────────────────────────────────────────

const INCIDENT_CATEGORIES = [
  "Flood",
  "Earthquake",
  "Fire",
  "Cyclone",
  "Building Collapse",
  "Landslide",
  "Medical",
  "Other",
] as const;

const INCIDENT_SEVERITIES = ["LOW", "MEDIUM", "HIGH", "CRITICAL"] as const;

const INCIDENT_STATUSES = [
  "REPORTED",
  "UNDER_REVIEW",
  "ASSIGNED",
  "IN_PROGRESS",
  "RESOLVED",
  "CLOSED",
] as const;

export const createIncidentSchema = z
  .strictObject({
    title: z
      .string({ error: "Title is required" })
      .trim()
      .min(3, "Title must be at least 3 characters long")
      .max(120, "Title must be at most 120 characters")
      .transform(sanitizeInputText)
      .refine((val) => val.trim().length >= 3, {
        message: "Title cannot consist only of whitespace or special tags",
      }),
    description: z
      .string({ error: "Description is required" })
      .trim()
      .min(10, "Description must be at least 10 characters long")
      .max(2000, "Description must be at most 2000 characters")
      .transform(sanitizeInputText)
      .refine((val) => val.trim().length >= 10, {
        message:
          "Description cannot consist only of whitespace or special tags",
      }),
    category: z.enum(INCIDENT_CATEGORIES, {
      error: () => ({ message: "Invalid incident category" }),
    }),
    severity: z.enum(INCIDENT_SEVERITIES, {
      error: () => ({ message: "Invalid severity level" }),
    }),
    location: z.strictObject({
      latitude: z
        .number({ error: "Latitude is required" })
        .min(-90, "Latitude must be between -90 and 90")
        .max(90, "Latitude must be between -90 and 90"),
      longitude: z
        .number({ error: "Longitude is required" })
        .min(-180, "Longitude must be between -180 and 180")
        .max(180, "Longitude must be between -180 and 180"),
      address: z
        .string()
        .trim()
        .max(300, "Address must be at most 300 characters")
        .transform(sanitizeInputText)
        .optional()
        .or(z.literal("")),
    }),
    images: z
      .array(
        z
          .string()
          .max(2048)
          .url()
          .refine((v) => {
            if (!URL.canParse(v)) return false;
            const u = new URL(v);
            return u.protocol === "https:" && !u.username && !u.password;
          }, "Use an HTTPS image URL without credentials"),
      )
      .max(5)
      .optional(),
  })
  .refine(
    (data) => data.title.toLowerCase() !== data.description.toLowerCase(),
    {
      message: "Title and description cannot be identical",
      path: ["description"],
    },
  );

export const updateIncidentStatusSchema = z.strictObject({
  note: plainText(3, 500),
  status: z.enum(INCIDENT_STATUSES, {
    error: () => ({ message: "Invalid incident status" }),
  }),
});

export const assignVolunteerSchema = z.strictObject({
  volunteerId: z
    .string({ error: "Volunteer ID is required" })
    .regex(/^[a-f\d]{24}$/i, "Invalid volunteer ID"),
});

export const updateAssignmentStatusSchema = z.strictObject({
  status: z.enum(["ASSIGNED", "ACCEPTED", "IN_PROGRESS", "COMPLETED"], {
    error: () => ({ message: "Invalid assignment status" }),
  }),
});

// ─── Volunteer Request Validation Schemas ─────────────────────────────────────

export const createVolunteerRequestSchema = z.strictObject({
  skills: z.array(plainText(2, 80)).max(10).default([]),
  experience: plainText(0, 2000).default(""),
  message: plainText(10, 1000),
  availability: plainText(3, 200),
  phoneNumber: z
    .string()
    .max(30)
    .transform(normalizeContact)
    .refine(isValidMobile, "Enter a valid international phone number starting with +"),
});
export const updateOfferSchema = createVolunteerRequestSchema
  .partial()
  .extend({
    skills: z.array(plainText(2, 80)).max(10).optional(),
    experience: plainText(0, 2000).optional(),
    status: z.literal("WITHDRAWN").optional(),
  })
  .refine((v) => Object.keys(v).length > 0, "Provide an update");

export const reviewVolunteerRequestSchema = z.strictObject({
  status: z.enum(["APPROVED", "REJECTED"], {
    error: () => ({ message: "Status must be APPROVED or REJECTED" }),
  }),
});

// ─── Shelter Validation Schemas ───────────────────────────────────────────────

const SHELTER_STATUSES = ["ACTIVE", "FULL", "INACTIVE"] as const;

const shelterLocationSchema = z.strictObject({
  latitude: z
    .number({ error: "Latitude is required" })
    .min(-90, "Latitude must be between -90 and 90")
    .max(90, "Latitude must be between -90 and 90"),
  longitude: z
    .number({ error: "Longitude is required" })
    .min(-180, "Longitude must be between -180 and 180")
    .max(180, "Longitude must be between -180 and 180"),
  address: z
    .string()
    .trim()
    .max(300, "Address must be at most 300 characters")
    .transform(sanitizeInputText)
    .optional()
    .or(z.literal("")),
});

const validOccupancy = (v: {capacity?:number; currentOccupancy?:number}) =>
  v.capacity === undefined || v.currentOccupancy === undefined || v.currentOccupancy <= v.capacity;
const occupancyError = {path:['currentOccupancy'], message:'Occupancy cannot exceed capacity'};

export const createShelterSchema = z.strictObject({
  name: z
    .string({ error: "Name is required" })
    .trim()
    .min(2, "Name must be at least 2 characters long")
    .max(120, "Name must be at most 120 characters")
    .transform(sanitizeInputText)
    .pipe(z.string().min(2).max(120)),
  location: shelterLocationSchema,
  capacity: z
    .number({ error: "Capacity is required" })
    .int()
    .min(1, "Capacity must be at least 1")
    .max(1000000),
  currentOccupancy: z
    .number()
    .finite()
    .int()
    .min(0)
    .max(1000000)
    .optional()
    .default(0),
  facilities: z.array(plainText(1, 80)).max(20).optional().default([]),
  contactInfo: contactSchema,
  status: z.enum(SHELTER_STATUSES).optional().default("ACTIVE"),
}).refine(validOccupancy, occupancyError);

export const updateShelterSchema = z
  .strictObject({
    name: plainText(2, 120).optional(),
    location: shelterLocationSchema.optional(),
    capacity: z.number().finite().int().min(1).max(1000000).optional(),
    currentOccupancy: z.number().finite().int().min(0).max(1000000).optional(),
    facilities: z.array(plainText(1, 80)).max(20).optional(),
    contactInfo: contactSchema.optional(),
    status: z.enum(SHELTER_STATUSES).optional(),
  })
  .refine(validOccupancy, occupancyError)
  .refine((data) => Object.keys(data).length > 0, {
    message: "At least one field is required for update",
  });

// ─── Shared reusable schemas ──────────────────────────────────────────────────

export const paginationSchema = z.strictObject({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export const objectIdSchema = z
  .string()
  .regex(/^[a-f\d]{24}$/i, "Invalid MongoDB ObjectId");

// Resource quantities use whole units; choose an appropriate unit (bottles, boxes, etc.).
export const createResourceSchema = z.strictObject({
  storageId: objectIdSchema.optional(),
  name: z
    .string()
    .max(480)
    .trim()
    .transform(sanitizeInputText)
    .pipe(
      z
        .string()
        .min(2, "Resource name must contain at least 2 characters")
        .max(120),
    ),
  category: z.enum(RESOURCE_CATEGORIES, {
    error: () => ({ message: "Choose a valid resource category" }),
  }),
  quantity: z.number().finite().int().min(0).max(1000000000),
  unit: plainText(1, 40).default("units"),
  location: z
    .strictObject({
      latitude: z.number().finite().min(-90).max(90).optional(),
      longitude: z.number().finite().min(-180).max(180).optional(),
      address: plainText(0, 300).optional(),
    })
    .refine(
      (v) => (v.latitude === undefined) === (v.longitude === undefined),
      "Select both location coordinates",
    )
    .optional(),
  status: z.enum(RESOURCE_STATUSES).default("AVAILABLE"),
});
export const updateResourceSchema = createResourceSchema
  .omit({ storageId: true })
  .partial()
  .extend({
    reason: z.enum(['Physical count','New delivery','Damage or expiry','Data correction','Return to supplier']).optional(),
    unit: plainText(1, 40).optional(),
    status: z.enum(RESOURCE_STATUSES).optional(),
  })
  .refine(
    (data) => Object.keys(data).length > 0,
    "At least one field is required",
  );
export const allocateResourceSchema = z.strictObject({
  incidentId: objectIdSchema,
  quantity: z.number().finite().int().min(1).max(1000000000),
  notes: plainText(0, 300).optional(),
});
export const releaseResourceSchema = z.strictObject({ incidentId: objectIdSchema });
