import { z } from "zod";
export const connectionString = z
  .string()
  .url()
  .refine(
    (value) => /^postgres(?:ql)?:\/\//.test(value),
    "Se requiere una conexión PostgreSQL.",
  );
