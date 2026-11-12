import { z } from "zod";

export const wageTypeEnum = z.enum(["HOURLY", "SALARY"]);

export type WageType = z.infer<typeof wageTypeEnum>;
