/**
 * 検証ルール（不足・矛盾の検出）のスキーマ。
 *
 * ルールは templates/checks/rules.yaml に置き、コードには「形」だけを持つ。
 * 条件は質問の when と同じく宣言的で、eval は使わない（NF-S3）。
 *
 * 質問への参照と、repeat のコレクション（機能・画面・エンティティ）への
 * 集計的な述語を組み合わせられるようにしている。
 * コレクションは repeat 質問の ID で指す（例: functional.features）。
 */
import { z } from "zod";
import { LeafConditionSchema } from "./question.js";

export const SEVERITIES = ["error", "warn", "info"] as const;
export const SeveritySchema = z.enum(SEVERITIES);
export type Severity = z.infer<typeof SeveritySchema>;

const ScalarSchema = z.union([z.string(), z.number(), z.boolean()]);

/** コレクションの件数を数えて比較する。field/equals を付けると条件に合う行だけ数える。 */
const CountWhereSchema = z
  .object({
    collection: z.string().min(1),
    field: z.string().min(1).optional(),
    equals: ScalarSchema.optional(),
    eq: z.number().optional(),
    lt: z.number().optional(),
    lte: z.number().optional(),
    gt: z.number().optional(),
    gte: z.number().optional(),
  })
  .strict()
  .refine(
    (v) => [v.eq, v.lt, v.lte, v.gt, v.gte].filter((x) => x !== undefined).length === 1,
    "件数の比較（eq / lt / lte / gt / gte）をちょうど1つ指定してください",
  );

/** 指定の条件をすべて満たす行が存在するか。 */
const ExistsWhereSchema = z
  .object({
    collection: z.string().min(1),
    allOf: z.array(z.object({ field: z.string().min(1), equals: ScalarSchema }).strict()).min(1),
  })
  .strict();

/**
 * 依存関係の矛盾を検出する。
 *
 * flag が true の行が、flag が false の行に依存していたら真。
 * 例: MVP 対象の機能が、MVP 対象外の機能に依存している。
 */
const DependencyViolationSchema = z
  .object({
    collection: z.string().min(1),
    /** 真偽値のフィールド名（例: isMvp）。 */
    flag: z.string().min(1),
    /** 依存先のキー配列を持つフィールド名（例: dependsOn）。 */
    deps: z.string().min(1),
    /** 行を識別するフィールド名。既定は name。 */
    keyField: z.string().min(1).optional(),
  })
  .strict();

export type CheckCondition =
  | z.infer<typeof LeafConditionSchema>
  | { countWhere: z.infer<typeof CountWhereSchema> }
  | { existsWhere: z.infer<typeof ExistsWhereSchema> }
  | { dependencyViolation: z.infer<typeof DependencyViolationSchema> }
  | { allOf: CheckCondition[] }
  | { anyOf: CheckCondition[] }
  | { not: CheckCondition };

export const CheckConditionSchema: z.ZodType<CheckCondition> = z.lazy(() =>
  z.union([
    LeafConditionSchema,
    z.object({ countWhere: CountWhereSchema }).strict(),
    z.object({ existsWhere: ExistsWhereSchema }).strict(),
    z.object({ dependencyViolation: DependencyViolationSchema }).strict(),
    z.object({ allOf: z.array(CheckConditionSchema).min(1) }).strict(),
    z.object({ anyOf: z.array(CheckConditionSchema).min(1) }).strict(),
    z.object({ not: CheckConditionSchema }).strict(),
  ]),
);

export const CheckRuleSchema = z
  .object({
    id: z.string().min(1),
    severity: SeveritySchema,
    /** 何が問題かを利用者の言葉で。 */
    message: z.string().min(1),
    /** どう直せばよいかの助言。 */
    hint: z.string().optional(),
    /** この指摘に関係する質問 ID。修正へ誘導するために使う。 */
    relatedQuestions: z.array(z.string().min(1)).optional(),
    /** 真になったら「問題あり」として指摘する条件。 */
    when: CheckConditionSchema,
  })
  .strict();
export type CheckRule = z.infer<typeof CheckRuleSchema>;

export const CheckRuleFileSchema = z
  .object({
    version: z.int().positive(),
    rules: z.array(CheckRuleSchema).min(1),
  })
  .strict();
export type CheckRuleFile = z.infer<typeof CheckRuleFileSchema>;
