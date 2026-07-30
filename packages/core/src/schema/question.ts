/**
 * 質問テンプレートのスキーマ定義。
 *
 * 質問文・選択肢・条件はすべて templates/questions/*.yaml 側に置き、
 * ソースコードには「形」だけを持つ（設計原則: 質問内容をコードへ埋め込まない）。
 * 参照: docs/architecture-options.md §10
 */
import { z } from "zod";

/** 質問プロファイル。回答負荷を段階的に選べるようにするためのもの（U-04）。 */
export const PROFILES = ["quick", "standard", "full"] as const;
export const ProfileSchema = z.enum(PROFILES);
export type Profile = z.infer<typeof ProfileSchema>;

/** 質問の入力形式。 */
export const QUESTION_TYPES = [
  "text",
  "longtext",
  "select",
  "multiselect",
  "confirm",
  "number",
  "list",
  "repeat",
] as const;
export const QuestionTypeSchema = z.enum(QUESTION_TYPES);
export type QuestionType = z.infer<typeof QuestionTypeSchema>;

/** 選択肢を持つ質問の型。choices / choicesFrom のどちらかが必要になる。 */
const CHOICE_BASED_TYPES: readonly QuestionType[] = ["select", "multiselect"];

export function isChoiceBased(type: QuestionType): boolean {
  return CHOICE_BASED_TYPES.includes(type);
}

// ---------------------------------------------------------------------------
// 条件式
// ---------------------------------------------------------------------------

/**
 * 条件式で使える比較演算子。
 *
 * 【重要】ここに列挙したものが表現力のすべて。任意の式やコードは書けない。
 * eval / new Function を使わないことでコード実行を構造的に排除している（NF-S3）。
 * 表現力が足りない場面が出たら、演算子を1つ足して対応する。
 */
export const CONDITION_OPERATORS = [
  "equals",
  "notEquals",
  "includes",
  "includesAny",
  "isAnswered",
  "isEmpty",
  "gt",
  "gte",
  "lt",
  "lte",
  "minSelected",
] as const;
export type ConditionOperator = (typeof CONDITION_OPERATORS)[number];

const ScalarSchema = z.union([z.string(), z.number(), z.boolean()]);

export const LeafConditionSchema = z
  .object({
    question: z.string().min(1),
    equals: ScalarSchema.optional(),
    notEquals: ScalarSchema.optional(),
    includes: z.string().optional(),
    includesAny: z.array(z.string()).min(1).optional(),
    isAnswered: z.boolean().optional(),
    isEmpty: z.boolean().optional(),
    gt: z.number().optional(),
    gte: z.number().optional(),
    lt: z.number().optional(),
    lte: z.number().optional(),
    minSelected: z.int().nonnegative().optional(),
  })
  .strict()
  .refine(
    (value) => CONDITION_OPERATORS.filter((op) => value[op] !== undefined).length === 1,
    `演算子をちょうど1つ指定してください（使用可能: ${CONDITION_OPERATORS.join(", ")}）`,
  );

export type LeafCondition = z.infer<typeof LeafConditionSchema>;

export type Condition =
  | LeafCondition
  | { allOf: Condition[] }
  | { anyOf: Condition[] }
  | { not: Condition };

export const ConditionSchema: z.ZodType<Condition> = z.lazy(() =>
  z.union([
    LeafConditionSchema,
    z.object({ allOf: z.array(ConditionSchema).min(1) }).strict(),
    z.object({ anyOf: z.array(ConditionSchema).min(1) }).strict(),
    z.object({ not: ConditionSchema }).strict(),
  ]),
);

export function isLeafCondition(condition: Condition): condition is LeafCondition {
  return "question" in condition;
}

/** 条件式が参照している質問 ID をすべて集める。 */
export function collectReferencedQuestionIds(condition: Condition): string[] {
  if (isLeafCondition(condition)) return [condition.question];
  if ("allOf" in condition) return condition.allOf.flatMap(collectReferencedQuestionIds);
  if ("anyOf" in condition) return condition.anyOf.flatMap(collectReferencedQuestionIds);
  return collectReferencedQuestionIds(condition.not);
}

