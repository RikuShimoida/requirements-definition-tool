/**
 * Mermaid 記法のテキスト生成。
 *
 * 【方針】描画はしない。GitHub がそのまま描く文字列を組み立てるだけ。
 * 日本語や記号が識別子に入るため、必ずサニタイズしてから出力する。
 * 要素が 0 件のときは図を出さず、空文字を返す（呼び出し側が節ごと省く）。
 */
import type { EntityView, ScreenView } from "./view.js";

/**
 * Mermaid のラベルに入れられない文字を落とす。
 * 引用符・角括弧・波括弧・改行は構文を壊すため置き換える。
 */
export function sanitizeLabel(text: string): string {
  return text
    .replace(/[\r\n]+/g, " ")
    .replace(/["'`]/g, "")
    .replace(/[[\]{}<>|]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/** ノード ID を機械的に振る。日本語をそのまま ID にしない。 */
function nodeId(prefix: string, index: number): string {
  return `${prefix}${index + 1}`;
}

// ---------------------------------------------------------------------------
// ER 図
// ---------------------------------------------------------------------------

/** 「email: 文字列, 必須, 一意」のような自由記述を型と名前に分解する。 */
function parseAttribute(raw: string): { type: string; name: string; note: string } {
  const cleaned = sanitizeLabel(raw);
  const colon = cleaned.indexOf(":");

  if (colon < 0) {
    // 「名前」だけのときは型を string として扱う
    return { type: "string", name: toIdentifier(cleaned, "field"), note: "" };
  }

  const name = cleaned.slice(0, colon).trim();
  const rest = cleaned.slice(colon + 1).trim();
  const [typePart, ...noteParts] = rest.split(",");
  // 型が日本語などで識別子にできない場合は string にフォールバックする。
  return {
    type: toIdentifier(typePart?.trim() ?? "", "string"),
    name: toIdentifier(name, "field"),
    note: noteParts.join(",").trim(),
  };
}

/** Mermaid の識別子として使える形にする（英数字と _ のみ）。 */
function toIdentifier(text: string, fallback: string): string {
  const ascii = text
    .replace(/[^A-Za-z0-9_]/g, "_")
    .replace(/_+/g, "_")
    .replace(/^_|_$/g, "");
  return ascii === "" ? fallback : ascii;
}

/**
 * ER 図を生成する。
 *
 * 関係（relations）はユーザーの自由記述なので、他のエンティティ名が
 * 文中に出てきた場合だけ線を引く。**カーディナリティは判断できない**ため
 * 最も主張の弱い }o--o{ を使い、ラベルには本人の記述をそのまま載せる。
 * 「図は下書きであり要レビュー」であることは呼び出し側のテンプレートで明記する。
 */
export function renderErDiagram(entities: readonly EntityView[]): string {
  if (entities.length === 0) return "";

  const lines: string[] = ["erDiagram"];
  const names = entities.map((entity) => sanitizeLabel(entity.name));

  // 関係（検出できたものだけ）
  for (const [index, entity] of entities.entries()) {
    const from = names[index];
    if (from === undefined) continue;
    for (const relation of entity.relations) {
      const text = sanitizeLabel(relation);
      const target = names.find((name, i) => i !== index && name !== "" && text.includes(name));
      if (target === undefined) continue;
      lines.push(`    "${from}" }o--o{ "${target}" : "${text}"`);
    }
  }

  // エンティティと属性
  for (const [index, entity] of entities.entries()) {
    const name = names[index];
    if (name === undefined || name === "") continue;
    lines.push(`    "${name}" {`);
    if (entity.attributes.length === 0) {
      lines.push("        string 未定義");
    }
    for (const attribute of entity.attributes) {
      const { type, name: field, note } = parseAttribute(attribute);
      lines.push(note === "" ? `        ${type} ${field}` : `        ${type} ${field} "${note}"`);
    }
    lines.push("    }");
  }

  return lines.join("\n");
}

// ---------------------------------------------------------------------------
// 画面遷移図
// ---------------------------------------------------------------------------

/** 画面遷移図を生成する。遷移先は登録済みの画面名から選ばれている前提。 */
export function renderScreenFlow(screens: readonly ScreenView[]): string {
  if (screens.length === 0) return "";

  const ids = new Map<string, string>();
  const lines: string[] = ["flowchart LR"];

  screens.forEach((screen, index) => {
    const id = nodeId("S", index);
    ids.set(screen.name, id);
    const suffix = screen.isAdmin ? "（管理）" : "";
    lines.push(`    ${id}["${sanitizeLabel(screen.name)}${suffix}"]`);
  });

  let hasEdge = false;
  for (const screen of screens) {
    const from = ids.get(screen.name);
    if (from === undefined) continue;
    for (const target of screen.transitionsTo) {
      const to = ids.get(target);
      if (to === undefined || to === from) continue;
      lines.push(`    ${from} --> ${to}`);
      hasEdge = true;
    }
  }

  // 遷移が 1 本も無いと「並んだ箱」になるだけだが、画面一覧としては意味があるので出す
  if (!hasEdge) lines.push("    %% 画面間の遷移は登録されていません");

  return lines.join("\n");
}

// ---------------------------------------------------------------------------
// システム構成図
// ---------------------------------------------------------------------------

export interface ArchitectureInput {
  /** 媒体のラベル（Webアプリ / CLIツール など）。 */
  readonly mediums: readonly string[];
  readonly frontend: string;
  readonly backend: string;
  readonly database: string;
  readonly externalServices: readonly string[];
  readonly deployTarget: string;
}

/** 構成図を生成する。分かっている要素だけを線でつなぐ。 */
export function renderArchitecture(input: ArchitectureInput): string {
  const lines: string[] = ["flowchart LR", '    User(("利用者"))'];
  const known = (value: string): boolean =>
    value !== "" && !value.startsWith("（") && value !== "バックエンドは無い";

  const clients: string[] = [];
  input.mediums.forEach((medium, index) => {
    const id = nodeId("C", index);
    clients.push(id);
    lines.push(`    ${id}["${sanitizeLabel(medium)}"]`);
    lines.push(`    User --> ${id}`);
  });

  if (clients.length === 0) {
    lines.push('    C1["クライアント"]');
    lines.push("    User --> C1");
    clients.push("C1");
  }

  let last = clients;

  if (known(input.frontend)) {
    lines.push(`    FE["${sanitizeLabel(input.frontend)}"]`);
    for (const client of last) lines.push(`    ${client} --> FE`);
    last = ["FE"];
  }

  if (known(input.backend)) {
    lines.push(`    BE["${sanitizeLabel(input.backend)}"]`);
    for (const node of last) lines.push(`    ${node} --> BE`);
    last = ["BE"];
  }

  if (known(input.database)) {
    lines.push(`    DB[("${sanitizeLabel(input.database)}")]`);
    for (const node of last) lines.push(`    ${node} --> DB`);
  }

  input.externalServices.forEach((service, index) => {
    const id = nodeId("X", index);
    lines.push(`    ${id}["${sanitizeLabel(service)}"]`);
    for (const node of last) lines.push(`    ${node} --> ${id}`);
  });

  if (known(input.deployTarget)) {
    lines.push(`    %% デプロイ先: ${sanitizeLabel(input.deployTarget)}`);
  }

  return lines.join("\n");
}
