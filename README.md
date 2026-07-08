# pitch-form-analyzer

少年〜アマチュア投手向けの **純粋な投球フォーム分析アプリ**（プロ比較なし）。
最新の野球バイオメカニクス理論を、単眼2Dカメラの信頼度制約の中で**誠実に**実装する。

> 前身 `parallel-agent-team` の「大谷/山本コピー度」から、
> 「**理想レンジとの差 + メカニクス・レビュー + 効率 + ワークロード安全**」へ転換。

## Status: M0+M1 実装完了（2026-07-05）、core end-to-end 動作

- 設計書: [docs/design.md](docs/design.md) v2（Codex 合議反映済み）
- リサーチ: [research/](research/) 4 レポート（指標/リスク/2D信頼性/資産棚卸し）
- Codex 合議: [docs/codex-reviews/2026-07-04-design-review.md](docs/codex-reviews/2026-07-04-design-review.md)

### 実装済み（core、46 ユニットテスト pass / tsc clean）
- **層0 安全ゲート** (`core/scoring/safetyGate.ts`): 痛みゲート + 撮影品質ゲート
- **層A ワークロード** (`core/scoring/workloadScore.ts`): MLB Pitch Smart 公式値検証済み (`core/data/pitchSmart.ts`)
- **イベント検出** (`core/detection/`): pose-estimation-lab v1.4.0 の phaseDetector を配線
- **Tier A 指標** (`core/metrics/tierA.ts`): 体幹前傾 / 踏み出し膝屈曲・伸展 / ストライド長（youth/成人切替、出典付き理想レンジ）
- **オーケストレータ** (`core/analyze.ts`): 三層を優先順に束ねて `AnalysisOutput` を返す

### 未実装（正直に suppressed で返す）
- 層B Review サブスコア（early-opening 等）→ M3
- 層B Efficiency サブスコア → M2
- UI（React）→ M1 UI 以降
- 身長キャリブレーション UI → M5

## 設計の3本柱

1. **理想レンジ判定** — 各指標が文献の健全レンジ内か（youth/成人で自動切替）
2. **メカニクス・レビューポイント** — 2Dで観測できる要注意パターン（非医療的表現）
3. **効率スコア** — エネルギー伝達の効率

## 誠実性の原則（設計の背骨）

- **2Dで測れないものを測れたフリをしない**（信頼度 3 Tier で明示）
- **youth に成人 norm を当てない**（ストライド長 youth 66% vs 成人 83%）
- **傷害を煽らない**（集団統計を個人に外挿しない、子供にアラーム出さない）
- **ワークロード（投球数）を予防の主エンジンに**（youth は投球数×疲労が支配的）

## 三層スコアモデル（Codex 合議で確立）

```
層0: 安全ゲート（痛みチェック + 撮影品質）★全スコアをオーバーライド
層A: ワークロード・ステータス（Pitch Smart、映像不要、予防の主エンジン）
層B: メカニクス・レビューポイント（2D映像、Review + Efficiency サブスコア）
```

## 撮影モードの分離（Codex 合議・中核修正）

矢状面（横）と回転（正面/斜め）は同じ1台で両立しない：
- **Sagittal（既定）**: 体幹前傾・膝・ストライド・leg block が高信頼。ETR は参考シグナル
- **Rotation（2台目/斜め）**: early-opening/ETR・体幹回転を高信頼に昇格

## 技術基盤

- **イベント検出**: [pose-estimation-lab](../pose-estimation-lab/) v1.4.0 の phaseDetector を流用（FC/release/mer 等）
- **姿勢推定**: MediaPipe Pose 33ランドマーク（ブラウザ完結）
- **アーキ**: Tauri 非依存の `core/` を維持（退路設計、md-viewer 教訓）

## ディレクトリ

```
core/       # プラットフォーム非依存の純ロジック（検出・指標・スコア）
src/        # React UI
research/   # 設計根拠（4 ワーカー成果）
docs/       # design.md + codex-reviews
dev/        # 開発専用（GroundTruthLabeler 等、本番非搭載）
```

## 次のステップ（実装ロードマップ）

| Phase | 内容 |
|---|---|
| **M0** | 安全ゲート + ワークロード（映像なしで完結、予防の主エンジンを最初に） |
| M1 | lab phaseDetector 配線 + Tier A 指標3つ + IdealRangeGauge |
| M2 | Efficiency サブスコア + Radar |
| M3 | early-opening 複合（撮影モード連動）+ ReviewPoints |
| M4 | 不確実性伝播 + マルチピッチ |
| M5 | youth/成人切替 + 身長キャリブレーション + 撮影モード UI |
| M6 | 検証（GroundTruthLabeler 流用） |

詳細は [docs/design.md §8](docs/design.md) 参照。
