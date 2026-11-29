import { z } from "zod";

export const meetingLinkSchema = z
  .string()
  .trim()
  .min(1, "Please add the meeting link.")
  .max(1000, "The meeting link is too long.")
  .refine((v) => {
    try {
      const u = new URL(v);
      return u.protocol === "https:" && u.hostname.includes(".");
    } catch {
      return false;
    }
  }, "Please enter a valid https:// meeting link (Teams, Google Meet, Zoom…).");

export const bookingSchema = z.object({
  slotId: z.string().uuid("Please choose a time."),
  name: z.string().trim().min(2, "Please enter your name.").max(120),
  email: z.string().trim().toLowerCase().email("Please enter a valid email address.").max(200),
  meetingLink: meetingLinkSchema,
  message: z.string().trim().max(1000).optional().nullable(),
  website: z.string().optional(), // honeypot – must stay empty
});

export const dayRegex = /^\d{4}-\d{2}-\d{2}$/;
export const timeRegex = /^([01]\d|2[0-3]):[0-5]\d$/;
