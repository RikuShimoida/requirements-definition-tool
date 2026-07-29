import { describe, expect, it } from "vitest";
import { renderArchitecture, renderErDiagram, renderScreenFlow, sanitizeLabel } from "./mermaid.js";
import type { EntityView, ScreenView } from "./view.js";

function entity(over: Partial<EntityView>): EntityView {
  return {
    name: "E",
    description: "",
    attributes: [],
    relations: [],
    hasHistory: false,
    softDelete: false,
    containsPii: false,
    ...over,
  };
}

function screen(over: Partial<ScreenView>): ScreenView {
  return {
    id: "S",
    name: "S",
    purpose: "",
    components: [],
    isAdmin: false,
    transitionsTo: [],
    ...over,
  };
}

describe("sanitizeLabel", () => {
  it("Mermaid を壊す文字を除去する", () => {
    expect(sanitizeLabel('a"b[c]{d}\ne')).toBe("abcd e");
  });
});

describe("renderErDiagram", () => {
  it("エンティティ 0 件なら空文字（節ごと省ける）", () => {
    expect(renderErDiagram([])).toBe("");
  });

  it("erDiagram ヘッダと属性を出す", () => {
    const out = renderErDiagram([
      entity({ name: "ユーザー", attributes: ["email: 文字列, 必須, 一意"] }),
    ]);
    expect(out.startsWith("erDiagram")).toBe(true);
    expect(out).toContain('"ユーザー" {');
    // 型が日本語でも識別子は壊れない（string にフォールバック）
    expect(out).toContain("string email");
  });

  it("関係文に他エンティティ名が出たときだけ線を引く", () => {
    const withRel = renderErDiagram([
      entity({ name: "ユーザー", relations: ["1人のユーザーは複数の日報を持つ"] }),
      entity({ name: "日報" }),
    ]);
    expect(withRel).toContain('"ユーザー" }o--o{ "日報"');

    const noRel = renderErDiagram([
      entity({ name: "ユーザー", relations: ["特に無し"] }),
      entity({ name: "日報" }),
    ]);
    expect(noRel).not.toContain("}o--o{");
  });
});

describe("renderScreenFlow", () => {
  it("画面 0 件なら空文字", () => {
    expect(renderScreenFlow([])).toBe("");
  });

  it("登録済みの画面への遷移だけを線にする", () => {
    const out = renderScreenFlow([
      screen({ name: "A", transitionsTo: ["B", "存在しない画面"] }),
      screen({ name: "B" }),
    ]);
    expect(out.startsWith("flowchart LR")).toBe(true);
    expect(out).toMatch(/S1 --> S2/);
    // 存在しない遷移先は無視
    expect(out.match(/-->/g)?.length).toBe(1);
  });

  it("管理画面には印を付ける", () => {
    expect(renderScreenFlow([screen({ name: "管理", isAdmin: true })])).toContain("（管理）");
  });
});

describe("renderArchitecture", () => {
  it("分かっている要素だけをつなぐ", () => {
    const out = renderArchitecture({
      mediums: ["Webアプリ"],
      frontend: "React",
      backend: "Node.js",
      database: "PostgreSQL",
      externalServices: ["Slack"],
      deployTarget: "Vercel",
    });
    expect(out.startsWith("flowchart LR")).toBe(true);
    expect(out).toContain("React");
    expect(out).toContain("PostgreSQL");
    expect(out).toContain("Slack");
  });

  it("未回答（（未回答）等）はノードにしない", () => {
    const out = renderArchitecture({
      mediums: ["CLIツール"],
      frontend: "（未回答）",
      backend: "バックエンドは無い",
      database: "（未定）",
      externalServices: [],
      deployTarget: "npm",
    });
    expect(out).not.toContain("未回答");
    expect(out).not.toContain("未定");
    expect(out).not.toContain("バックエンドは無い");
  });
});
