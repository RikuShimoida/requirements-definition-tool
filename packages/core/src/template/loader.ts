/**
 * 質問テンプレート（YAML）の読み込みと検証。
 *
 * 【設計上の注意】この関数はファイルを読まない。文字列を受け取るだけ。
 * ファイル I/O は呼び出し側（CLI）の責務であり、core は node:fs に依存しない（W3）。
 * 参照: docs/mvp-plan.md §7.2
 */
import { parseDocument } from "yaml";
import type { ZodIssue } from "zod";
import { err, ok, type Result } from "../result.js";
import {
  type Category,
  CategorySchema,
  collectReferencedQuestionIds,
  isChoiceBased,
  type Question,
  SIBLINGS_REF,
} from "../schema/question.js";

/** 読み込み対象の 1 ファイル。name は表示用の識別子（通常はファイル名）。 */
export interface TemplateFile {
  readonly name: string;
  readonly content: string;
}

/** 検証で見つかった問題。「どのファイルの、どこが、なぜ駄目か」を必ず示す。 */
export interface TemplateIssue {
  readonly file: string;
  /** YAML 内のキーパス。ファイル全体に関わる問題では空文字。 */
  readonly path: string;
  readonly message: string;
  readonly line?: number;
  readonly column?: number;
}

/** 検証を通過した質問テンプレート一式。 */
export interface QuestionCatalog {
  /** order の昇順に整列済み。 */
  readonly categories: readonly Category[];
  /** トップレベル質問の ID 索引。 */
  readonly questionsById: ReadonlyMap<string, Question>;
}

/** 人が読める形にキーパスを組み立てる。 */
function formatPath(segments: readonly PropertyKey[]): string {
  return segments
    .map((segment) => (typeof segment === "number" ? `[${segment}]` : `.${String(segment)}`))
    .join("")
    .replace(/^\./, "");
}

function issue(
  file: string,
  path: string,
  message: string,
  position?: { line: number; column: number },
): TemplateIssue {
  return position ? { file, path, message, ...position } : { file, path, message };
}

/**
 * 1 ファイルあたりに報告する構文エラーの上限。
 *
 * YAML はインデントが 1 箇所崩れるだけで以降のすべての行がエラーになり、
 * 数十件の追随エラーが出る。原因はほぼ最初の 1 件なので、それ以降は件数だけ伝える。
 */
const MAX_SYNTAX_ERRORS_PER_FILE = 3;

/** YAML をパースする。構文エラーは行・列つきで返す。 */
function parseYaml(file: TemplateFile): Result<unknown, TemplateIssue> {
  const document = parseDocument(file.content, { prettyErrors: true });

  if (document.errors.length > 0) {
    const reported = document.errors.slice(0, MAX_SYNTAX_ERRORS_PER_FILE).map((error) => {
      const position = error.linePos?.[0];
      return issue(
        file.name,
        "",
        `YAML の構文エラー: ${error.message}`,
        position ? { line: position.line, column: position.col } : undefined,
      );
    });

    const suppressed = document.errors.length - reported.length;
    if (suppressed > 0) {
      reported.push(
        issue(
          file.name,
          "",
          `ほかに ${suppressed} 件の構文エラーがあります。多くは上記の巻き添えなので、まず最初のエラーを直してから再実行してください。`,
        ),
      );
    }

    return err(reported);
  }

  return ok(document.toJS());
}

function toTemplateIssues(file: string, issues: readonly ZodIssue[]): TemplateIssue[] {
  return issues.map((zodIssue) => issue(file, formatPath(zodIssue.path), zodIssue.message));
}

/** repeat の子質問を含めて、質問を深さ優先で辿る。 */
function walkQuestions(
  questions: readonly Question[],
  visit: (question: Question, path: string, parent: Question | null) => void,
  parent: Question | null = null,
  basePath = "questions",
): void {
  questions.forEach((question, index) => {
    const path = `${basePath}[${index}]`;
    visit(question, path, parent);
    if (question.fields) {
      walkQuestions(question.fields, visit, question, `${path}.fields`);
    }
  });
}

