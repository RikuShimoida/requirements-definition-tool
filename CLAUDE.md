# CLAUDE.md — requirements-definition-tool

Claude Code がこのリポジトリで作業するときに読むドキュメント。

---

## 1. プロジェクトの目的

質問テンプレートに順番に回答すると、その回答をもとに**要件定義ドキュメント一式**（README.md / CLAUDE.md / `docs/` 配下9ファイル）と、
GitHub にそのまま置けるリポジトリ初期ファイルを生成するツール。

**現在のフェーズ: P9（AI 連携）完了。次は P10（Web UI）。**

> P9 で `rdt suggest`（AI 助言）が動く。**既定は無効。**ANTHROPIC_API_KEY があるときだけ Claude を呼ぶ。
> - `Enricher` インターフェースと `NullEnricher`（既定・無効）は **core**（`ai/enricher.ts`）。
>   core は AI を「呼ぶ」だけで実装を持たず、ネットワークにも触れない（許可された 3 つ目の境界）。
> - Claude 実装は独立パッケージ **`@rdt/ai`**（core + `@anthropic-ai/sdk` に依存）。
>   API 呼び出しは `Complete` 関数として注入し、テストは擬似関数で検証（ネットワーク不要）。
>   モデルは `claude-opus-4-8`、adaptive thinking。**API キーは環境変数からのみ。保存しない**（NF-S1）。
> - **助言は回答を書き換えない・生成物へ自動反映しない。**AI 生成であることを明示する（9-5）。
>   `--write` で `docs/ai-suggestions.md`（AI生成の注記つき）に保存。
> - **AI 無しで全機能が動くことをテストで担保**（NullEnricher / 9-4）。
> - 依存の向き: cli → ai、cli → core、ai → core。core → ai は無し。

> P8 で `rdt github create` / `rdt github issues` が動く（gh CLI へ委譲）。
> - `packages/github` は独立パッケージ。**core にも他にも依存しない**（GH1）。
>   gh/git の実行は注入された CommandRunner 経由（テストは偽ランナーで引数を検証）。
> - **トークンを持たない**。認証は gh に委ねる（GH2 / NF-S1）。
> - 実行前に必ず内容を提示して承認（GH3）。公開範囲の既定は private（GH4）。
> - 既存リポジトリは壊さない。force push・削除は未実装（GH5）。`--dry-run` あり（GH6）。
> - ProjectData → 実行内容（RepoPlan / Issue）への変換は cli 側（packages/cli/src/github/plan.ts）。
>   github パッケージは要件の中身を知らない。
> - 依存の向き: cli → github、cli → core。github → core は無し。

> P7 で MVP が完成。`rdt new/continue/edit/check/generate/status` が動く。
> - `rdt generate` は docs 11 ファイルに加え `.gitignore` と LICENSE を出す。
>   `.gitignore` は技術未選択でも `.env` 系を必ず含む（NF-S2）。
> - LICENSE は MIT のみ全文同梱。Apache-2.0 / GPL-3.0 は著作権表示＋公式URLの
>   案内のみで、生成時に「全文を追記せよ」と警告する（全文は未同梱 / U-14 の制約）。
> - `rdt edit` は カテゴリ→質問を選んで聞き直し、条件変化で増えた質問も続けて聞く。
> - 手編集検出: 生成ファイルのハッシュを project.generatedHashes に保存し、
>   再生成時にディスク内容と照合。手編集された更新ファイルは 1 つずつ上書き確認する。
>
> MVP ゴール（質問→ローカルに GitHub 配置可能な一式）を実機で確認済み:
> new→回答→推奨→チェック→generate→git commit が通し完走。ネットワーク不要。

> P6 で `rdt generate` が README / CLAUDE.md / docs 配下9ファイル（計11）を生成する。
> - 生成器（`generate/`）は core にあり**文字列を返すだけ**。書き込みは cli（W4）。
> - 出力 Markdown の本文は `templates/docs/*.eta`（Eta）。文言をコードに埋めない。
> - Mermaid（ER図・画面遷移図・構成図）は `generate/mermaid.ts` がテキスト生成。
>   識別子はサニタイズ。0 件のときは空文字を返し、テンプレート側で節を省く。
> - 未回答は「（未回答）」に統一（`generate/view.ts` の UNANSWERED）。
> - Eta の制御タグが残す空行で Markdown テーブルが壊れるため、`registry.ts` の
>   normalize でテーブル/箇条書きの行間空行を詰めている。テンプレート編集時は
>   生成物のテーブルが崩れていないか必ず目視する。
> - 生成日時は現在時刻でなく project.meta.updatedAt を使う（毎回差分が出るのを防ぐ）。
> - 生成物は**スナップショットテスト**で固定（generate.test.ts）。テンプレートを
>   変えたら `npm test -- generate -u` でスナップショットを更新し、差分を目視する。

