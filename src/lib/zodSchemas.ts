import { z } from "zod";

export const gatewayResponseSchema = z.object({
  code: z.number(),
  msg: z.string().default(""),
  data: z.unknown(),
});

export const strategyGenerateFormSchema = z.object({
  sourceType: z.literal("MANUAL"),
  scene: z.enum(["range", "trend", "channel"]),
  provider: z.string().trim().min(1, "provider 不能为空"),
  description: z.string().trim().min(1, "description 不能为空"),
});

export type StrategyGenerateForm = z.infer<typeof strategyGenerateFormSchema>;
