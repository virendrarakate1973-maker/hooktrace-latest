import { z } from 'zod';

const optionalTargetUrl = z
  .string()
  .trim()
  .max(2048, 'Target URL must be at most 2048 characters.')
  .refine(
    (val) => {
      if (val === '') return true;
      try {
        const parsed = new URL(val);
        return parsed.protocol === 'http:' || parsed.protocol === 'https:';
      } catch {
        return false;
      }
    },
    { message: 'Target URL must start with http:// or https://' }
  )
  .optional()
  .default('');

export const createBucketSchema = z.object({
  name: z
    .string({ required_error: 'Bucket name is required.' })
    .trim()
    .min(2, 'Bucket name must be at least 2 characters.')
    .max(80, 'Bucket name must be at most 80 characters.'),
  description: z
    .string()
    .trim()
    .max(240, 'Description must be at most 240 characters.')
    .optional()
    .default(''),
  targetUrl: optionalTargetUrl,
  isActive: z.boolean().optional().default(true),
});

export const updateBucketSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, 'Bucket name must be at least 2 characters.')
      .max(80, 'Bucket name must be at most 80 characters.')
      .optional(),
    description: z
      .string()
      .trim()
      .max(240, 'Description must be at most 240 characters.')
      .optional(),
    targetUrl: z
      .string()
      .trim()
      .max(2048, 'Target URL must be at most 2048 characters.')
      .refine(
        (val) => {
          if (val === '') return true;
          try {
            const parsed = new URL(val);
            return parsed.protocol === 'http:' || parsed.protocol === 'https:';
          } catch {
            return false;
          }
        },
        { message: 'Target URL must start with http:// or https://' }
      )
      .optional(),
    isActive: z.boolean().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'Provide at least one field to update.',
  });

export const replayEventSchema = z.object({
  targetUrl: z
    .string()
    .trim()
    .max(2048, 'Target URL must be at most 2048 characters.')
    .optional(),
});

export const sampleEventSchema = z.object({
  preset: z
    .enum(['payment_succeeded', 'github_push', 'contact_form'])
    .optional()
    .default('payment_succeeded'),
});
