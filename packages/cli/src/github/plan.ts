/**
 * ProjectData → GitHub 実行内容への変換。
 *
 * ここが core（要件の中身）と github（gh 実行）をつなぐ。
 * github パッケージは要件を知らず、core は gh を知らない。橋渡しは cli の役目。
 */
import { buildView, type ProjectData, type QuestionCatalog, UNANSWERED } from "@rdt/core";
import type { IssueInput, Visibility } from "@rdt/github";

export interface RepoPlan {
  readonly name: string;
  readonly description: string;
  readonly visibility: Visibility;
}

/** repo.* の回答からリポジトリ設定を組み立てる。既定の公開範囲は private（GH4）。 */
export function buildRepoPlan(project: ProjectData, catalog: QuestionCatalog): RepoPlan {
  const view = buildView(project, catalog, { generatedAt: "", toolVersion: "" });

  const nameAnswer = view.text("repo.name");
  const name =
    nameAnswer !== UNANSWERED && nameAnswer.trim() !== "" ? nameAnswer : project.meta.slug;

  const description = view.has("overview.oneLiner") ? view.text("overview.oneLiner") : "";

  // 「public」と明示されていない限り private にする（誤公開の防止）。
  const visibility: Visibility =
    view.text("repo.visibility") === "Public（公開）" ? "public" : "private";

  return { name, description, visibility };
}

/**
 * 機能から Issue を組み立てる。1 機能 = 1 Issue（U-11 暫定）。
 * MVP 機能は "mvp" ラベル、優先度は priority:high/mid/low ラベルにする。
 */
export function buildIssues(project: ProjectData, catalog: QuestionCatalog): IssueInput[] {
  const view = buildView(project, catalog, { generatedAt: "", toolVersion: "" });
  const priorityLabel: Record<string, string> = {
    P0: "priority:high",
    P1: "priority:mid",
    P2: "priority:low",
  };

  return view.features.map((feature) => {
    const lines: string[] = [];
    if (feature.purpose !== UNANSWERED) lines.push(`**目的**: ${feature.purpose}`);
    if (feature.actors.length > 0) lines.push(`**利用者**: ${feature.actors.join("、")}`);
    if (feature.input !== UNANSWERED) lines.push(`**入力**: ${feature.input}`);
    if (feature.output !== UNANSWERED) lines.push(`**出力**: ${feature.output}`);
    if (feature.acceptance.length > 0) {
      lines.push("", "**受け入れ条件**:", ...feature.acceptance.map((a) => `- [ ] ${a}`));
    }
    if (feature.dependsOn.length > 0) lines.push("", `依存: ${feature.dependsOn.join(", ")}`);

    const labels = [priorityLabel[feature.priority] ?? "priority:mid"];
    if (feature.isMvp) labels.push("mvp");

    return {
      title: `${feature.id} ${feature.name}`,
      body: lines.join("\n") || "（詳細未記入）",
      labels,
    };
  });
}

/** development.milestones からマイルストーン名を取り出す。 */
export function buildMilestones(project: ProjectData, catalog: QuestionCatalog): string[] {
  const view = buildView(project, catalog, { generatedAt: "", toolVersion: "" });
  return [...view.items("dev.milestones")];
}
