/**
 * ライセンス雛形（templates/licenses/*.txt）を読み込む。
 * ファイル I/O は CLI の責務（W3）。
 */
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { LicenseId } from "@rdt/core";
import { resolveTemplatesRoot } from "./templates.js";

/** ライセンス本文の雛形を返す。見つからなければ null。 */
export function loadLicense(license: LicenseId): string | null {
  const path = join(resolveTemplatesRoot(), "licenses", `${license}.txt`);
  if (!existsSync(path)) return null;
  return readFileSync(path, "utf8");
}
