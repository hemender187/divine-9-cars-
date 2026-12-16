import { z } from 'zod';
import { FUELS, TRANSMISSIONS } from './constants';

// Mirrors the CHECK constraints in supabase/migrations/0001_schema.sql — the database
// enforces the same rules, so a bypassed client still cannot store bad data.

export const phoneSchema = z
  .string()
  .trim()
  .transform((v) => v.replace(/[\s-]/g, ''))
  .refine((v) => /^(\+91)?[6-9]\d{9}$/.test(v), 'Enter a valid 10-digit Indian mobile number');

export const emailSchema = z.string().trim().email('Enter a valid email address').max(254);
export const nameSchema = z.string().trim().min(2, 'Enter your name').max(120);

const currentYear = new Date().getFullYear();

export const carBasicsSchema = z.object({
  make: z.string().min(2, 'Choose a manufacturer'),
  model: z.string().min(1, 'Choose a model'),
  variant: z.string().trim().max(80).optional().default(''),
  year: z.coerce.number().int().min(1980, 'Year looks too old').max(currentYear + 1, 'Year cannot be in the future'),
  body_type: z.enum(['hatchback', 'sedan', 'suv', 'muv', 'luxury', 'ev'], { message: 'Choose a body type' }),
});

export const carDetailsSchema = z.object({
  registration_city: z.string().min(2, 'Choose the registration city'),
  registration_year: z.coerce.number().int().min(1980).max(currentYear + 1).optional(),
  registration_number: z
    .string()
    .trim()
    .toUpperCase()
    .transform((v) => v.replace(/[\s-]/g, ''))
    .refine((v) => v === '' || /^[A-Z]{2}[0-9]{1,2}[A-Z]{0,3}[0-9]{4}$/.test(v), 'Format like KA01AB1234')
    .optional()
    .default(''),
  km: z.coerce.number().int().min(0, 'Kilometres cannot be negative').max(1_500_000, 'Kilometres look too high'),
  fuel: z.enum(FUELS, { message: 'Choose a fuel type' }),
  transmission: z.enum(TRANSMISSIONS, { message: 'Choose a transmission' }),
  ownership: z.coerce.number().int().min(1).max(5),
});

export const carPriceSchema = z.object({
  price: z.coerce.number().int().min(10_000, 'Minimum price is ₹10,000').max(500_000_000, 'Price looks too high'),
  description: z.string().trim().min(30, 'Write at least 30 characters so buyers know the car').max(4000),
});

export const sellerSchema = z.object({
  seller_name: nameSchema,
  seller_phone: phoneSchema,
  seller_email: emailSchema,
  city: z.string().min(2, 'Choose your city'),
});

export const enquirySchema = z.object({
  name: nameSchema,
  phone: phoneSchema,
  email: z.union([emailSchema, z.literal('')]).optional(),
  message: z.string().trim().max(2000).optional().default(''),
});

export const financeEnquirySchema = z.object({
  name: nameSchema,
  phone: phoneSchema,
  email: emailSchema,
  city: z.string().min(2, 'Choose your city'),
  loan_amount: z.coerce.number().int().min(50_000, 'Minimum ₹50,000').max(100_000_000),
});

export const signUpSchema = z
  .object({
    full_name: nameSchema,
    email: emailSchema,
    password: z
      .string()
      .min(8, 'Use at least 8 characters')
      .regex(/[A-Za-z]/, 'Include a letter')
      .regex(/[0-9]/, 'Include a number'),
    confirm: z.string(),
  })
  .refine((d) => d.password === d.confirm, { path: ['confirm'], message: 'Passwords do not match' });

export const partSchema = z.object({
  category_slug: z.string().min(2, 'Choose a category'),
  name: z.string().trim().min(2).max(140),
  brand: z.string().trim().max(60).optional().default(''),
  compatible_with: z.string().trim().max(200).optional().default(''),
  description: z.string().trim().max(3000).optional().default(''),
  price: z.coerce.number().int().min(1, 'Enter a price').max(10_000_000),
  stock_status: z.enum(['in_stock', 'low_stock', 'out_of_stock', 'on_request']),
});

/** Turn a ZodError into { field: message } for forms. */
export function fieldErrors(err: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of err.issues) {
    const key = issue.path.join('.') || '_form';
    if (!out[key]) out[key] = issue.message;
  }
  return out;
}

/** Normalise an Indian mobile to +91XXXXXXXXXX (E.164) for Supabase phone auth. */
export function toE164(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  return digits.length === 10 ? `+91${digits}` : `+${digits}`;
}
