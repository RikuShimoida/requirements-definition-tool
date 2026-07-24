/**
 * rdt new <name> — プロジェクトを作成して質問セッションを開始する。
 */
import { resolve } from "node:path";
import { confirm, input, select } from "@inquirer/prompts";
import { createProject, PROFILES, type Profile, toSlug } from "@rdt/core";
import { loadTemplatesFrom, resolveTemplatesDir } from "../io/templates.js";
import { hasProject, isNonEmptyDir, saveProject } from "../io/workspace.js";
import { dim, failure, heading, info, success } from "../ui/report.js";
import { finalizeSession, reportSessionEnd, runQuestionLoop } from "../ui/session.js";

export interface NewOptions {
  readonly dir?: string;
  readonly profile?: string;
  /** 確認プロンプトを省略する（明示的な意思表示とみなす / F-14）。 */
  readonly yes?: boolean;
}

function isProfile(value: string): value is Profile {
  return (PROFILES as readonly string[]).includes(value);
}

/** 終了コードを返す（0 = 正常, 1 = 異常）。process.exit は index 側で行う。 */
export async function runNew(name: string, options: NewOptions): Promise<number> {
  // 1. テンプレートを読み込む（不正なら生成に進めないので最初に検証）
  const templatesDir = resolveTemplatesDir();
  const catalog = loadTemplatesFrom(templatesDir);
  if (!catalog.ok) {
    failure("質問テンプレートの読み込みに失敗しました:");
    for (const issue of catalog.errors) {
      const pos = issue.line ? ` (${issue.line}行)` : "";
      info(`  ${issue.file}${pos} ${issue.path}: ${issue.message}`);
    }
    return 1;
  }

  // 2. 出力先を決める
  const slug = toSlug(name);
  const outputDir = resolve(options.dir ?? slug);

  // 3. 既存プロジェクトの保護
  if (hasProject(outputDir)) {
    failure(`${outputDir} には既にプロジェクトがあります。`);
    dim(`続きから再開するには rdt continue --dir ${outputDir} を実行してください。`);
    return 1;
  }
  if (isNonEmptyDir(outputDir) && !options.yes) {
    heading("確認");
    info(`ディレクトリ ${outputDir} は空ではありません。`);
    const proceed = await confirm({
      message: "このディレクトリにプロジェクトを作成しますか？（既存ファイルは変更しません）",
      default: false,
    }).catch(() => false);
    if (!proceed) {
      dim("中止しました。");
      return 0;
    }
  }

  // 4. プロファイルを決める
  let profile: Profile;
  if (options.profile) {
    if (!isProfile(options.profile)) {
      failure(`不明なプロファイルです: ${options.profile}（有効: ${PROFILES.join(", ")}）`);
      return 1;
    }
    profile = options.profile;
  } else {
    profile = await select<Profile>({
      message: "質問プロファイルを選んでください",
      choices: [
        { name: "standard — 個人開発の実用ライン（推奨）", value: "standard" },
        { name: "quick — アイデア段階の壁打ち（最小限）", value: "quick" },
        { name: "full — 受託・チーム開発（非機能・開発計画まで）", value: "full" },
      ],
      default: "standard",
    });
  }

  // 5. 表示名を確定（name が空なら聞き直す）
  const displayName =
    name.trim() !== ""
      ? name
      : await input({ message: "プロジェクト名", validate: (v) => v.trim() !== "" || "必須です" });

  // 6. 作成して保存
  const project = createProject({ name: displayName, profile, slug }, () => new Date());
  saveProject(outputDir, project);
  success(`プロジェクトを作成しました: ${outputDir}`);
  dim(`データは ${outputDir}/.rdtool/project.json に保存されます。`);
  info("");
  dim("いつでも Ctrl+C で中断できます。回答は 1 問ごとに保存されます。");

  // 7. 質問セッション
  const result = await runQuestionLoop(catalog.value, project, outputDir);
  reportSessionEnd(result, catalog.value);

  // 中断した場合は仕上げ（推奨・チェック）を行わない。再開時にまとめて行う。
  if (result.aborted) return 0;

  await finalizeSession(catalog.value, result.project, outputDir);
  return 0;
}
