import { z } from "zod";

export const dailyReflectionSchema = z.object({
  mood: z.number().int().min(1).max(7),
  satisfied: z.boolean(),
  note: z.string().trim().max(1000).default(""),
});
export type DailyReflectionInput = z.infer<typeof dailyReflectionSchema>;
export type DailyOutcome = {
  tasksDone: number;
  tasksTotal: number;
  habitsDone: number;
  habitsTotal: number;
};
