"use server";

import { z } from "zod";

const indianMobileSchema = z.string().trim().regex(/^\+?[\d\s().-]+$/, "Enter a valid mobile number.").transform((value) => {
  const digits = value.replace(/\D/g, "");
  if (digits.length === 12 && digits.startsWith("91")) return digits.slice(2);
  if (digits.length === 11 && digits.startsWith("0")) return digits.slice(1);
  return digits;
}).pipe(z.string().regex(/^[6-9]\d{9}$/, "Enter a valid 10-digit Indian mobile number."));

const customerDetailsSchema = z.object({
  name: z.string().trim().min(2, "Enter your full name.").max(100, "Name must be 100 characters or fewer."),
  phone: indianMobileSchema,
  whatsapp: indianMobileSchema,
  email: z.string().trim().email("Enter a valid email address.").max(254, "Email address is too long.").transform((value) => value.toLowerCase()),
}).strict();

export type CustomerDetailsField = "name" | "phone" | "whatsapp" | "email";
export type CustomerDetailsValidation = {
  valid: boolean;
  error: string;
  fieldErrors: Partial<Record<CustomerDetailsField, string>>;
};

export async function validateCustomerDetails(formData: FormData): Promise<CustomerDetailsValidation> {
  const phone = formData.get("phone");
  const sameWhatsapp = formData.get("whatsappSameAsPhone") === "on";
  const parsed = customerDetailsSchema.safeParse({
    name: formData.get("name"),
    phone,
    whatsapp: sameWhatsapp ? phone : formData.get("whatsapp"),
    email: formData.get("email"),
  });

  if (parsed.success) return { valid: true, error: "", fieldErrors: {} };

  const fieldErrors: CustomerDetailsValidation["fieldErrors"] = {};
  for (const issue of parsed.error.issues) {
    const field = issue.path[0];
    if (field === "name" || field === "phone" || field === "whatsapp" || field === "email") {
      fieldErrors[field] ??= issue.message;
    }
  }
  return { valid: false, error: "Check your contact details and try again.", fieldErrors };
}
