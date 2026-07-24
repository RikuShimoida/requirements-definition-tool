/**
 * 検証結果（指摘）の表示。
 *
 * 色だけに頼らず記号とラベルを併記する（NF-X1）。
 */
import type { Finding } from "@rdt/core";
import pc from "picocolors";
import { dim, heading, info } from "./report.js";

const LABELS = {
  error: { mark: "✗", text: "エラー", paint: pc.red },
  warn: { mark: "!", text: "警告", paint: pc.yellow },
  info: { mark: "i", text: "参考", paint: pc.cyan },
} as const;

/** 指摘を重い順に表示する。件数を返す。 */
export function reportFindings(findings: readonly Finding[]): void {
  if (findings.length === 0) {
    heading("チェック結果");
    info(`${pc.green("✓")} 指摘はありません。`);
    return;
  }

  const counts = {
    error: findings.filter((f) => f.severity === "error").length,
    warn: findings.filter((f) => f.severity === "warn").length,
    info: findings.filter((f) => f.severity === "info").length,
  };

  heading(`チェック結果（エラー ${counts.error} / 警告 ${counts.warn} / 参考 ${counts.info}）`);

  for (const finding of findings) {
    const label = LABELS[finding.severity];
    info(`${label.paint(`${label.mark} [${label.text}]`)} ${finding.message}`);
    if (finding.hint) dim(`    → ${finding.hint}`);
    if (finding.relatedQuestions.length > 0) {
      dim(`    関係する質問: ${finding.relatedQuestions.join(", ")}`);
    }
  }
}
