/**
 * ドキュメント生成器のレジストリ。
 *
 * 【重要】生成器は文字列を返すだけ。ファイルには書かない（W4）。
 * 書き込みは呼び出し側（CLI）が行う。
 *
 * 1 つの生成器が失敗しても他は生成する（6-10）。
 * 要件定義書が 1 ファイル作れないだけで全部が失われるのは割に合わないため。
 */
import { Eta } from "eta";
import type { ProjectData } from "../schema/project.js";
import { renderArchitecture, renderErDiagram, renderScreenFlow } from "./mermaid.js";
import type { QuestionCatalogLike } from "./types.js";
import { buildView, type DocView } from "./view.js";

/** 生成する 1 ファイルの定義。テンプレートは呼び出し側が読み込んで渡す。 */
export interface DocTemplate {
  /** 出力先の相対パス（例: docs/requirements.md）。 */
  readonly outputPath: string;
  /** Eta テンプレートの中身。 */
  readonly content: string;
  /** エラー表示用の名前（例: requirements.eta）。 */
  readonly name: string;
}

export interface GeneratedFile {
  readonly path: string;
  readonly content: string;
}

export interface GenerationFailure {
  readonly path: string;
  readonly template: string;
  readonly message: string;
}

export interface GenerationResult {
  readonly files: readonly GeneratedFile[];
  /** 失敗した生成器。ここが空でなくても files は返る。 */
  readonly failures: readonly GenerationFailure[];
}

/** テンプレートへ渡すデータ。DocView に図を足したもの。 */
export interface RenderContext extends DocView {
  readonly mermaid: {
    readonly er: string;
    readonly screenFlow: string;
    readonly architecture: string;
  };
}

function buildContext(view: DocView): RenderContext {
  return {
    ...view,
    mermaid: {
      er: renderErDiagram(view.entities),
      screenFlow: renderScreenFlow(view.screens),
      architecture: renderArchitecture({
        mediums: view.items("medium.types"),
        frontend: view.text("how.frontend"),
        backend: view.text("how.backend"),
        database: view.text("how.database"),
        externalServices: view.items("what.externalServices"),
        deployTarget: view.text("how.deployTarget"),
      }),
    },
  };
}

/**
 * テンプレート一式を描画する。
 * 失敗した生成器は failures に積み、他のファイルの生成は続行する。
 */
export function generateDocuments(
  templates: readonly DocTemplate[],
  project: ProjectData,
  catalog: QuestionCatalogLike,
  options: { readonly generatedAt: string; readonly toolVersion: string },
): GenerationResult {
  const context = buildContext(buildView(project, catalog, options));

  // autoTrim を切って、テンプレートの改行をそのまま出す（Markdown は空行が意味を持つ）
  const eta = new Eta({ autoTrim: false, autoEscape: false });

  const files: GeneratedFile[] = [];
  const failures: GenerationFailure[] = [];

  for (const template of templates) {
    try {
      const content = eta.renderString(template.content, context);
      files.push({ path: template.outputPath, content: normalize(content) });
    } catch (error) {
      failures.push({
        path: template.outputPath,
        template: template.name,
        message: error instanceof Error ? error.message : String(error),
      });
    }
  }

  return { files, failures };
}

/**
 * 生成テキストを整える。
 *
 * Eta の制御タグ（<% %>）は行ごとに改行を残すため、Markdown テーブルの
 * 行間に空行が入り、テーブルとして描画されなくなる。テーブル行（| で始まる行）が
 * 空行で分断されている箇所だけを詰める。プロセの空行は保つ。
 * 最後に 3 行以上の空行を 2 行にまとめ、末尾を改行 1 つで終える。
 */
function normalize(content: string): string {
  return `${content
    // テーブル行（| で始まる行）が空行で分断されている箇所を詰める
    .replace(/(^\|.*\|[ \t]*)\n(?:[ \t]*\n)+(?=\|)/gm, "$1\n")
    // 箇条書き（- / - [ ] で始まる行）の間の空行を詰める
    .replace(/(^[ \t]*-(?: \[[ x]\])? .*)\n(?:[ \t]*\n)+(?=[ \t]*- )/gm, "$1\n")
    .replace(/\n{3,}/g, "\n\n")
    .trimEnd()}\n`;
}