// ---------------------------------------------------------------------------
// 質問
// ---------------------------------------------------------------------------

export const ChoiceSchema = z
  .object({
    value: z.string().min(1),
    label: z.string().min(1),
    description: z.string().optional(),
  })
  .strict();
export type Choice = z.infer<typeof ChoiceSchema>;

export const ValidateRulesSchema = z
  .object({
    minLength: z.int().nonnegative().optional(),
    maxLength: z.int().positive().optional(),
    pattern: z.string().optional(),
    /**
     * pattern に一致しなかったときの説明文。
     * 正規表現をそのまま見せても利用者には分からないため、
     * 「何が正しい形式か」をテンプレート側の言葉で伝えられるようにする。
     */
    patternMessage: z.string().optional(),
    min: z.number().optional(),
    max: z.number().optional(),
  })
  .strict();
export type ValidateRules = z.infer<typeof ValidateRulesSchema>;

/** repeat の子質問で「同じ繰り返し内の他の項目」を選択肢にするための予約語。 */
export const SIBLINGS_REF = "@siblings";

/**
 * 回答として保存される特別な値。
 *
 * 通常の選択肢の値と衝突しないよう二重アンダースコアで囲む。
 * UNDECIDED_ANSWER は「あとで決める」、RECOMMEND_ANSWER は「推奨を出してほしい」。
 * 推奨エンジン（recommend/engine.ts）は RECOMMEND_ANSWER を目印に候補を探す。
 */
export const UNDECIDED_ANSWER = "__undecided__";
export const RECOMMEND_ANSWER = "__recommend__";

const QuestionBaseSchema = z.object({
  id: z.string().min(1),
  type: QuestionTypeSchema,
  label: z.string().min(1),
  help: z.string().optional(),
  example: z.string().optional(),
  required: z.boolean().optional(),
  /** 省略時は full のみ。つまり既定では quick / standard に出さない。 */
  profiles: z.array(ProfileSchema).min(1).optional(),
  /** 回答をプロジェクトデータのどこに格納するか。 */
  mapsTo: z.string().min(1).optional(),
  choices: z.array(ChoiceSchema).min(1).optional(),
  choicesFrom: z.string().min(1).optional(),
  /** 「未定」を選択肢に加える（How カテゴリ向け）。 */
  allowUndecided: z.boolean().optional(),
  /** 「おすすめしてほしい」を選択肢に加える（How カテゴリ向け）。 */
  allowRecommend: z.boolean().optional(),
  /** 省略時は true。「わからない」で保留し、未決事項として記録する。 */
  allowSkip: z.boolean().optional(),
  when: ConditionSchema.optional(),
  validate: ValidateRulesSchema.optional(),
  /** longtext で外部エディタを起動するか。 */
  multiline: z.boolean().optional(),
  /** repeat の 1 件あたりの呼び名（例: 「機能」）。 */
  itemLabel: z.string().min(1).optional(),
  min: z.number().optional(),
  max: z.number().optional(),
});

export type Question = z.infer<typeof QuestionBaseSchema> & {
  /** repeat のときの 1 件あたりのサブ質問。 */
  // exactOptionalPropertyTypes が有効なため、zod の出力に合わせて undefined を明示する。
  fields?: Question[] | undefined;
};

export const QuestionSchema: z.ZodType<Question> = z.lazy(() =>
  QuestionBaseSchema.extend({
    fields: z.array(QuestionSchema).min(1).optional(),
  }).strict(),
);

// ---------------------------------------------------------------------------
// カテゴリ（= 1 YAML ファイル）
// ---------------------------------------------------------------------------

export const CategorySchema = z
  .object({
    id: z.string().min(1),
    /** テンプレート自体の版。将来の移行判断に使う（NF-M5）。 */
    version: z.int().positive(),
    /** 質問を提示する順序。全カテゴリで一意。 */
    order: z.int().positive(),
    title: z.string().min(1),
    description: z.string().optional(),
    questions: z.array(QuestionSchema).min(1),
  })
  .strict();

export type Category = z.infer<typeof CategorySchema>;
