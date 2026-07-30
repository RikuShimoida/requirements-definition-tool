import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { loadQuestionTemplates, type TemplateFile, type TemplateIssue } from "./loader.js";

const TEMPLATES_DIR = fileURLToPath(new URL("../../../../templates/questions", import.meta.url));

/** テスト用に 1 ファイル分の YAML を組み立てる。 */
function file(content: string, name = "test.yaml"): TemplateFile {
  return { name, content };
}

const VALID_CATEGORY = `
id: demo
version: 1
order: 1
title: デモ
questions:
  - id: demo.name
    type: text
    label: 名前は？
    required: true
    mapsTo: demo.name
`;

/** 妥当なカテゴリを ID と order を変えて組み立てる。質問 ID の接頭辞も追随させる。 */
function makeCategory(id: string, order: number): string {
  return `
id: ${id}
version: 1
order: ${order}
title: ${id}
questions:
  - id: ${id}.name
    type: text
    label: 名前は？
    mapsTo: ${id}.name
`;
}

function expectErrors(files: readonly TemplateFile[]): readonly TemplateIssue[] {
  const result = loadQuestionTemplates(files);
  if (result.ok) throw new Error("検証が通ってしまいました（失敗を期待）");
  return result.errors;
}

function messagesOf(files: readonly TemplateFile[]): string {
  return expectErrors(files)
    .map((error) => `${error.path}: ${error.message}`)
    .join("\n");
}

describe("loadQuestionTemplates — 正常系", () => {
  it("実際の templates/questions/*.yaml を読み込める", () => {
    const files = readdirSync(TEMPLATES_DIR)
      .filter((name) => name.endsWith(".yaml"))
      .map((name) => file(readFileSync(join(TEMPLATES_DIR, name), "utf8"), name));

    expect(files.length).toBeGreaterThan(0);

    const result = loadQuestionTemplates(files);
    if (!result.ok) {
      throw new Error(
        `実テンプレートの検証に失敗しました:\n${result.errors
          .map((e) => `${e.file} ${e.path}: ${e.message}`)
          .join("\n")}`,
      );
    }
    expect(result.value.categories.length).toBe(files.length);
  });

  it("カテゴリを order の昇順に整列する", () => {
    const result = loadQuestionTemplates([
      file(makeCategory("b", 5), "b.yaml"),
      file(makeCategory("a", 2), "a.yaml"),
    ]);

    if (!result.ok) {
      throw new Error(result.errors.map((e) => `${e.path}: ${e.message}`).join("\n"));
    }
    expect(result.value.categories.map((c) => c.id)).toEqual(["a", "b"]);
  });

  it("トップレベル質問を ID で引ける", () => {
    const result = loadQuestionTemplates([file(VALID_CATEGORY)]);
    if (!result.ok) throw new Error("検証に失敗しました");
    expect(result.value.questionsById.get("demo.name")?.label).toBe("名前は？");
  });

  it("条件・繰り返し・選択肢を含むテンプレートを受け付ける", () => {
    const result = loadQuestionTemplates([
      file(`
id: demo
version: 1
order: 1
title: デモ
questions:
  - id: demo.kind
    type: multiselect
    label: 種別は？
    mapsTo: demo.kind
    choices:
      - { value: web, label: Web }
      - { value: cli, label: CLI }
  - id: demo.features
    type: repeat
    label: 機能を登録してください
    itemLabel: 機能
    mapsTo: features
    when:
      allOf:
        - { question: demo.kind, includes: web }
        - not: { question: demo.kind, isEmpty: true }
    fields:
      - { id: name, type: text, label: 機能名, required: true }
      - { id: dependsOn, type: multiselect, label: 依存する機能, choicesFrom: "@siblings" }
`),
    ]);

    expect(result.ok).toBe(true);
  });
});

