import { z } from "zod";
import { CLIENT_PLATFORMS } from "@learnova/constants";
import { email, password } from "./common";

export const loginSchema = z.object({
  email,
  password: z.string().min(1, "Password is required").max(128),
  platform: z.enum(CLIENT_PLATFORMS).optional(),
  deviceName: z.string().trim().max(120).optional(),
});
export type LoginInput = z.infer<typeof loginSchema>;

export const forgotPasswordSchema = z.object({ email });
export type ForgotPasswordInput = z.infer<typeof forgotPasswordSchema>;

export const verificationCode = z.string().trim().regex(/^\d{6}$/, "Enter the 6-digit code");

export const verifyResetCodeSchema = z.object({ email, code: verificationCode });
export type VerifyResetCodeInput = z.infer<typeof verifyResetCodeSchema>;

/** Reset with the emailed link token, or with email + 6-digit code. */
export const resetPasswordSchema = z
  .object({
    token: z.string().trim().min(20).max(200).optional(),
    email: email.optional(),
    code: verificationCode.optional(),
    password,
    confirmPassword: z.string(),
  })
  .refine((v) => v.password === v.confirmPassword, { message: "Passwords do not match", path: ["confirmPassword"] })
  .refine((v) => Boolean(v.token) || (Boolean(v.email) && Boolean(v.code)), {
    message: "The reset link or code is missing",
    path: ["code"],
  });
export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>;

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, "Enter your current password"),
    password,
    confirmPassword: z.string(),
    signOutOtherDevices: z.boolean().default(true),
  })
  .refine((v) => v.password === v.confirmPassword, { message: "Passwords do not match", path: ["confirmPassword"] })
  .refine((v) => v.password !== v.currentPassword, { message: "Choose a new password", path: ["password"] });
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;

export const activateAccountSchema = z
  .object({
    token: z.string().trim().min(20).max(200),
    password,
    confirmPassword: z.string(),
  })
  .refine((v) => v.password === v.confirmPassword, { message: "Passwords do not match", path: ["confirmPassword"] });
export type ActivateAccountInput = z.infer<typeof activateAccountSchema>;

export const verifyEmailSchema = z
  .object({
    token: z.string().trim().min(20).max(200).optional(),
    code: verificationCode.optional(),
  })
  .refine((v) => Boolean(v.token) || Boolean(v.code), { message: "Enter the verification code", path: ["code"] });
export type VerifyEmailInput = z.infer<typeof verifyEmailSchema>;

/** Mobile clients send the refresh token in the body; the web uses a cookie. */
export const refreshSchema = z.object({
  refreshToken: z.string().trim().min(20).max(200).optional(),
});
export type RefreshInput = z.infer<typeof refreshSchema>;
