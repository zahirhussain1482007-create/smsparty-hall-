import { z } from "zod";
import { ENQUIRY_STATUSES } from "./constants";

/** Normalise to the last 10 digits – mirrors normalise_phone() in SQL. */
export const normalisePhone = (p: string) => p.replace(/\D/g, "").slice(-10);

const phone = z
  .string()
  .trim()
  .refine((v) => normalisePhone(v).length === 10, "Enter a valid 10-digit mobile number");

const optionalText = z
  .string()
  .trim()
  .max(2000)
  .optional()
  .transform((v) => (v ? v : undefined));

export const enquirySchema = z.object({
  full_name: z.string().trim().min(2, "Name is required").max(120),
  phone,
  email: z
    .string()
    .trim()
    .max(200)
    .optional()
    .transform((v) => (v ? v : undefined))
    .pipe(z.string().email("Invalid email").optional()),
  event_type: z.string().trim().min(2, "Select an event type").max(60),
  event_date: z
    .string()
    .optional()
    .transform((v) => (v ? v : undefined))
    .pipe(z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Invalid date").optional()),
  hall_id: z.string().uuid().optional().or(z.literal("").transform(() => undefined)),
  guest_count: z.coerce.number().int().positive().max(100000).optional().or(z.literal("").transform(() => undefined)),
  requirements: optionalText,
  estimated_budget: z.coerce.number().nonnegative().optional().or(z.literal("").transform(() => undefined)),
  assigned_to: z.string().uuid().optional().or(z.literal("").transform(() => undefined)),
  source: z.string().trim().max(30).default("walk_in"),
  notes: optionalText,
});
export type EnquiryInput = z.infer<typeof enquirySchema>;

export const statusSchema = z.enum(ENQUIRY_STATUSES);