/** 1 カテゴリ内で完結する規則を検証する。 */
function validateCategory(file: string, category: Category, issues: TemplateIssue[]): void {
  const localIds = new Map<string, Set<string>>();

  walkQuestions(category.questions, (question, path, parent) => {
    const scope = parent ? parent.id : "@root";
    const seen = localIds.get(scope) ?? new Set<string>();
    if (seen.has(question.id)) {
      issues.push(
        issue(
          file,
          `${path}.id`,
          parent
            ? `質問 ID "${question.id}" が repeat "${parent.id}" 内で重複しています`
            : `質問 ID "${question.id}" がカテゴリ内で重複しています`,
        ),
      );
    }
    seen.add(question.id);
    localIds.set(scope, seen);

    if (parent === null) {
      // トップレベル質問の規則
      if (!question.id.startsWith(`${category.id}.`)) {
        issues.push(
          issue(
            file,
            `${path}.id`,
            `質問 ID は "<カテゴリID>.<名前>" 形式にしてください（期待する接頭辞: "${category.id}."）`,
          ),
        );
      }
      if (question.mapsTo === undefined) {
        issues.push(
          issue(file, `${path}.mapsTo`, "トップレベルの質問には mapsTo が必要です（回答の格納先）"),
        );
      }
      if (question.choicesFrom === SIBLINGS_REF) {
        issues.push(
          issue(file, `${path}.choicesFrom`, `"${SIBLINGS_REF}" は repeat の子質問でのみ使えます`),
        );
      }
    } else if (question.fields) {
      // MVP では repeat の入れ子を扱わない。必要になった時点で検討する。
      issues.push(issue(file, `${path}.fields`, "repeat の入れ子は未対応です（MVP のスコープ外）"));
    }

    // 型ごとの整合
    if (isChoiceBased(question.type) && !question.choices && !question.choicesFrom) {
      issues.push(
        issue(file, path, `type: ${question.type} には choices または choicesFrom が必要です`),
      );
    }
    if (question.type === "repeat" && !question.fields) {
      issues.push(issue(file, `${path}.fields`, "type: repeat には fields が必要です"));
    }
    if (question.type !== "repeat" && question.fields) {
      issues.push(issue(file, `${path}.fields`, "fields を持てるのは type: repeat の質問だけです"));
    }
    if (question.choices && question.choicesFrom) {
      issues.push(issue(file, path, "choices と choicesFrom は同時に指定できません"));
    }

    // 選択肢の値が重複していないか
    if (question.choices) {
      const values = new Set<string>();
      question.choices.forEach((choice, choiceIndex) => {
        if (values.has(choice.value)) {
          issues.push(
            issue(
              file,
              `${path}.choices[${choiceIndex}].value`,
              `選択肢の値 "${choice.value}" が重複しています`,
            ),
          );
        }
        values.add(choice.value);
      });
    }

    // mapsTo の形式（ドット区切りのパス）
    if (
      question.mapsTo !== undefined &&
      !/^[a-zA-Z_][\w-]*(\.[a-zA-Z_][\w-]*)*$/.test(question.mapsTo)
    ) {
      issues.push(issue(file, `${path}.mapsTo`, `mapsTo の形式が不正です: "${question.mapsTo}"`));
    }
  });
}

/** カテゴリをまたぐ規則（ID の一意性・参照の解決）を検証する。 */
function validateCrossReferences(
  loaded: readonly { file: string; category: Category }[],
  issues: TemplateIssue[],
): Map<string, Question> {
  const categoryIds = new Map<string, string>();
  const orders = new Map<number, string>();
  const questionsById = new Map<string, Question>();
  const questionOwner = new Map<string, string>();

  for (const { file, category } of loaded) {
    const duplicatedCategory = categoryIds.get(category.id);
    if (duplicatedCategory) {
      issues.push(
        issue(file, "id", `カテゴリ ID "${category.id}" が ${duplicatedCategory} と重複しています`),
      );
    }
    categoryIds.set(category.id, file);

    const duplicatedOrder = orders.get(category.order);
    if (duplicatedOrder) {
      issues.push(
        issue(file, "order", `order ${category.order} が ${duplicatedOrder} と重複しています`),
      );
    }
    orders.set(category.order, file);

    category.questions.forEach((question, index) => {
      const owner = questionOwner.get(question.id);
      if (owner) {
        issues.push(
          issue(
            file,
            `questions[${index}].id`,
            `質問 ID "${question.id}" が ${owner} と重複しています`,
          ),
        );
      }
      questionOwner.set(question.id, file);
      questionsById.set(question.id, question);
    });
  }

  // 参照の解決は全質問を集め終えてから行う（前方参照を許すため）
  for (const { file, category } of loaded) {
    walkQuestions(category.questions, (question, path, parent) => {
      const siblingIds = new Set(parent?.fields?.map((field) => field.id) ?? []);

      const canResolve = (target: string): boolean =>
        questionsById.has(target) || siblingIds.has(target);

      if (question.when) {
        for (const referenced of collectReferencedQuestionIds(question.when)) {
          if (referenced === question.id) {
            issues.push(issue(file, `${path}.when`, "when が自分自身を参照しています"));
          } else if (!canResolve(referenced)) {
            issues.push(
              issue(
                file,
                `${path}.when`,
                `when が存在しない質問 ID を参照しています: "${referenced}"`,
              ),
            );
          }
        }
      }

      if (question.choicesFrom && question.choicesFrom !== SIBLINGS_REF) {
        if (!canResolve(question.choicesFrom)) {
          issues.push(
            issue(
              file,
              `${path}.choicesFrom`,
              `choicesFrom が存在しない質問 ID を参照しています: "${question.choicesFrom}"`,
            ),
          );
        }
      }
    });
  }

  return questionsById;
}

/**
 * 質問テンプレートを読み込んで検証する。
 *
 * 問題が 1 件でもあれば失敗を返す。ただし最初の 1 件で打ち切らず、
 * 見つかった問題をすべて返す（1 回の実行でまとめて直せるようにするため）。
 */
export function loadQuestionTemplates(
  files: readonly TemplateFile[],
): Result<QuestionCatalog, TemplateIssue> {
  if (files.length === 0) {
    return err([issue("", "", "質問テンプレートが 1 件も見つかりませんでした")]);
  }

  const issues: TemplateIssue[] = [];
  const loaded: { file: string; category: Category }[] = [];

  for (const file of files) {
    const parsed = parseYaml(file);
    if (!parsed.ok) {
      issues.push(...parsed.errors);
      continue;
    }

    const result = CategorySchema.safeParse(parsed.value);
    if (!result.success) {
      issues.push(...toTemplateIssues(file.name, result.error.issues));
      continue;
    }

    validateCategory(file.name, result.data, issues);
    loaded.push({ file: file.name, category: result.data });
  }

  const questionsById = validateCrossReferences(loaded, issues);

  if (issues.length > 0) return err(issues);

  const categories = [...loaded.map(({ category }) => category)].sort((a, b) => a.order - b.order);
  return ok({ categories, questionsById });
}
