/**
 * 選択肢の解決。
 *
 * choices（静的）だけでなく、choicesFrom（他の質問の回答から動的に作る）を扱う。
 * どの選択肢を出すかは回答に依存するため core の責務。CLI は結果を描画するだけ。
 */
import type { ProjectData } from "../schema/project.js";
import { type Choice, type Question, SIBLINGS_REF } from "../schema/question.js";

/** 質問 ID → 質問 の索引（choicesFrom の参照解決に使う）。 */
export type QuestionLookup = (questionId: string) => Question | undefined;

/**
 * 質問の選択肢を解決する。
 *
 * - choices があればそれを返す。
 * - choicesFrom が他の質問なら、その回答（選択された値）を選択肢にする。
 *   参照先が choices を持つ場合はラベルも引き継ぐ。
 * - choicesFrom が "@siblings" の場合は repeat 側で解決するため、ここでは空を返す。
 */
export function resolveChoices(
  question: Question,
  project: ProjectData,
  lookup: QuestionLookup,
): Choice[] {
  if (question.choices) return [...question.choices];
  if (!question.choicesFrom || question.choicesFrom === SIBLINGS_REF) return [];

  const source = lookup(question.choicesFrom);
  const answer = project.answers[question.choicesFrom];
  const selected =
    answer?.status === "answered" && Array.isArray(answer.value)
      ? answer.value.filter((v): v is string => typeof v === "string")
      : [];

  if (source?.choices) {
    // 元質問の選択肢のうち、実際に選ばれた値だけを引き継ぐ（ラベル付き）。
    return source.choices.filter((choice) => selected.includes(choice.value));
  }
  // ラベル情報が無い場合は値をそのままラベルにする。
  return selected.map((value) => ({ value, label: value }));
}

/** repeat の @siblings 用: 既に入力した行から選択肢を作る（先頭フィールドの値を使う）。 */
export function siblingChoices(
  rows: readonly Record<string, unknown>[],
  keyField: string,
): Choice[] {
  const choices: Choice[] = [];
  for (const row of rows) {
    const value = row[keyField];
    if (typeof value === "string" && value.trim() !== "") {
      choices.push({ value, label: value });
    }
  }
  return choices;
}
