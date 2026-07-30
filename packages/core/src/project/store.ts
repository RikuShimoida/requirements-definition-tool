/**
 * プロジェクトデータの直列化・復元。
 *
 * 【設計上の注意】ここではファイルを読み書きしない。文字列との相互変換だけ。
 * 実際の原子的書き込み（一時ファイル→rename）は CLI 側が担う（W3）。
 * これにより「壊れた JSON をどう検出するか」を core でテストできる。
 */
import { err, ok, type Result } from "../result.js";
import { PROJECT_SCHEMA_VERSION, type ProjectData, ProjectDataSchema } from "../schema/project.js";

export type LoadErrorKind = "invalid-json" | "schema-mismatch" | "version-unsupported";

export interface LoadError {
  readonly kind: LoadErrorKind;
  readonly message: string;
  /** schema-mismatch のとき、どの項目が問題かを示す。 */
  readonly path?: string;
}

/** プロジェクトデータを保存用の文字列にする。末尾に改行を付ける。 */
export function serializeProject(project: ProjectData): string {
  return `${JSON.stringify(project, null, 2)}\n`;
}

/**
 * 保存された文字列からプロジェクトデータを復元する。
 *
 * 壊れた JSON・スキーマ不一致・非対応バージョンを区別して返す。
 * 例外は投げない（W6）。
 */
export function deserializeProject(content: string): Result<ProjectData, LoadError> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(content);
  } catch (cause) {
    return err([
      {
        kind: "invalid-json",
        message: `project.json が壊れています（JSON として読めません）: ${
          cause instanceof Error ? cause.message : String(cause)
        }`,
      },
    ]);
  }

  // バージョンだけ先に見る。未来のバージョンを「スキーマ不一致」と誤報しないため。
  const version = (parsed as { schemaVersion?: unknown })?.schemaVersion;
  if (typeof version === "number" && version > PROJECT_SCHEMA_VERSION) {
    return err([
      {
        kind: "version-unsupported",
        message: `この project.json は新しい形式（v${version}）です。このツールが対応するのは v${PROJECT_SCHEMA_VERSION} までです。ツールを更新してください。`,
      },
    ]);
  }

  const result = ProjectDataSchema.safeParse(parsed);
  if (!result.success) {
    return err(
      result.error.issues.map((issue) => ({
        kind: "schema-mismatch" as const,
        message: issue.message,
        path: issue.path.map(String).join("."),
      })),
    );
  }

  return ok(result.data);
}