describe("loadQuestionTemplates — 異常系", () => {
  it("テンプレートが 0 件なら失敗する", () => {
    expect(messagesOf([])).toContain("1 件も見つかりませんでした");
  });

  it("YAML の構文エラーを行番号つきで報告する", () => {
    const errors = expectErrors([file("id: demo\n  bad: [unclosed\n")]);

    expect(errors[0]?.message).toContain("YAML の構文エラー");
    expect(errors[0]?.file).toBe("test.yaml");
    expect(errors[0]?.line).toBeGreaterThan(0);
  });

  it("構文エラーが大量に出ても報告件数を絞る", () => {
    // インデントを 1 箇所壊すと、yaml パーサは以降の全行をエラーにする
    const errors = expectErrors([file(VALID_CATEGORY.replace("questions:", "questions: [壊れた"))]);

    expect(errors.length).toBeLessThanOrEqual(4);
    expect(errors.at(-1)?.message).toContain("まず最初のエラーを直してから");
  });

  it("スキーマ違反をキーパスつきで報告する", () => {
    const errors = expectErrors([file(VALID_CATEGORY.replace("type: text", "type: unknown-type"))]);

    expect(errors[0]?.path).toBe("questions[0].type");
  });

  it("必須キーの欠落を報告する", () => {
    expect(messagesOf([file(VALID_CATEGORY.replace("title: デモ\n", ""))])).toContain("title");
  });

  it("カテゴリ内で質問 ID が重複していると報告する", () => {
    const message = messagesOf([
      file(`${VALID_CATEGORY}
  - id: demo.name
    type: text
    label: もう一度 名前は？
    mapsTo: demo.other
`),
    ]);

    expect(message).toContain('質問 ID "demo.name" がカテゴリ内で重複');
  });

  it("ファイルをまたいで質問 ID が重複していると報告する", () => {
    const errors = expectErrors([
      file(makeCategory("demo", 1), "a.yaml"),
      // カテゴリ ID は別だが、質問 ID だけ衝突させる
      file(makeCategory("other", 2).replace("id: other.name", "id: demo.name"), "b.yaml"),
    ]);

    expect(errors.some((e) => e.message.includes('質問 ID "demo.name" が a.yaml と重複'))).toBe(
      true,
    );
  });

  it("カテゴリ ID が重複していると報告する", () => {
    const message = messagesOf([
      file(makeCategory("demo", 1), "a.yaml"),
      file(makeCategory("demo", 2), "b.yaml"),
    ]);

    expect(message).toContain('カテゴリ ID "demo" が a.yaml と重複');
  });

  it("カテゴリの order が重複していると報告する", () => {
    const message = messagesOf([
      file(makeCategory("demo", 1), "a.yaml"),
      file(makeCategory("other", 1), "b.yaml"),
    ]);

    expect(message).toContain("order 1 が a.yaml と重複");
  });

  it("when が存在しない質問 ID を参照していると報告する", () => {
    const message = messagesOf([
      file(`${VALID_CATEGORY}    when:
      question: demo.missing
      equals: "x"
`),
    ]);

    expect(message).toContain('存在しない質問 ID を参照しています: "demo.missing"');
  });

  it("when が自分自身を参照していると報告する", () => {
    const message = messagesOf([
      file(`${VALID_CATEGORY}    when:
      question: demo.name
      isAnswered: true
`),
    ]);

    expect(message).toContain("自分自身を参照");
  });

  it("条件式に演算子が 2 つあると報告する", () => {
    const message = messagesOf([
      file(`${VALID_CATEGORY}    when:
      question: demo.name
      isAnswered: true
      equals: "x"
`),
    ]);

    expect(message).toContain("演算子をちょうど1つ");
  });

  it("質問 ID の接頭辞がカテゴリ ID と一致しないと報告する", () => {
    const message = messagesOf([file(VALID_CATEGORY.replace("id: demo.name", "id: wrong.name"))]);

    expect(message).toContain('期待する接頭辞: "demo."');
  });

  it("トップレベル質問に mapsTo がないと報告する", () => {
    const message = messagesOf([file(VALID_CATEGORY.replace("    mapsTo: demo.name\n", ""))]);

    expect(message).toContain("mapsTo が必要です");
  });

  it("select に choices も choicesFrom もないと報告する", () => {
    const message = messagesOf([file(VALID_CATEGORY.replace("type: text", "type: select"))]);

    expect(message).toContain("choices または choicesFrom が必要です");
  });

  it("repeat に fields がないと報告する", () => {
    const message = messagesOf([file(VALID_CATEGORY.replace("type: text", "type: repeat"))]);

    expect(message).toContain("fields が必要です");
  });

  it("repeat 以外が fields を持つと報告する", () => {
    const message = messagesOf([
      file(`${VALID_CATEGORY}    fields:
      - { id: sub, type: text, label: サブ }
`),
    ]);

    expect(message).toContain("fields を持てるのは");
  });

  it("未知のキーを報告する（typo の検出）", () => {
    const message = messagesOf([file(`${VALID_CATEGORY}    requird: true\n`)]);

    expect(message.length).toBeGreaterThan(0);
  });

  it("問題を最初の 1 件で打ち切らず、まとめて返す", () => {
    const errors = expectErrors([
      file(
        VALID_CATEGORY.replace("id: demo.name", "id: wrong.name").replace(
          "    mapsTo: demo.name\n",
          "",
        ),
      ),
    ]);

    expect(errors.length).toBeGreaterThanOrEqual(2);
  });
});