> P5 で不足・矛盾の検出と技術推奨が動く。どちらもルールは YAML（`templates/checks/`,
> `templates/recommend/`）にあり、コードには「形」だけを持つ。
> - `rdt check` が指摘だけを出す（生成はしない）。エラーがあれば終了コード 1。
> - 回答完了後に「技術の提案 → チェック」を実行し、エラーが残るなら続行を確認する。
> - **該当ルールが無いときは推測で候補を作らない。**「提示できません」と返す（F-09）。
> - 検証ルールのコレクションは repeat 質問の ID で指す（例: `functional.features`）。
>
> P6 は生成器。core は**文字列を返すだけ**にし、書き込みは cli が行う（W4）。

> P4 で `templates/questions/` に 11 カテゴリすべてを整備した（01〜11）。
> standard で 39 問前後、full で 52 問前後。分岐で除外された質問は出題も集計もされない。
> How の技術質問は `allowUndecided` / `allowRecommend` を持ち、選ぶと
> `__undecided__` / `__recommend__` が保存される。**P5 の推奨エンジンはこの値を拾う。**
>
> テンプレート編集時の注意: YAML の値にコロン+空白（`例: xxx`）を含めるときは
> **必ずダブルクォートで囲む**（囲まないと構文エラーになる）。

> P3 までで条件分岐・繰り返し・choicesFrom・テンプレート差分検出が動く。
> - 条件式の評価は `flow/condition.ts`（宣言的・`eval` 不使用）。
> - `flow/planner.ts` が条件と依存順（pending）を解決。除外された質問は進捗の分母から外れる。
> - `repeat` は CLI の `ui/prompt.ts` の `askRepeat`（追加/編集/削除/完了、min/max、@siblings）。
> - `rdt continue` はテンプレート変更（質問の追加/削除）を検出して知らせる。
>
> **CLI の対話は自動テストしていない**（計画 TS5）。core のロジックは単体テストで厚く覆う。
> 対話の動作確認は手動チェックリスト（docs/mvp-plan.md §5.4）で行う。
>
> P4 は主にコンテンツ作業: `templates/questions/` に 02〜11 のカテゴリ YAML を書く。
> スキーマは `packages/core/src/schema/question.ts`。書いたら loader.test.ts の実テンプレート検証が通ること。

作業を始める前に必ず読むこと:

| ドキュメント | 内容 |
|---|---|
| [docs/initial-requirements.md](docs/initial-requirements.md) | 要件・機能要件（F-01〜F-19）・非機能要件・**決定事項と未決事項** |
| [docs/architecture-options.md](docs/architecture-options.md) | 採用アーキテクチャ・技術選定の理由・データ構造案・**却下した選択肢** |
| [docs/mvp-plan.md](docs/mvp-plan.md) | 実装フェーズ P0〜P10・**各フェーズの完了条件**・テスト方針 |

---

## 2. ディレクトリ構成

```
.
├── packages/
│   ├── core/          @rdt/core — UI 非依存のコアロジック
│   │   └── src/
│   │       ├── index.ts        ★ 公開 API はここだけ
│   │       └── *.test.ts       テストはソースと同居
│   ├── cli/           @rdt/cli — CLI（core / github の利用者。bin: rdt）
│   │   └── src/
│   │       ├── index.ts
│   │       └── github/plan.ts  ProjectData → GitHub 実行内容への変換
│   ├── github/        @rdt/github — GitHub 連携（gh CLI 委譲。core 非依存）
│   │   └── src/index.ts
│   └── ai/            @rdt/ai — AI 補完（Claude API。既定は無効。core に依存）
│       └── src/index.ts
├── templates/         コードではなくデータ
│   ├── questions/     質問テンプレート（11カテゴリ）
│   ├── checks/        不足・矛盾の検出ルール
│   ├── recommend/     技術推奨の決定表
│   └── docs/          出力 Markdown のテンプレート（P6 で追加）
├── docs/              設計ドキュメント
├── tsconfig.base.json 共通コンパイラ設定
├── tsconfig.check.json 型チェック専用（テスト含む・@rdt/core をソースへ解決）
└── vitest.config.ts
```

将来 `packages/web`（P10）を追加する。

---

## 3. 使用技術

| 領域 | 採用 |
|---|---|
| 言語 | TypeScript 7 / Node.js 22（`>=20`）/ **ESM** |
| モノレポ | npm workspaces |
| CLI | commander、@inquirer/prompts（P2 で導入予定） |
| テンプレート定義 | YAML（P1 で導入予定） |
| スキーマ検証 | zod（P1 で導入予定） |
| ドキュメント生成 | Eta |
| テスト | Vitest |
| Lint / Format | Biome |
| GitHub 連携 | `gh` CLI へ委譲（`@rdt/github`） |

