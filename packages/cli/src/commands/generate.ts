/**
 * rdt generate — 回答から要件定義ドキュメント一式を生成する。
 *
 * core は文字列を返すだけなので、ファイルへの書き込みはここで行う（W4）。
 * 既存ファイルを黙って上書きしない。書き込む内容を提示して確認を取る（安全上の原則）。
 */
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { confirm } from "@inquirer/prompts";
import {
  CORE_VERSION,
  fillLicense,
  type GeneratedFile,
  generateDocuments,
  generateGitignore,
  hasBlockingFindings,
  type ProjectData,
  runChecks,
  selectedLicense,
} from "@rdt/core";
import pc from "picocolors";
import { loadDocTemplates } from "../io/doc-templates.js";
import { loadLicense } from "../io/licenses.js";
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

/** .gitignore / LICENSE を組み立てる。ライセンス「なし」なら LICENSE は作らない。 */
function buildRepoFiles(project: ProjectData): GeneratedFile[] {
  const files: GeneratedFile[] = [{ path: ".gitignore", content: generateGitignore(project) }];

  const license = selectedLicense(project);
  if (license) {
    const loaded = loadLicense(license);
    if (loaded !== null) {
      const year = new Date(project.meta.updatedAt).getUTCFullYear().toString();
      files.push({
        path: "LICENSE",
        content: fillLicense(loaded, { year, holder: project.meta.name }),
      });
    }
  }
  return files;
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

  // リポジトリ初期ファイル（.gitignore / LICENSE）を足す
  const repoFiles = buildRepoFiles(project);
  const allFiles = [...result.files, ...repoFiles];

  // Apache/GPL は全文を同梱していないので、公開前に補うよう伝える
  const license = selectedLicense(project);
  if (license === "Apache-2.0" || license === "GPL-3.0") {
    warn(
      `LICENSE には ${license} の全文が含まれていません。公開前に公式全文を追記してください（ファイル内に案内があります）。`,
    );
  }

  const states = allFiles.map((file) => {
    const state = classify(outputDir, file);
    return { file, state, handEdited: isHandEdited(outputDir, file.path, project) };
  });
  const toWrite = states.filter((s) => s.state !== "same");

  heading("生成するファイル");
  for (const { file, state, handEdited } of states) {
    const mark =
      state === "new"
        ? pc.green("新規")
        : state === "changed"
          ? pc.yellow("更新")
          : pc.dim("変更なし");
    const note = handEdited && state === "changed" ? pc.red("（手編集の形跡あり）") : "";
    info(`  ${mark}  ${file.path} ${note}`);
  }

  if (toWrite.length === 0) {
    info("");
    success("すべて最新です。書き込む必要はありませんでした。");
    return result.failures.length > 0 ? 1 : 0;
  }

  // 手編集された形跡のあるファイルは、まとめてではなく 1 つずつ確認する（7-4）
  const written: string[] = [];
  const skipped: string[] = [];

  if (!options.yes) {
    const clean = toWrite.filter((s) => !(s.handEdited && s.state === "changed"));
    const edited = toWrite.filter((s) => s.handEdited && s.state === "changed");

    if (clean.length > 0) {
      info("");
      const proceed = await confirm({
        message: `${clean.length} ファイルを書き込みます。よろしいですか？`,
        default: true,
      }).catch(() => false);
      if (!proceed) {
        dim("中止しました。ファイルは変更していません。");
        return 0;
      }
      for (const { file } of clean) writeFile(outputDir, file, written);
    }

    for (const { file } of edited) {
      warn(`${file.path} は生成後に手編集された形跡があります。`);
      const overwrite = await confirm({
        message: "上書きしますか？（いいえ＝この編集を残す）",
        default: false,
      }).catch(() => false);
      if (overwrite) writeFile(outputDir, file, written);
      else skipped.push(file.path);
    }
  } else {
    for (const { file } of toWrite) writeFile(outputDir, file, written);
  }

  // 生成したファイルのハッシュを記録し、次回の手編集検出に使う
  const generatedHashes = { ...project.generatedHashes };
  for (const { file } of states) {
    // 実際にディスク上にある内容のハッシュを保存する（書き込んだものは新内容、
    // スキップしたものは編集後の内容 = 手編集を「既知」にする）
    const path = join(outputDir, file.path);
    if (existsSync(path)) generatedHashes[file.path] = sha256(readFileSync(path, "utf8"));
  }
  saveProject(outputDir, {
    ...project,
    meta: { ...project.meta, status: "generated" },
    generatedHashes,
  });

  info("");
  if (written.length > 0) success(`${written.length} ファイルを書き込みました。`);
  if (skipped.length > 0) dim(`手編集を残したファイル: ${skipped.join(", ")}`);
  if (written.length > 0) {
    dim(
      `次のステップ: 生成物を確認し、${pc.bold("git init && git add . && git commit")} で開始できます。`,
    );
  }

  return result.failures.length > 0 ? 1 : 0;
}

function writeFile(outputDir: string, file: GeneratedFile, written: string[]): void {
  const path = join(outputDir, file.path);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, file.content, "utf8");
  written.push(file.path);
}

/** ディスク上の内容が、最後に生成したハッシュと違えば手編集とみなす。 */
function isHandEdited(outputDir: string, relPath: string, project: ProjectData): boolean {
  const stored = project.generatedHashes?.[relPath];
  if (stored === undefined) return false;
  const path = join(outputDir, relPath);
  if (!existsSync(path)) return false;
  return sha256(readFileSync(path, "utf8")) !== stored;
}

function sha256(content: string): string {
  return createHash("sha256").update(content, "utf8").digest("hex");
}
