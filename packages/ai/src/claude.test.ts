import { describe, expect, it } from "vitest";
import { ClaudeEnricher, parseSuggestions } from "./claude.js";

describe("parseSuggestions", () => {
  it("JSON 配列をパースする", () => {
    const text = `[
      { "category": "抜け漏れ", "title": "認証", "detail": "ログインの詳細が未定" }
    ]`;
    expect(parseSuggestions(text)).toEqual([
      { category: "抜け漏れ", title: "認証", detail: "ログインの詳細が未定" },
    ]);
  });

  it("前後に説明文があっても配列を取り出す", () => {
    const text =
      'はい、以下です。\n[{"category":"機能提案","title":"通知","detail":"あると便利"}]\n以上です。';
    expect(parseSuggestions(text)).toHaveLength(1);
  });

  it("欠けたフィールドは既定で補う", () => {
    expect(parseSuggestions('[{"title":"x"}]')).toEqual([
      { category: "その他", title: "x", detail: "" },
    ]);
  });

  it("title も detail も無い要素は落とす", () => {
    expect(parseSuggestions('[{"category":"x"}]')).toEqual([]);
  });

  it("JSON が壊れていれば空", () => {
    expect(parseSuggestions("これは JSON ではありません")).toEqual([]);
    expect(parseSuggestions("[壊れた")).toEqual([]);
  });
});

describe("ClaudeEnricher", () => {
  it("Complete を呼び、要約をプロンプトに含める", async () => {
    let seenPrompt = "";
    const enricher = new ClaudeEnricher(async (prompt) => {
      seenPrompt = prompt;
      return '[{"category":"抜け漏れ","title":"t","detail":"d"}]';
    });

    const result = await enricher.suggest({ summary: "日報を集めるツール" });
    expect(enricher.enabled).toBe(true);
    expect(seenPrompt).toContain("日報を集めるツール");
    expect(seenPrompt).toContain("JSON 配列"); // システム指示が含まれる
    expect(result).toEqual([{ category: "抜け漏れ", title: "t", detail: "d" }]);
  });

  it("モデルが空配列を返せば空", async () => {
    const enricher = new ClaudeEnricher(async () => "[]");
    expect(await enricher.suggest({ summary: "x" })).toEqual([]);
  });
});