> TypeScript 7 では `baseUrl` が使えない。`paths` は `./` 始まりの相対パスで書くこと。

---

## 4. 実行コマンド

| コマンド | 内容 |
|---|---|
| `npm install` | 依存インストール（`dist` が無い状態では `rdt` の bin が張られないため、初回ビルド後に再実行する） |
| `npm run typecheck` | 型チェック（テスト含む全ソース） |
| `npm run lint` | Biome チェック |
| `npm run lint:fix` | Biome 自動修正 |
| `npm test` | Vitest 実行 |
| `npm run build` | core → cli の順にビルド |
| `npx rdt --version` | CLI の動作確認 |

**変更後は最低限 `npm run typecheck && npm run lint && npm test` を通すこと。**

---

## 5. コーディング規約

- **Biome に従う**（スペース2、ダブルクォート、行幅100）。整形は `npm run lint:fix` に任せ、手で整えない。
- ESM のため、相対 import には**必ず `.js` 拡張子**を付ける（`./version.js`）。ソースは `.ts` でも import は `.js`。
- 公開 API は `packages/core/src/index.ts` からのみ export する。
- コメントは日本語。**「何をしているか」ではなく「なぜそうしたか」**を書く。
- 型は `strict` 前提。`any` を使わない。`noUncheckedIndexedAccess` が有効なので配列アクセスは `undefined` を考慮する。

---

## 6. アーキテクチャの制約（最重要）

### 依存の向きは一方向

```
cli → core        （core → cli は禁止）
cli → github      （core → github も禁止）
```

### core に持ち込んではいけないもの

| 禁止 | 理由 |
|---|---|
| 対話ライブラリ（`@inquirer/prompts` 等） | 将来 Web UI から core を再利用できなくなる |
| ファイル I/O（`node:fs`）・`node:child_process`・`node:readline` | 同上。生成器は**文字列を返すだけ**にし、書き込みは cli が行う |
| `console.log` などの直接出力 | 結果は戻り値で返す |
| 例外による制御フロー | 検証エラーは型付きの結果で返す |

**これらは [packages/core/src/boundary.test.ts](packages/core/src/boundary.test.ts) で機械的に検査している。**
テストが落ちたら、回避せず設計を見直すこと。

### 抽象化してよい境界は3つだけ

1. `core` ↔ UI（CLI / Web）
2. `core`（生成） ↔ `github`（連携）
3. `core` ↔ AI 補完（`Enricher`。既定は無効実装）

**これ以外の抽象化（DB アダプタ、ロガー抽象、プラグイン機構）を作らない。** 必要になってから足す。

---

## 7. セキュリティ上の禁止事項

| # | 禁止 |
|---|---|
| 1 | API キー・GitHub トークンをコードや設定ファイルに書かない。**ツール自身が保持しない** |
| 2 | 質問テンプレートの条件式評価に `eval` / `Function` を使わない。**宣言的な構造のみ** |
| 3 | 生成する `.gitignore` から `.env` 系を外さない |
| 4 | GitHub への操作（P8）は、**実行内容を提示して承認を得てから**行う |
| 5 | 既存ファイルの上書き・削除は、差分を提示して確認を取ってから行う |

---

## 8. テスト方針

- **`core` を厚く、`cli` を薄く。** ロジックは core に集中させる。
- テストは `packages/*/src/**/*.test.ts` に**ソースと同居**させる。ビルド対象からは除外される。
- 生成物（Markdown / Mermaid）は**スナップショットテスト**で固定する。
- 検証ルールは「**発火する入力**」と「**発火しない入力**」の両方をテストする。
- **カバレッジ率を目標にしない。**重要な経路を確実に押さえる。

---

## 9. Claude Code が作業するときの注意事項

1. **フェーズを飛ばさない。** 現在のフェーズは §1 に書いてある。先のフェーズの機能を先回りして作らない。
2. **完了条件で判定する。** [docs/mvp-plan.md §4](docs/mvp-plan.md#4-各フェーズの完了条件) に各フェーズの完了条件がある。「実装した」ではなく「これができる」で確認する。
3. **未決事項を勝手に確定しない。** [docs/initial-requirements.md §7.2](docs/initial-requirements.md#72-未決事項) に未決の一覧がある。判断が必要なら聞く。仮定を置くなら「仮定」と明記する。
4. **質問文・ドキュメント本文をソースコードに埋め込まない。** すべて `templates/` 配下のデータとして持つ。これは本ツールの中心的な設計要件。
5. **`docs/` 配下の設計ドキュメントは、決定が変わったら更新する。** 実装とドキュメントを乖離させない。
6. **既存ファイルは必ず読んでから変更する。**
7. **エラー・未完了・スキップした項目を隠さず報告する。**
8. 実行したコマンドと結果を報告する。
