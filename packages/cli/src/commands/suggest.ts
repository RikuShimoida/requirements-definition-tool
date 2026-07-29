/**
 * rdt suggest — AI による助言（オプトイン）。
 *
 * ANTHROPIC_API_KEY が設定されているときだけ Claude を呼ぶ。未設定なら
 * その旨を案内して終了する（AI 無しでもツールの他機能は動く / 9-4）。
 *
 * 【重要】助言は回答を書き換えない。生成物にも自動反映しない。
 * AI 生成であることを明示して表示・保存する（9-5）。
 */

import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { confirm } from "@inquirer/prompts";
import { createClaudeEnricher } from "@rdt/ai";
import { buildEnrichmentInput, type Enricher, NullEnricher } from "@rdt/core";
import pc from "picocolors";
import { loadTemplatesFrom, resolveTemplatesDir } from "../io/templates.js";
import { loadProject } from "../io/workspace.js";
import { dim, failure, heading, info, success, warn } from "../ui/report.js";

export interface SuggestOptions {
  readonly dir?: string;
  /** 助言をファイルに保存する（既定は表示のみ）。 */
  readonly write?: boolean;
  readonly yes?: boolean;
}

const OUTPUT_PATH = "docs/ai-suggestions.md";

export async function runSuggest(options: SuggestOptions): Promise<number> {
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

  // API キーがあれば Claude、無ければ無効実装
  const enricher: Enricher = (await createClaudeEnricher()) ?? NullEnricher;
  if (!enricher.enabled) {
    warn("AI 補完は無効です。");
    dim("環境変数 ANTHROPIC_API_KEY を設定すると、AI による助言を利用できます。");
    dim("（キーはツールに保存されません。都度、環境変数から読み込みます。）");
    return 0;
  }

  const input = buildEnrichmentInput(loaded.value, catalog.value);

  // 外部送信の前に確認する（回答内容が Anthropic API へ送られるため）
  if (!options.yes) {
    heading("確認");
    info("回答内容の要約を Anthropic の Claude API へ送り、助言を得ます。");
    dim("送られるのは要約テキストのみです。API キーは送信・保存しません。");
    const proceed = await confirm({ message: "実行しますか？", default: false }).catch(() => false);
    if (!proceed) {
      dim("中止しました。");
      return 0;
    }
  }

  info("Claude に問い合わせています…");
  let suggestions: Awaited<ReturnType<Enricher["suggest"]>>;
  try {
    suggestions = await enricher.suggest(input);
  } catch (error) {
    failure(
      `AI への問い合わせに失敗しました: ${error instanceof Error ? error.message : String(error)}`,
    );
    return 1;
  }

  if (suggestions.length === 0) {
    success("特に指摘はありませんでした。");
    return 0;
  }

  heading(`AI からの助言（${suggestions.length} 件）`);
  dim("※ これは AI による提案です。採否はご自身で判断してください。回答には反映されていません。");
  for (const suggestion of suggestions) {
    info(`\n${pc.bold(`[${suggestion.category}] ${suggestion.title}`)}`);
    dim(`  ${suggestion.detail}`);
  }

  if (options.write) {
    const path = join(outputDir, OUTPUT_PATH);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, renderMarkdown(suggestions, loaded.value.meta.name), "utf8");
    info("");
    success(`${OUTPUT_PATH} に保存しました。`);
    dim("このファイルは AI 生成物です。内容を確認してから使ってください。");
  } else {
    dim(`\n--write を付けると ${OUTPUT_PATH} に保存します。`);
  }
  return 0;
}

function renderMarkdown(
  suggestions: ReadonlyArray<{ category: string; title: string; detail: string }>,
  projectName: string,
): string {
  const lines = [
    `# AI による助言 — ${projectName}`,
    "",
    "> **このドキュメントは生成AI（Claude）による提案です。**",
    "> 事実確認は行われていません。採否はご自身で判断してください。",
    "> 回答内容には反映されていません。",
    "",
  ];
  for (const s of suggestions) {
    lines.push(`## [${s.category}] ${s.title}`, "", s.detail, "");
  }
  return `${lines.join("\n").trimEnd()}\n`;
}
