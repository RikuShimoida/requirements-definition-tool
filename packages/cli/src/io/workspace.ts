/**
 * プロジェクトの作業ディレクトリ（.rdtool/）の入出力。
 *
 * project.json の書き込みは原子的に行う（一時ファイル→rename）。
 * 途中でプロセスが落ちても、既存の project.json を壊さない（NF-B1）。
 */
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import {
  deserializeProject,
  type LoadError,
  type ProjectData,
  type Result,
  serializeProject,
} from "@rdt/core";

const RDTOOL_DIR = ".rdtool";
const PROJECT_FILE = "project.json";

export function rdtoolDir(outputDir: string): string {
  return join(outputDir, RDTOOL_DIR);
}

export function projectPath(outputDir: string): string {
  return join(rdtoolDir(outputDir), PROJECT_FILE);
}

/** そのディレクトリが既に rdtool プロジェクトか。 */
export function hasProject(outputDir: string): boolean {
  return existsSync(projectPath(outputDir));
}

/** ディレクトリが存在し、かつ中身が空でないか（無断上書きの防止判定に使う）。 */
export function isNonEmptyDir(dir: string): boolean {
  if (!existsSync(dir)) return false;
  return readdirSync(dir).length > 0;
}

/** project.json を原子的に書き込む。 */
export function saveProject(outputDir: string, project: ProjectData): void {
  const dir = rdtoolDir(outputDir);
  mkdirSync(dir, { recursive: true });

  const target = projectPath(outputDir);
  // 同一ディレクトリ内の一時ファイルへ書いてから rename する（rename は同一FS上で原子的）。
  const tmp = join(dir, `.${PROJECT_FILE}.${process.pid}.tmp`);
  writeFileSync(tmp, serializeProject(project), "utf8");
  renameSync(tmp, target);
}

/** project.json を読み込む。存在しない場合も LoadError で返す（例外を投げない）。 */
export function loadProject(outputDir: string): Result<ProjectData, LoadError> {
  const path = projectPath(outputDir);
  if (!existsSync(path)) {
    return {
      ok: false,
      errors: [
        {
          kind: "invalid-json",
          message: `${path} が見つかりません。先に "rdt new" でプロジェクトを作成してください。`,
        },
      ],
    };
  }
  return deserializeProject(readFileSync(path, "utf8"));
}
