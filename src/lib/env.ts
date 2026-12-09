import "server-only";
import { serverEnvSchema } from "./env-schema";

export const env = serverEnvSchema.parse(process.env);
