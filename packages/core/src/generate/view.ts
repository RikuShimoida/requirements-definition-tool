/**
 * 回答 → ドキュメント用ビューモデルの構築。
 *
 * テンプレートが扱いやすい形に整える層。ここで
 *   ・mapsTo に従って回答を入れ子の構造へ移す
 *   ・選択肢の「値」を「ラベル」に直す（web → Webアプリ）
 *   ・未回答を「（未回答）」という決まった文字列にする（6-7）
 * を吸収し、テンプレート側に判断を持ち込まない。
 */
import type {
  Decision,
  OpenIssue,
  ProjectData,
  RepeatRow,
  ScalarAnswer,
} from "../schema/project.js";
import {
  type Question,
  type QuestionCatalogLike,
  RECOMMEND_ANSWER,
  UNDECIDED_ANSWER,
} from "./types.js";

/** 未回答・未定を表す決まった文字列。生成物全体でこれに統一する。 */
export const UNANSWERED = "（未回答）";
export const UNDECIDED = "（未定）";

export interface FeatureView {
  readonly id: string;
  readonly name: string;
  readonly purpose: string;
  readonly actors: readonly string[];
  readonly input: string;
  readonly process: string;
  readonly output: string;
  readonly happyPath: string;
  readonly errorCases: readonly string[];
  readonly priority: string;
  readonly priorityLabel: string;
  readonly isMvp: boolean;
  readonly dependsOn: readonly string[];
  readonly acceptance: readonly string[];
}

export interface ScreenView {
  readonly id: string;
  readonly name: string;
  readonly purpose: string;
  readonly components: readonly string[];
  readonly isAdmin: boolean;
  readonly transitionsTo: readonly string[];
}

export interface EntityView {
  readonly name: string;
  readonly description: string;
  readonly attributes: readonly string[];
  readonly relations: readonly string[];
  readonly hasHistory: boolean;
  readonly softDelete: boolean;
  readonly containsPii: boolean;
}

/** 技術選定 1 項目分。理由つきで出力するために使う（6-9）。 */
export interface TechChoiceView {
  readonly questionId: string;
  readonly label: string;
  readonly value: string;
  readonly source: Decision["source"];
  readonly sourceLabel: string;
  readonly reason: string;
  readonly alternatives: readonly string[];
}

export interface DocView {
  readonly meta: {
    readonly name: string;
    readonly slug: string;
    readonly profile: string;
    readonly generatedAt: string;
    readonly toolVersion: string;
  };
  /** 1 つの値をテキストで取り出す。未回答なら「（未回答）」。 */
  readonly text: (mapsToPath: string) => string;
  /** 配列の値を取り出す。未回答なら空配列。 */
  readonly items: (mapsToPath: string) => readonly string[];
  /** 回答があるか（未回答・未定でない）。 */
  readonly has: (mapsToPath: string) => boolean;
  readonly features: readonly FeatureView[];
  readonly mvpFeatures: readonly FeatureView[];
  readonly screens: readonly ScreenView[];
  readonly entities: readonly EntityView[];
  readonly techChoices: readonly TechChoiceView[];
  readonly openIssues: readonly OpenIssue[];
}

const PRIORITY_LABELS: Record<string, string> = {
  P0: "高（必須）",
  P1: "中",
  P2: "低（将来）",
};

const SOURCE_LABELS: Record<Decision["source"], string> = {
  user: "ユーザー指定",
  recommended: "ツールの推奨",
  undecided: "未定",
};

/**
 * 技術スタックとして出す質問と、その「領域名」。
 *
 * 表の見出しに質問文（「希望する…ですか？」）をそのまま出すと不格好なので、
 * 短い領域名を添える。ここは固定の対応表として持つ。
 */
const TECH_QUESTIONS: ReadonlyArray<{ id: string; domain: string }> = [
  { id: "how.language", domain: "言語" },
  { id: "how.frontend", domain: "フロントエンド" },
  { id: "how.backend", domain: "バックエンド" },
  { id: "how.database", domain: "データベース" },
  { id: "how.auth", domain: "認証" },
  { id: "how.infra", domain: "インフラ" },
  { id: "how.deployTarget", domain: "デプロイ先" },
  { id: "how.testing", domain: "テスト" },
  { id: "how.cicd", domain: "CI/CD" },
  { id: "how.opsTeam", domain: "運用体制" },
  { id: "how.budget", domain: "予算" },
];

function toStringArray(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((v): v is string => typeof v === "string") : [];
}

function rowString(row: RepeatRow, key: string): string {
  const value = row[key];
  if (typeof value === "string") return value;
  if (typeof value === "number") return String(value);
  if (typeof value === "boolean") return value ? "はい" : "いいえ";
  return "";
}

function rowBool(row: RepeatRow, key: string): boolean {
  return row[key] === true;
}

function rowList(row: RepeatRow, key: string): string[] {
  return toStringArray(row[key]);
}

/** 選択肢の値をラベルに直す。該当が無ければ値をそのまま返す。 */
function labelForChoice(question: Question | undefined, value: string): string {
  if (value === UNDECIDED_ANSWER) return UNDECIDED;
  if (value === RECOMMEND_ANSWER) return UNDECIDED;
  const choice = question?.choices?.find((c) => c.value === value);
  return choice?.label ?? value;
}

