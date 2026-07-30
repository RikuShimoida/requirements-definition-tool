# requirements-definition-tool

質問に順番に答えるだけで、**要件定義ドキュメント一式**（README / CLAUDE.md / `docs/` 配下9ファイル）と、
GitHub にそのまま置けるリポジトリ初期ファイル（`.gitignore` / LICENSE）を生成する CLI ツールです。

> **ステータス**: MVP（CLI 版）完成。GitHub API 連携・Web UI は今後のフェーズ。

## できること

- 11 カテゴリの質問に対話形式で回答（`quick` / `standard` / `full` のプロファイル）
- 回答の途中保存・再開（1 問ごとに保存）
- 前の回答による質問の出し分け（条件分岐）と、機能・画面・エンティティの繰り返し入力
- 不足・矛盾の検出（MVP 機能が 0 件、MVP 機能が MVP 外に依存、など）
- 技術がわからなくても「未定」「おすすめしてほしい」を選べる（ルールベースで候補を提案）
- 回答から要件定義ドキュメント一式を生成（Mermaid の ER 図・画面遷移図・構成図を含む）
- 生成物の差分表示・上書き確認・手編集の保護

## 使い方

```bash
npm install
npm run build
npm install            # 初回は dist 生成後にもう一度（rdt の bin を張るため）

npx rdt new my-project     # プロジェクト作成 + 質問開始
npx rdt continue           # 中断から再開
npx rdt status             # 進捗と未決事項
npx rdt edit               # 回答を個別に修正
npx rdt check              # 不足・矛盾の確認のみ
npx rdt generate           # ドキュメント一式を生成
```

生成後は、出力ディレクトリで `git init && git add . && git commit` がそのまま通ります。

## 生成される成果物

```
README.md / CLAUDE.md / .gitignore / LICENSE
docs/
  requirements.md / product-overview.md / functional-requirements.md
  non-functional-requirements.md / screen-design.md / data-model.md
  architecture.md / deployment.md / development-plan.md
```

## 開発

TypeScript / Node.js 20+ / ESM。npm workspaces で `@rdt/core`（UI 非依存）と `@rdt/cli` に分離。
質問・検証ルール・推奨・出力テンプレートはすべて `templates/` 配下のデータで、ソースには埋め込みません。

```bash
npm run typecheck && npm run lint && npm test
```

設計の詳細は [docs/](docs/) と [CLAUDE.md](CLAUDE.md) を参照してください。

- [docs/initial-requirements.md](docs/initial-requirements.md) — 要件・機能要件・未決事項・MVP スコープ
- [docs/architecture-options.md](docs/architecture-options.md) — 媒体比較・技術選定・データ構造
- [docs/mvp-plan.md](docs/mvp-plan.md) — 実装フェーズ・完了条件・テスト方針

## ライセンスについての注意

生成される LICENSE のうち **MIT のみ全文を同梱**しています。Apache-2.0 / GPL-3.0 を選んだ場合は、
著作権表示と公式 URL の案内のみを出力します。公開前に公式の全文を追記してください
（生成時にも警告します）。
