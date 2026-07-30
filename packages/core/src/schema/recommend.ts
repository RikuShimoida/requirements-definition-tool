/**
 * 技術推奨（決定表）のスキーマ。
 *
 * MVP では AI を使わず、ルールベースで候補を出す（U-08）。
 * 決定表は templates/recommend/stack-rules.yaml に置く。
 *
 * 推奨は「値」だけでなく必ず「理由」を持つ。
 * なぜその技術を選んだかを生成ドキュメントに残せるようにするため（課題 C3）。
 */
import { z } from "zod";
import { CheckConditionSchema } from "./check.js";

export const RecommendationEntrySchema = z
  .object({
    value: z.string().min(1),
    /** なぜこれを勧めるのか。生成物にそのまま載る。 */
    reason: z.string().min(1),
    /** 併記する代替案（採用はユーザーが決める）。 */
    alternatives: z.array(z.string().min(1)).optional(),
  })
  .strict();
export type RecommendationEntry = z.infer<typeof RecommendationEntrySchema>;

export const RecommendRuleSchema = z
  .object({
    id: z.string().min(1),
    /** このルールが当てはまる条件。 */
    when: CheckConditionSchema,
    /** 質問 ID → 推奨内容。 */
    recommend: z.record(z.string().min(1), RecommendationEntrySchema),
  })
  .strict();
export type RecommendRule = z.infer<typeof RecommendRuleSchema>;

export const RecommendRuleFileSchema = z
  .object({
    version: z.int().positive(),
    rules: z.array(RecommendRuleSchema).min(1),
  })
  .strict();
export type RecommendRuleFile = z.infer<typeof RecommendRuleFileSchema>;