function formatScalar(question: Question | undefined, value: ScalarAnswer): string {
  if (typeof value === "boolean") return value ? "はい" : "いいえ";
  if (typeof value === "number") return String(value);
  if (Array.isArray(value)) {
    const labels = value.map((v) => labelForChoice(question, v));
    return labels.length > 0 ? labels.join("、") : UNANSWERED;
  }
  return labelForChoice(question, value);
}

/**
 * ドキュメント用のビューを組み立てる。
 * catalog は質問のラベル・選択肢を引くために使う（回答だけでは表示名が分からない）。
 */
export function buildView(
  project: ProjectData,
  catalog: QuestionCatalogLike,
  options: { readonly generatedAt: string; readonly toolVersion: string },
): DocView {
  // mapsTo → 質問 の索引。テンプレートは mapsTo のパスで値を参照する。
  const byPath = new Map<string, Question>();
  for (const question of catalog.questionsById.values()) {
    if (question.mapsTo) byPath.set(question.mapsTo, question);
  }

  const answerFor = (path: string): { question?: Question; value?: ScalarAnswer } => {
    const question = byPath.get(path);
    if (!question) return {};
    const record = project.answers[question.id];
    if (record?.status !== "answered") return { question };
    const value = record.value;
    // repeat の行配列はここでは扱わない（features などは専用のビューへ）
    if (Array.isArray(value) && value.some((v) => typeof v === "object")) return { question };
    return { question, value: value as ScalarAnswer };
  };

  const text = (path: string): string => {
    const { question, value } = answerFor(path);
    if (value === undefined) return UNANSWERED;
    return formatScalar(question, value);
  };

  const items = (path: string): string[] => {
    const { question, value } = answerFor(path);
    if (value === undefined) return [];
    if (Array.isArray(value)) return value.map((v) => labelForChoice(question, v));
    return [formatScalar(question, value)];
  };

  const has = (path: string): boolean => {
    const value = text(path);
    return value !== UNANSWERED && value !== UNDECIDED;
  };

  const rowsOf = (path: string): RepeatRow[] => {
    const question = byPath.get(path);
    if (!question) return [];
    const record = project.answers[question.id];
    if (record?.status !== "answered" || !Array.isArray(record.value)) return [];
    return record.value.filter(
      (item): item is RepeatRow => typeof item === "object" && item !== null,
    );
  };

  const features: FeatureView[] = rowsOf("features").map((row, index) => {
    const priority = rowString(row, "priority");
    return {
      id: `F-${String(index + 1).padStart(2, "0")}`,
      name: rowString(row, "name") || UNANSWERED,
      purpose: rowString(row, "purpose") || UNANSWERED,
      actors: rowList(row, "actors"),
      input: rowString(row, "input") || UNANSWERED,
      process: rowString(row, "process") || UNANSWERED,
      output: rowString(row, "output") || UNANSWERED,
      happyPath: rowString(row, "happyPath") || UNANSWERED,
      errorCases: rowList(row, "errorCases"),
      priority,
      priorityLabel: PRIORITY_LABELS[priority] ?? UNANSWERED,
      isMvp: rowBool(row, "isMvp"),
      dependsOn: rowList(row, "dependsOn"),
      acceptance: rowList(row, "acceptance"),
    };
  });

  const screens: ScreenView[] = rowsOf("screens").map((row, index) => ({
    id: `S-${String(index + 1).padStart(2, "0")}`,
    name: rowString(row, "name") || UNANSWERED,
    purpose: rowString(row, "purpose") || UNANSWERED,
    components: rowList(row, "components"),
    isAdmin: rowBool(row, "isAdmin"),
    transitionsTo: rowList(row, "transitionsTo"),
  }));

  const entities: EntityView[] = rowsOf("entities").map((row) => ({
    name: rowString(row, "name") || UNANSWERED,
    description: rowString(row, "description") || UNANSWERED,
    attributes: rowList(row, "attributes"),
    relations: rowList(row, "relations"),
    hasHistory: rowBool(row, "hasHistory"),
    softDelete: rowBool(row, "softDelete"),
    containsPii: rowBool(row, "containsPii"),
  }));

  const techChoices: TechChoiceView[] = TECH_QUESTIONS.flatMap(({ id: questionId, domain }) => {
    const question = catalog.questionsById.get(questionId);
    if (!question) return [];
    const record = project.answers[questionId];
    const decision: Decision = project.decisions?.[questionId] ?? { source: "user" };

    let value = UNANSWERED;
    let source: Decision["source"] = decision.source;
    if (record?.status === "answered" && record.value !== undefined) {
      const raw = record.value;
      if (!Array.isArray(raw) || raw.every((v) => typeof v === "string")) {
        value = formatScalar(question, raw as ScalarAnswer);
      }
      if (raw === UNDECIDED_ANSWER || raw === RECOMMEND_ANSWER) source = "undecided";
    } else if (record?.status === "skipped") {
      source = "undecided";
    }

    return [
      {
        questionId,
        label: domain,
        value,
        source,
        sourceLabel: SOURCE_LABELS[source],
        reason: decision.reason ?? "",
        alternatives: decision.alternatives ?? [],
      },
    ];
  });

  return {
    meta: {
      name: project.meta.name,
      slug: project.meta.slug,
      profile: project.meta.profile,
      generatedAt: options.generatedAt,
      toolVersion: options.toolVersion,
    },
    text,
    items,
    has,
    features,
    mvpFeatures: features.filter((f) => f.isMvp),
    screens,
    entities,
    techChoices,
    openIssues: project.openIssues,
  };
}
