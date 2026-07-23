import { describe, expect, it } from "vitest";
import { PROJECT_SCHEMA_VERSION } from "../schema/project.js";
import { createProject } from "./model.js";
import { deserializeProject, serializeProject } from "./store.js";

const clock = () => new Date("2026-07-24T00:00:00.000Z");

describe("serialize / deserialize", () => {
  it("往復して元に戻る", () => {
    const project = createProject({ name: "Demo", profile: "standard" }, clock);
    const result = deserializeProject(serializeProject(project));
    if (!result.ok) throw new Error("復元に失敗しました");
    expect(result.value).toEqual(project);
  });

  it("末尾に改行を付ける", () => {
    const project = createProject({ name: "Demo", profile: "standard" }, clock);
    expect(serializeProject(project).endsWith("}\n")).toBe(true);
  });
});

describe("deserializeProject — 異常系", () => {
  it("壊れた JSON を invalid-json として返す", () => {
    const result = deserializeProject("{ これは JSON ではない");
    if (result.ok) throw new Error("失敗を期待");
    expect(result.errors[0]?.kind).toBe("invalid-json");
  });

  it("スキーマ不一致を path つきで返す", () => {
    const result = deserializeProject(JSON.stringify({ schemaVersion: 1, meta: {}, answers: {} }));
    if (result.ok) throw new Error("失敗を期待");
    expect(result.errors[0]?.kind).toBe("schema-mismatch");
  });

  it("未来のバージョンを version-unsupported として返す", () => {
    const future = JSON.stringify({
      schemaVersion: PROJECT_SCHEMA_VERSION + 1,
      meta: {},
      answers: {},
      openIssues: [],
    });
    const result = deserializeProject(future);
    if (result.ok) throw new Error("失敗を期待");
    expect(result.errors[0]?.kind).toBe("version-unsupported");
    expect(result.errors[0]?.message).toContain("ツールを更新");
  });
});
