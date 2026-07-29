#!/usr/bin/env node
import { CORE_VERSION } from "@rdt/core";
import { Command } from "commander";
import { runCheck } from "./commands/check.js";
import { runContinue } from "./commands/continue.js";
import { runEdit } from "./commands/edit.js";
import { runGenerate } from "./commands/generate.js";
import { runGithubCreate, runGithubIssues } from "./commands/github.js";
import { runNew } from "./commands/new.js";
import { runStatus } from "./commands/status.js";
import { runSuggest } from "./commands/suggest.js";
import { failure } from "./ui/report.js";
import { CLI_VERSION } from "./version.js";

const program = new Command();

program
  .name("rdt")
  .description("質問に答えるだけで要件定義ドキュメント一式を生成するツール")
  .version(`${CLI_VERSION} (core ${CORE_VERSION})`, "-v, --version", "バージョンを表示します");

program
  .command("new")
  .argument("[name]", "プロジェクト名", "")
  .description("プロジェクトを作成して質問セッションを開始します")
  .option("-d, --dir <path>", "出力先ディレクトリ（既定: プロジェクト名の slug）")
  .option("-p, --profile <profile>", "質問プロファイル（quick / standard / full）")
  .option("-y, --yes", "確認プロンプトを省略します")
  .action(async (name: string, options) => {
    process.exitCode = await runNew(name, options);
  });

program
  .command("continue")
  .description("中断した質問セッションを再開します")
  .option("-d, --dir <path>", "プロジェクトのディレクトリ（既定: カレント）")
  .action(async (options) => {
    process.exitCode = await runContinue(options);
  });

program
  .command("edit")
  .description("回答を個別に修正します")
  .option("-d, --dir <path>", "プロジェクトのディレクトリ（既定: カレント）")
  .action(async (options) => {
    process.exitCode = await runEdit(options);
  });

program
  .command("check")
  .description("不足・矛盾を確認します（ドキュメントは生成しません）")
  .option("-d, --dir <path>", "プロジェクトのディレクトリ（既定: カレント）")
  .action((options) => {
    process.exitCode = runCheck(options);
  });

program
  .command("generate")
  .description("回答から要件定義ドキュメント一式を生成します")
  .option("-d, --dir <path>", "プロジェクトのディレクトリ（既定: カレント）")
  .option("-y, --yes", "確認プロンプトを省略します")
  .action(async (options) => {
    process.exitCode = await runGenerate(options);
  });

const github = program
  .command("github")
  .description("GitHub 連携（gh CLI を使用。実行前に内容を確認します）");

github
  .command("create")
  .description("GitHub リポジトリを作成し、初期コミットを push します")
  .option("-d, --dir <path>", "プロジェクトのディレクトリ（既定: カレント）")
  .option("--dry-run", "実行内容を表示するだけで、作成はしません")
  .option("-y, --yes", "確認プロンプトを省略します")
  .action(async (options) => {
    process.exitCode = await runGithubCreate(options);
  });

github
  .command("issues")
  .description("開発タスク（機能）を GitHub Issues に登録します")
  .option("-d, --dir <path>", "プロジェクトのディレクトリ（既定: カレント）")
  .option("--dry-run", "実行内容を表示するだけで、登録はしません")
  .option("-y, --yes", "確認プロンプトを省略します")
  .action(async (options) => {
    process.exitCode = await runGithubIssues(options);
  });

program
  .command("suggest")
  .description("AI による助言を得ます（要 ANTHROPIC_API_KEY。既定は無効）")
  .option("-d, --dir <path>", "プロジェクトのディレクトリ（既定: カレント）")
  .option("--write", `助言を ${"docs/ai-suggestions.md"} に保存します`)
  .option("-y, --yes", "確認プロンプトを省略します")
  .action(async (options) => {
    process.exitCode = await runSuggest(options);
  });

program
  .command("status")
  .description("進捗と未決事項を表示します")
  .option("-d, --dir <path>", "プロジェクトのディレクトリ（既定: カレント）")
  .action((options) => {
    process.exitCode = runStatus(options);
  });

async function main(): Promise<void> {
  try {
    await program.parseAsync();
  } catch (error) {
    // @inquirer の中断（Ctrl+C）は静かに終了する。
    if (error instanceof Error && error.name === "ExitPromptError") {
      process.exitCode = 0;
      return;
    }
    failure(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  }
}

void main();
