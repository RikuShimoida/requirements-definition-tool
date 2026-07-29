/**
 * Claude API による Enricher 実装。
 *
 * 【セキュリティ】API キーは環境変数 ANTHROPIC_API_KEY からのみ読む。
 * ツールがキーをファイルに保存したり、生成物へ書き出したりしない（NF-S1）。
 *
 * 【テスト容易性】API 呼び出しは Complete 関数として注入する。
 * これによりネットワークなしでプロンプト組み立てと応答パースを検証できる。
 */
import type { Enricher, EnrichmentInput, Suggestion } from "@rdt/core";

/** プロンプトを受け取り、モデルの応答テキストを返す。 */
export type Complete = (prompt: string) => Promise<string>;

const SYSTEM_PROMPT = `あなたは要件定義のレビュアーです。与えられたプロジェクト要約を読み、
開発着手前に検討すべき点を日本語で助言します。次の観点で、重要なものだけを挙げてください。
- 抜け漏れ（考慮されていない要件・エッジケース）
- 追加を検討すべき機能
- 矛盾やリスクの可能性

【出力形式】必ず次の JSON 配列だけを返してください。前後に説明文を付けないこと。
[
  { "category": "抜け漏れ" | "機能提案" | "矛盾の可能性" | "その他", "title": "短い見出し", "detail": "具体的な助言" }
]
該当がなければ [] を返してください。推測で埋めず、要約から読み取れることだけを述べてください。`;

/** 応答テキストから JSON 配列を取り出してパースする。失敗時は空。 */
export function parseSuggestions(text: string): Suggestion[] {
  const start = text.indexOf("[");
  const end = text.lastIndexOf("]");
  if (start < 0 || end < start) return [];

  try {
    const parsed: unknown = JSON.parse(text.slice(start, end + 1));
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item): item is Record<string, unknown> => typeof item === "object" && item !== null)
      .map((item) => ({
        category: typeof item.category === "string" ? item.category : "その他",
        title: typeof item.title === "string" ? item.title : "",
        detail: typeof item.detail === "string" ? item.detail : "",
      }))
      .filter((s) => s.title !== "" || s.detail !== "");
  } catch {
    return [];
  }
}

/** 注入された Complete を使う Enricher。 */
export class ClaudeEnricher implements Enricher {
  readonly enabled = true;

  constructor(private readonly complete: Complete) {}

  async suggest(input: EnrichmentInput): Promise<Suggestion[]> {
    const text = await this.complete(`${SYSTEM_PROMPT}\n\n---\n${input.summary}`);
    return parseSuggestions(text);
  }
}

/**
 * 環境変数から Claude Enricher を作る。
 *
 * ANTHROPIC_API_KEY が無ければ null を返す（呼び出し側は NullEnricher を使う）。
 * SDK はキー未設定でも他の資格情報源を探すため、ここで明示的に存在を確認する。
 */
export async function createClaudeEnricher(): Promise<ClaudeEnricher | null> {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey || apiKey.trim() === "") return null;

  // SDK は任意依存。未インストールでもツール全体は動くよう動的 import にする。
  let Anthropic: typeof import("@anthropic-ai/sdk").default;
  try {
    Anthropic = (await import("@anthropic-ai/sdk")).default;
  } catch {
    return null;
  }

  const client = new Anthropic({ apiKey });
  const complete: Complete = async (prompt) => {
    const response = await client.messages.create({
      model: "claude-opus-4-8",
      max_tokens: 4096,
      thinking: { type: "adaptive" },
      messages: [{ role: "user", content: prompt }],
    });
    return response.content.map((block) => (block.type === "text" ? block.text : "")).join("\n");
  };

  return new ClaudeEnricher(complete);
}
