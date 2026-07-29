/**
 * rdt edit — 回答を個別に修正する。
 *
 * カテゴリ → 質問を選び、その質問だけを聞き直す。
 * 修正で条件分岐が変わり新しい質問が出る場合は、続けて聞く（F-12）。
 * 既存の回答が不要になっても削除はしない（保持し、生成時に参照されないだけ）。
 */
import { resolve } from "node:path";
import { select } from "@inquirer/prompts";
import { buildCategoryIndex, isResolved, nextQuestion, recordAnswer, skipAnswer } from "@rdt/core";
import { loadTemplatesFrom, resolveTemplatesDir } from "../io/templates.js";
import { loadProject, saveProject } from "../io/workspace.js";
import { askQuestion } from "../ui/prompt.js";
import { dim, failure, heading, info, success } from "../ui/report.js";

export interface EditOptions {
  readonly dir?: string;
}

export async function runEdit(options: EditOptions): Promise<number> {
  const outputDir = resolve(options.dir ?? ".");

  const loaded = loadProject(outputDir);
  if (!loaded.ok) {
    failure(loaded.errors[0]?.message ?? "プロジェクトを読み込めませんでした。");
    return 1;
  }

  const catalog = loadTemplatesFrom(resolveTemplatesDir());
  if (!catalog.ok) {
    failure("質問テンプレートの読み込みに失敗しました。");
    return 1;
  }

  let project = loaded.value;
  const clock = () => new Date();
  const categoryIndex = buildCategoryIndex(catalog.value.categories);
  const lookup = (id: string) => catalog.value.questionsById.get(id);

  // 応答済みの質問だけを、カテゴリごとにまとめて選ばせる
  const answered = [...catalog.value.questionsById.values()].filter((q) =>
    isResolved(project, q.id),
  );
  if (answered.length === 0) {
    info("まだ回答がありません。先に rdt new / rdt continue で回答してください。");
    return 0;
  }

  heading("回答の修正");
  const categoryChoices = catalog.value.categories
    .filter((c) => c.questions.some((q) => isResolved(project, q.id)))
    .map((c) => ({ name: c.title, value: c.id }));

  const categoryId = await select({
    message: "どのカテゴリを修正しますか？",
    choices: [...categoryChoices, { name: "やめる", value: "__cancel__" }],
  }).catch(() => "__cancel__");
  if (categoryId === "__cancel__") return 0;

  const category = catalog.value.categories.find((c) => c.id === categoryId);
  if (!category) return 0;

  const questionChoices = category.questions
    .filter((q) => isResolved(project, q.id))
    .map((q) => ({ name: q.label, value: q.id }));

  const questionId = await select({
    message: "どの質問を修正しますか？",
    choices: [...questionChoices, { name: "やめる", value: "__cancel__" }],
  }).catch(() => "__cancel__");
  if (questionId === "__cancel__") return 0;

  const question = catalog.value.questionsById.get(questionId);
  if (!question) return 0;

  // 該当質問を聞き直す
  try {
    const result = await askQuestion(question, { project, lookup });
    project =
      result.kind === "answer"
        ? recordAnswer(project, question.id, result.value, clock)
        : skipAnswer(
            project,
            {
              questionId: question.id,
              category: categoryId,
              question: question.label,
              reason: result.reason,
            },
            clock,
          );
    saveProject(outputDir, project);
  } catch {
    dim("修正を中止しました。");
    return 0;
  }

  // 修正で新たに出題対象になった質問があれば続けて聞く
  let added = 0;
  for (;;) {
    const next = nextQuestion(catalog.value.categories, project);
    if (next === null) break;
    if (added === 0) {
      info("");
      dim("修正により新しい質問が増えました。続けて回答してください。");
    }
    const cat = categoryIndex.get(next.id);
    try {
      const result = await askQuestion(next, { project, lookup });
      project =
        result.kind === "answer"
          ? recordAnswer(project, next.id, result.value, clock)
          : skipAnswer(
              project,
              {
                questionId: next.id,
                category: cat?.id ?? "unknown",
                question: next.label,
                reason: result.reason,
              },
              clock,
            );
      saveProject(outputDir, project);
      added += 1;
    } catch {
      break;
    }
  }

  success("回答を更新しました。");
  dim("rdt generate で再生成できます。");
  return 0;
}
