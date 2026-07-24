/**
 * テンプレート変更の検出（3-6）。
 *
 * 前回セッション時に存在した質問 ID（project.knownQuestionIds）と、
 * 現在のテンプレートの質問 ID を比較し、追加・削除を洗い出す。
 * 追加された質問は未応答なので nextQuestion が自然に出題する。
 * 削除された質問の回答は残るが害はない（生成時に参照されないだけ）。
 */
import type { ProjectData } from "../schema/project.js";

export interface TemplateDiff {
  readonly added: string[];
  readonly removed: string[];
  /** 前回の記録が無い（古い project.json）場合は true。差分は算出しない。 */
  readonly baseline: boolean;
}

export function diffTemplates(
  project: ProjectData,
  currentQuestionIds: readonly string[],
): TemplateDiff {
  const known = project.knownQuestionIds;
  if (known === undefined) {
    return { added: [], removed: [], baseline: true };
  }
  const knownSet = new Set(known);
  const currentSet = new Set(currentQuestionIds);
  return {
    added: currentQuestionIds.filter((id) => !knownSet.has(id)),
    removed: known.filter((id) => !currentSet.has(id)),
    baseline: false,
  };
}

/** knownQuestionIds を現在のテンプレートで更新した新しいプロジェクトを返す。 */
export function withKnownQuestionIds(
  project: ProjectData,
  currentQuestionIds: readonly string[],
): ProjectData {
  return { ...project, knownQuestionIds: [...currentQuestionIds] };
}
