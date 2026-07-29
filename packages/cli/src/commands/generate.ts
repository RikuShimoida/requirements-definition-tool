/**
 * rdt generate — 回答から要件定義ドキュメント一式を生成する。
 *
 * core は文字列を返すだけなので、ファイルへの書き込みはここで行う（W4）。
 * 既存ファイルを黙って上書きしない。書き込む内容を提示して確認を取る（安全上の原則）。
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { confirm } from "@inquirer/prompts";
import {
  CORE_VERSION,
  type GeneratedFile,
  generateDocuments,
  hasBlockingFindings,
  runChecks,
} from "@rdt/core";
import pc from "picocolors";
import { loadDocTemplates } from "../io/doc-templates.js";
import { loadChecks, loadTemplatesFrom, resolveTemplatesDir } from "../io/templates.js";
import { loadProject, saveProject } from "../io/workspace.js";
import { reportFindings } from "../ui/findings.js";
import { dim, failure, heading, info, success, warn } from "../ui/report.js";

export interface GenerateOptions {
  readonly dir?: string;
  /** 確認を省略する（明示的な意思表示とみなす）。 */
  readonly yes?: boolean;
}

type FileState = "new" | "changed" | "same";

function classify(outputDir: string, file: GeneratedFile): FileState {
  const path = join(outputDir, file.path);
  if (!existsSync(path)) return "new";
  return readFileSync(path, "utf8") === file.content ? "same" : "changed";
}

export async function runGenerate(options: GenerateOptions): Promise<number> {
  const outputDir = resolve(options.dir ?? ".");

  const loaded = loadProject(outputDir);
  if (!loaded.ok) {
    failure(loaded.errors[0]?.message ?? "プロジェクトを読み込めませんでした。");
    return 1;
  }
  const project = loaded.value;

  const catalog = loadTemplatesFrom(resolveTemplatesDir());
  if (!catalog.ok) {
    failure("質問テンプレートの読み込みに失敗しました。");
    return 1;
  }

  // 生成前にチェックし、エラーが残っていれば知らせる（黙って進めない）
  const checkRules = loadChecks();
  if (checkRules.ok) {
    const findings = runChecks(checkRules.value, project);
    if (findings.length > 0) {
      reportFindings(findings);
      if (hasBlockingFindings(findings) && !options.yes) {
        info("");
        const proceed = await confirm({
          message: "エラーが残っていますが、このまま生成しますか？",
          default: false,
        }).catch(() => false);
        if (!proceed) {
          dim("生成を中止しました。");
          return 1;
        }
      }
    }
  }

  const { templates, missing } = loadDocTemplates();
  for (const name of missing)
    warn(`テンプレートが見つかりません: ${name}（このファイルは生成されません）`);
  if (templates.length === 0) {
    failure("生成できるテンプレートがありません。");
    return 1;
  }

  const result = generateDocuments(templates, project, catalog.value, {
    // 生成日時は「回答が最後に変わった時刻」にする。現在時刻にすると
    // 内容が同じでも毎回タイムスタンプだけ変わり、常に「更新」扱いになってしまう。
    generatedAt: project.meta.updatedAt,
    toolVersion: CORE_VERSION,
  });

  // 1 つの生成器が失敗しても、他のファイルは書き出す（6-10）
  for (const fail of result.failures) {
    failure(`${fail.path} の生成に失敗しました（${fail.template}）: ${fail.message}`);
  }

  const states = result.files.map((file) => ({ file, state: classify(outputDir, file) }));
  const toWrite = states.filter((s) => s.state !== "same");

  heading("生成するファイル");
  for (const { file, state } of states) {
    const mark =
      state === "new"
        ? pc.green("新規")
        : state === "changed"
          ? pc.yellow("更新")
          : pc.dim("変更なし");
    info(`  ${mark}  ${file.path}`);
  }

  if (toWrite.length === 0) {
    info("");
    success("すべて最新です。書き込む必要はありませんでした。");
    return result.failures.length > 0 ? 1 : 0;
  }

  if (!options.yes) {
    info("");
    const proceed = await confirm({
      message: `${toWrite.length} ファイルを書き込みます。よろしいですか？`,
      default: true,
    }).catch(() => false);
    if (!proceed) {
      dim("中止しました。ファイルは変更していません。");
      return 0;
    }
  }

  for (const { file } of toWrite) {
    const path = join(outputDir, file.path);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, file.content, "utf8");
  }

  // 生成済みであることを記録する
  saveProject(outputDir, { ...project, meta: { ...project.meta, status: "generated" } });

  info("");
  success(`${toWrite.length} ファイルを書き込みました。`);
  dim(
    `次のステップ: 生成物を確認し、${pc.bold("git init && git add . && git commit")} で開始できます。`,
  );

  return result.failures.length > 0 ? 1 : 0;
}
