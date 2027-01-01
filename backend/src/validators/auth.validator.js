import { z } from 'zod';

const passwordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .max(72, 'Password cannot exceed 72 characters')
  .regex(/[A-Z]/, 'Password must include at least one uppercase letter')
  .regex(/[a-z]/, 'Password must include at least one lowercase letter')
  .regex(/[0-9]/, 'Password must include at least one number');

export const registerSchema = {
  body: z
    .object({
      fullName: z.string().trim().min(2).max(100),
      email: z.string().trim().email().max(160),
      phone: z
        .string()
        .trim()
        .regex(/^[0-9+\-\s]{7,20}$/, 'Invalid phone number')
        .optional()
        .or(z.literal('')),
      password: passwordSchema,
      confirmPassword: z.string().optional(),
      businessName: z.string().trim().min(2).max(140).optional().or(z.literal('')),
    })
    .strict()
    .refine(
      (data) => data.confirmPassword === undefined || data.password === data.confirmPassword,
      {
        message: 'Passwords do not match',
        path: ['confirmPassword'],
      }
    ),
};

export const staffRegisterSchema = {
  body: z
    .object({
      fullName: z.string().trim().min(2).max(100),
      email: z.string().trim().email().max(160),
      phone: z
        .string()
        .trim()
        .regex(/^[0-9+\-\s]{7,20}$/, 'Valid mobile number is required'),
      businessName: z.string().trim().min(2, 'Business name is required').max(140),
      facilityId: z
        .string()
        .trim()
        .regex(/^[a-fA-F0-9]{24}$/, 'Invalid facility identifier')
        .optional()
        .or(z.literal('')),
      password: passwordSchema,
      confirmPassword: z.string().min(1, 'Please confirm your password'),
    })
    .strict()
    .refine((data) => data.password === data.confirmPassword, {
      message: 'Passwords do not match',
      path: ['confirmPassword'],
    }),
};

export const staffDecisionSchema = {
  body: z
    .object({
      decision: z.enum(['approve', 'reject']),
      facilityId: z
        .string()
        .trim()
        .regex(/^[a-fA-F0-9]{24}$/, 'Invalid facility identifier')
        .optional()
        .or(z.literal('')),
    })
    .strict(),
};

export const verifyOtpSchema = {
  body: z
    .object({
      email: z.string().trim().email(),
      otp: z.string().trim().regex(/^\d{6}$/, 'OTP must be a 6-digit code'),
    })
    .strict(),
};

export const emailOnlySchema = {
  body: z
    .object({
      email: z.string().trim().email(),
    })
    .strict(),
};

export const loginSchema = {
  body: z
    .object({
      email: z.string().trim().email(),
      password: z.string().min(1, 'Password is required').max(72),
    })
    .strict(),
};

export const resetPasswordSchema = {
  body: z
    .object({
      email: z.string().trim().email(),
      otp: z.string().trim().regex(/^\d{6}$/, 'OTP must be a 6-digit code'),
      newPassword: passwordSchema,
    })
    .strict(),
};
