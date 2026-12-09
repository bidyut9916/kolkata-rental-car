import { z } from "zod";

export const ADMIN_ROLES = ["owner", "developer"] as const;
export const adminRoleSchema = z.enum(ADMIN_ROLES);
export type AdminRole = z.infer<typeof adminRoleSchema>;
