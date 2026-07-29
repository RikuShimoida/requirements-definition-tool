/**
 * プロジェクトデータのスキーマ。
 *
 * これは回答の「正」であり、.rdtool/project.json に保存される。
 * 再開・再質問・ドキュメント生成はすべてこの構造を起点にする。
 * 参照: docs/architecture-options.md §9
 */
import { z } from "zod";
import { ProfileSchema } from "./question.js";

/**
 * プロジェクトデータの構造バージョン。
 *
 * 構造を破壊的に変えたら必ず上げる。古い project.json を読んだときに
 * 「このツールでは開けない」と正しく伝えるための番号（NF-M5）。
 */
export const PROJECT_SCHEMA_VERSION = 1;

/** 回答の状態。skipped は「わからない」で保留したもの（未決事項になる）。 */
export const AnswerStatusSchema = z.enum(["answered", "skipped"]);
export type AnswerStatus = z.infer<typeof AnswerStatusSchema>;

/**
 * 回答 1 件の値。
 *
 * スカラー・文字列配列に加え、repeat の「行の配列」を扱う。
 * 行は { フィールドID: スカラー値 } のオブジェクト（例: 機能 1 件分）。
 * skipped の回答は value を持たない。
 */
export const ScalarAnswerSchema = z.union([
  z.string(),
  z.number(),
  z.boolean(),
  z.array(z.string()),
]);
export type ScalarAnswer = z.infer<typeof ScalarAnswerSchema>;

/** repeat の 1 行。サブ質問 ID → 値。 */
export const RepeatRowSchema = z.record(z.string(), ScalarAnswerSchema);
export type RepeatRow = z.infer<typeof RepeatRowSchema>;

export const AnswerValueSchema = z.union([ScalarAnswerSchema, z.array(RepeatRowSchema)]);
export type AnswerValue = z.infer<typeof AnswerValueSchema>;

export const AnswerRecordSchema = z
  .object({
    status: AnswerStatusSchema,
    /** status が answered のときのみ存在する。 */
    value: AnswerValueSchema.optional(),
    answeredAt: z.iso.datetime(),
  })
  .strict()
  .refine(
    (record) => (record.status === "answered" ? record.value !== undefined : true),
    "answered の回答には value が必要です",
  );
export type AnswerRecord = z.infer<typeof AnswerRecordSchema>;

/** 「わからない」で保留された項目。生成物の「未決事項」に載る。 */
export const OpenIssueSchema = z
  .object({
    questionId: z.string().min(1),
    category: z.string().min(1),
    question: z.string().min(1),
    reason: z.string().min(1),
  })
  .strict();
export type OpenIssue = z.infer<typeof OpenIssueSchema>;

/**
 * その回答がどう決まったか。
 *
 * 生成ドキュメントに「なぜこの技術を選んだか」を残すために持つ（課題 C3）。
 * user 以外は、あとから見直すべき箇所として区別できる。
 */
export const DECISION_SOURCES = ["user", "recommended", "undecided"] as const;
export const DecisionSourceSchema = z.enum(DECISION_SOURCES);
export type DecisionSource = z.infer<typeof DecisionSourceSchema>;

export const DecisionSchema = z
  .object({
    source: DecisionSourceSchema,
    /** recommended のときの推奨理由。 */
    reason: z.string().optional(),
    alternatives: z.array(z.string()).optional(),
  })
  .strict();
export type Decision = z.infer<typeof DecisionSchema>;

export const PROJECT_STATUSES = ["draft", "answered", "generated"] as const;
export const ProjectStatusSchema = z.enum(PROJECT_STATUSES);
export type ProjectStatus = z.infer<typeof ProjectStatusSchema>;

export const ProjectMetaSchema = z
  .object({
    name: z.string().min(1),
    /** ディレクトリ名・リポジトリ名の素になる識別子。 */
    slug: z.string().min(1),
    profile: ProfileSchema,
    status: ProjectStatusSchema,
    createdAt: z.iso.datetime(),
    updatedAt: z.iso.datetime(),
  })
  .strict();
export type ProjectMeta = z.infer<typeof ProjectMetaSchema>;

export const ProjectDataSchema = z
  .object({
    schemaVersion: z.int().positive(),
    meta: ProjectMetaSchema,
    /** 質問 ID → 回答。 */
    answers: z.record(z.string(), AnswerRecordSchema),
    openIssues: z.array(OpenIssueSchema),
    /**
     * 最後にセッションを行ったときに存在した質問 ID の一覧。
     * 再開時にテンプレートの追加・削除を検出するために使う（3-6）。
     * 古い project.json には無いので任意。
     */
    knownQuestionIds: z.array(z.string()).optional(),
    /** 質問 ID → その回答がどう決まったか。記録が無ければ user 扱い。 */
    decisions: z.record(z.string(), DecisionSchema).optional(),
    /**
     * 最後に生成したファイルのハッシュ（相対パス → ハッシュ）。
     * 再生成時に「手編集された形跡があるか」を判定するために使う（7-4）。
     */
    generatedHashes: z.record(z.string(), z.string()).optional(),
  })
  .strict();
export type ProjectData = z.infer<typeof ProjectDataSchema>;
