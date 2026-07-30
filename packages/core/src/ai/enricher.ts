/**
 * AI 補完（Enricher）の抽象。
 *
 * これは許可された 3 つの抽象境界の 1 つ（core ↔ AI 補完）。
 * 【重要】core は AI を「呼ぶ」だけで、AI 実装（ネットワーク）は持たない。
 * 既定は NullEnricher（無効）で、AI が無くても全機能が変わらず動く（9-4）。
 * 実際の Claude 実装は packages/ai にあり、cli が API キーの有無で選ぶ。
 */

import type { QuestionCatalogLike } from "../generate/types.js";
import { buildView } from "../generate/view.js";
import type { ProjectData } from "../schema/project.js";

/** AI へ渡す入力。回答そのものではなく、要約テキストを渡す。 */
export interface EnrichmentInput {
  /** プロジェクトの人間可読な要約（プロンプトに載せる）。 */
  readonly summary: string;
}

/** AI が返す助言 1 件。**採用は人間が判断する。自動反映しない。** */
export interface Suggestion {
  /** 分類（例: 機能提案 / 抜け漏れ / 矛盾の可能性）。 */
  readonly category: string;
  readonly title: string;
  readonly detail: string;
}

/**
 * AI 補完のインターフェース。
 * enabled が false のとき suggest は必ず空を返す（呼び出し側が分岐しやすいように）。
 */
export interface Enricher {
  readonly enabled: boolean;
  suggest(input: EnrichmentInput): Promise<Suggestion[]>;
}

/** 既定の無効実装。ネットワークに触れない。 */
export const NullEnricher: Enricher = {
  enabled: false,
  async suggest(): Promise<Suggestion[]> {
    return [];
  },
};

/** 回答からプロンプト用の要約を組み立てる。core 内の決定的な処理。 */
export function buildEnrichmentInput(
  project: ProjectData,
  catalog: QuestionCatalogLike,
): EnrichmentInput {
  const view = buildView(project, catalog, { generatedAt: "", toolVersion: "" });
  const lines: string[] = [];

  lines.push(`# プロジェクト: ${view.meta.name}`);
  lines.push(`一言: ${view.text("overview.oneLiner")}`);
  lines.push(`概要: ${view.text("overview.what")}`);
  lines.push(`媒体: ${view.text("medium.types")}`);
  lines.push(`動機: ${view.text("why.motivation")}`);
  lines.push(`課題: ${view.items("why.problems").join(" / ") || "（未回答）"}`);
  lines.push(
    `利用形態: ${view.text("users.usageMode")} / 想定人数: ${view.text("users.expectedUserCount")}`,
  );
  lines.push(`できること: ${view.text("what.capabilities")}`);
  lines.push(`必須機能: ${view.items("what.mustHave").join(" / ") || "（未回答）"}`);

  if (view.features.length > 0) {
    lines.push("\n## 機能");
    for (const feature of view.features) {
      lines.push(
        `- ${feature.name}（優先度: ${feature.priorityLabel}, MVP: ${feature.isMvp ? "はい" : "いいえ"}）: ${feature.purpose}`,
      );
    }
  }

  if (view.entities.length > 0) {
    lines.push("\n## データ");
    for (const entity of view.entities) {
      lines.push(`- ${entity.name}: ${entity.description}`);
    }
  }

  lines.push("\n## 技術選定");
  for (const choice of view.techChoices) {
    lines.push(`- ${choice.label}: ${choice.value}（${choice.sourceLabel}）`);
  }

  if (view.openIssues.length > 0) {
    lines.push("\n## 未決事項");
    for (const issue of view.openIssues) {
      lines.push(`- ${issue.question}（${issue.reason}）`);
    }
  }

  return { summary: lines.join("\n") };
}
