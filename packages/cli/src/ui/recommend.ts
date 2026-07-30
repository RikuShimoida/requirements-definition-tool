/**
 * 技術推奨の提示と採否。
 *
 * 「おすすめしてほしい」と答えた質問について候補を出し、採用するかを選ばせる。
 * 採用したら回答を書き換え、採用しなければ「未定」として残す。
 *
 * 候補を出せなかった項目は、それらしい代案をでっち上げず正直に伝える（F-09）。
 */
import { select } from "@inquirer/prompts";
import {
  type ProjectData,
  type QuestionCatalog,
  type RecommendRule,
  recommendFor,
  recordAnswer,
  UNDECIDED_ANSWER,
} from "@rdt/core";
import pc from "picocolors";
import { saveProject } from "../io/workspace.js";
import { dim, heading, info, success, warn } from "./report.js";

/** 質問 ID から表示用のラベルを引く。 */
function labelOf(catalog: QuestionCatalog, questionId: string): string {
  return catalog.questionsById.get(questionId)?.label ?? questionId;
}

/**
 * 推奨を提示し、採否に応じて回答を更新する。
 * 更新後のプロジェクトを返す。
 */
export async function applyRecommendations(
  rules: readonly RecommendRule[],
  catalog: QuestionCatalog,
  initial: ProjectData,
  outputDir: string,
): Promise<ProjectData> {
  const result = recommendFor(rules, initial);
  if (result.recommendations.length === 0 && result.unresolved.length === 0) {
    return initial;
  }

  const clock = () => new Date();
  let project = initial;

  heading("技術の提案");
  dim("「おすすめしてほしい」と答えた項目に候補を出します。採用するかを選んでください。");

  for (const rec of result.recommendations) {
    info("");
    info(`${pc.bold(labelOf(catalog, rec.questionId))}`);
    info(`  提案: ${pc.bold(rec.value)}`);
    dim(`  理由: ${rec.reason}`);
    if (rec.alternatives.length > 0) {
      dim(`  代替案: ${rec.alternatives.join(" / ")}`);
    }

    const decision = await select<"accept" | "undecided">({
      message: "この提案を採用しますか？",
      choices: [
        { name: `採用する（${rec.value}）`, value: "accept" },
        { name: "採用しない（未定のままにする）", value: "undecided" },
      ],
    });

    project =
      decision === "accept"
        ? recordAnswer(project, rec.questionId, rec.value, clock)
        : recordAnswer(project, rec.questionId, UNDECIDED_ANSWER, clock);
    saveProject(outputDir, project);
  }

  if (result.unresolved.length > 0) {
    info("");
    warn("次の項目は候補を提示できませんでした。未定として記録します。");
    for (const questionId of result.unresolved) {
      dim(`  ・${labelOf(catalog, questionId)}`);
      project = recordAnswer(project, questionId, UNDECIDED_ANSWER, clock);
    }
    dim("  （条件に合う推奨ルールがありませんでした。推測での提案は行いません。）");
    saveProject(outputDir, project);
  }

  if (result.recommendations.length > 0) {
    info("");
    success("提案の反映が終わりました。");
  }
  return project;
}
