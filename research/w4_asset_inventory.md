# W4 既存資産棚卸し — pitch-form-analyzer

対象2コードベースを全ファイル Read して評価。新アプリの方針（プロ比較を外し、理想レンジ＋傷害リスクスコアで純粋分析）に照らして「流用 / 改修 / 破棄」を判定した。

作成: 2026-07-04

---

## 1. 要約

- **中核ロジックはほぼ再利用可能。** メトリクス算出（`poseAnalyzer.calculateMetrics`）、MediaPipe統合（`usePoseDetection`）、フェーズ検出（lab `phaseDetector` v1.4.0）、描画ユーティリティ（`frameCapture` / `PoseCanvas`）は新アプリでもそのまま基盤になる。
- **プロ比較への依存は明確に分離できる。** `referenceData.ts`（プロ選手の目標値）と `poseComparator.ts`（vs参照値の差分＋フィードバック文）と `PitcherSelector` / `MetricsChart` / `ScoreDisplay` の一部は破棄。ただし `poseComparator` の severity/tolerance/日本語フィードバック文の構造は「理想レンジ判定」へ改修流用できる骨格として価値がある。
- **最大の注意点＝フェーズ検出器が2系統ある。** parallel-agent-team 側の `usePoseDetection` フックが呼ぶのは**旧** `phaseDetector.ts`（signature `detectPitchingPhases(frames, handedness)` → `PhaseDetectionResult`、`ml-savitzky-golay` 依存、780行）。lab の **v1.4.0** は signature も出力型も別物（`detectPitchingPhases(input: DetectorInput)` → `DetectorOutput`、依存ゼロ）。新アプリは lab v1.4.0 を正とし、フックの配線を書き換える必要がある。
- **2D信頼度の階層に注意。** 画面内2D距離ベースの指標（体幹傾き・肩傾き・肘高・脚上げ高・ストライド幅）は横アングル前提でそこそこ信頼できるが、`hipShoulderSep`（腰-肩の分離）は本来3Dねじれ量であり2D近似では信頼度が低い。傷害リスクスコアの重み付けで扱いを分けるべき。

---

## 2. 資産別評価表

| ファイル / 関数 | 判定 | 用途 | 注意点 |
|---|---|---|---|
| `pose-estimation-lab/src/phaseDetector.ts` (v1.4.0) | **流用** | 5フェーズ検出の正本 | 依存は `motionWindow.ts` / `types.ts` のみ（外部npm不要）。`DetectorInput`/`DetectorOutput` 型。`.js` 拡張子付きimport（ESM/NodeNext想定）。`fixture-calibrated`＝n=1較正で汎化保証なしを継承 |
| `pose-estimation-lab/src/motionWindow.ts` | **流用** | 手首速度ピークで実投球区間を切出し | 2D距離（z除外）。lab phaseDetector が前提とする前処理。そのまま |
| `pose-estimation-lab/src/types.ts` | **流用（正本化）** | Landmark/Frame/Anchor/LM index 定義 | 新アプリの型の土台にする。`LM`定数・`VISIBILITY_THRESHOLD` 込み。parallel側 `types/index.ts` と `LM` が重複するので統一が必要 |
| `parallel/utils/poseAnalyzer.ts` → `calculateMetrics` | **流用** | 7メトリクス算出（下記§3） | MediaPipe座標系(y下向き正)前提。`handedness`で腕/脚を選択。新アプリの計測コアそのもの |
| `parallel/utils/poseAnalyzer.ts` → `detectPhase` | **破棄** | 単フレームのヒューリスティック位相判定 | lab の時系列 anchor 検出（v1.4.0）に劣る。閾値ベタ書き。lab側に置換 |
| `parallel/utils/poseAnalyzer.ts` → `POSE_CONNECTIONS` / `angle3` / `midpoint` | **流用** | 骨格描画接続・角度・中点ヘルパ | 描画と計測で共用。純関数、依存なし |
| `parallel/hooks/usePoseDetection.ts` | **改修** | 動画→ランドマーク抽出（MediaPipe統合の中核） | 後述の配線問題あり。VIDEOモードの累積timestampオフセット処理・GPU delegate・33msサンプリングは秀逸で流用。CDN URL（WASM/model）依存＝オフライン化なら要ローカル配置 |
| `parallel/utils/frameCapture.ts` (`computeCropBox`/`drawOverlay`) | **流用** | 全身クロップ＋注目LMグロー描画 | 純関数。スナップショット生成で再利用 |
| `parallel/utils/phaseAnchors.ts` | **破棄（or参考）** | 旧anchor検出（フォールバック用） | lab v1.4.0 が上位互換。残すと二重管理。参照実装として保管のみ |
| `parallel/utils/phaseDetector.ts` (旧, 780行) | **破棄** | 旧フェーズ検出 | `ml-savitzky-golay` 依存。lab v1.4.0 に置換。※フックが今これを呼んでいる点に注意（配線書換必須） |
| `parallel/utils/poseComparator.ts` | **改修** | severity判定＋日本語フィードバック生成 | vs参照値ロジックは破棄。だが tolerance テーブル・`severity()`・`buildFeedback()` の high/low2文構造は「理想レンジ逸脱」判定へ転用価値大。参照値→理想レンジ[min,max]に置換 |
| `parallel/data/referenceData.ts` | **破棄** | プロ選手の目標メトリクス | 比較専用。新アプリの方針で完全に不要。ただし理想レンジの初期値ソースとして数値だけ参考可 |
| `parallel/components/VideoUploader.tsx` | **流用** | 動画D&D＋利き手選択 | 依存は `Handedness` 型のみ。ほぼそのまま |
| `parallel/components/PoseCanvas.tsx` | **流用** | 骨格オーバーレイ描画 | `POSE_CONNECTIONS`/`LM`/`PHASE_LABELS_JA` に依存。フェーズラベル表示部は新フェーズ体系に合わせ微修正 |
| `parallel/components/FrameScrubber.tsx` | **改修** | タイムライン＋フェーズ色バー＋キーフレームJump | `PitchingPhase` enum（6値）依存。lab の5アンカー/5レンジ体系に合わせて色・キーフレーム定義を再マップ |
| `parallel/components/MetricsChart.tsx` | **改修** | 指標の横バー可視化 | 現状「ユーザー vs 参照値マーカー」。参照マーカーを外し「理想レンジ帯＋現在値マーカー」に描き替え。骨格は流用可 |
| `parallel/components/ScoreDisplay.tsx` | **改修** | 総合スコア円＋critical/warning集計 | スコア源をvs参照から傷害リスクスコアへ差替。表示UI（色・ラベル閾値）は流用 |
| `parallel/components/FeedbackPanel.tsx` | **改修** | フェーズ別フィードバック一覧＋スナップショット | `ReferencePitcher`/`ComparisonResult` 依存を外し、レンジ逸脱フィードバック型に置換 |
| `parallel/components/PitcherSelector.tsx` | **破棄** | プロ選手選択UI | 比較専用。新方針で不要 |
| `parallel/components/GroundTruthLabeler.tsx` (510行) | **流用（開発用）** | 手動GTラベリングツール（5フェーズ） | 既に lab の5フェーズ体系（legKickPeak/footLand/mer/release/followThrough）に整合。検出器チューニング/検証に有用。本番UIには載せない開発ツールとして保持 |
| `parallel/App.tsx` | **改修（骨組み参考）** | 全体オーケストレーション | 参照選手state・compareWithReference呼出を除去。タブ構成/状態遷移は雛形として参考 |
| `parallel/utils/validatePhaseDetection.ts` | **流用（検証用）** | GT突合の検証スクリプト | 検出器の回帰検証に。要中身確認（今回未読）だが検証資産として保持推奨 |

---

## 3. poseAnalyzer.ts メトリクス関数一覧（`calculateMetrics`）

MediaPipe座標系: (0,0)左上・y下向き正・正規化[0,1]。全て**単フレーム**の計算。横（一塁/三塁側）アングル前提。

| メトリクス | 何を計算 | 式の要点 | 2D信頼度の所感 |
|---|---|---|---|
| `trunkTilt` | 体幹前傾角(°) | 腰中心→肩中心ベクトルと鉛直上との角度(`angle3`) | 中〜高。横アングルなら前傾はよく出る。正面/斜めだと過小評価 |
| `shoulderTilt` | 肩ラインの高低差(%) | `(左肩y - 右肩y)*100` | 中。左右肩のy差のみ。奥行き回転を拾えず、体の向きに敏感 |
| `elbowHeight` | 肘が肩より上か(%) | `(投肩y - 投肘y)*100` | 中〜高。上下関係は2Dで比較的安定 |
| `legKickHeight` | 脚上げ高＝膝が腰より上(%) | `(踏出股関節y - 踏出膝y)*100` | 中〜高。縦方向は2Dで安定。カメラ高さで系統誤差 |
| `strideLength` | ストライド幅＝両足水平距離(%) | `abs(踏出足x - 軸足x)*100` | 中。横アングルで良好だが奥行き成分を落とすため斜めだと過小 |
| `armAngleAtRelease` | リリース腕角度(°) | 腰中心→投肩→投手首の角度(`angle3`) | 中。アームスロット近似。前後(z)方向の腕の伸びは2Dで潰れる |
| `hipShoulderSep` | ヒップ-ショルダー分離(°) | 腰ライン角と肩ライン角の差(atan2) | **低。** 本質は体幹の3Dねじれ。2Dの左右ライン角度差では回旋を正しく取れない。傷害リスク指標では重みを下げるか3D(z)併用を検討 |

補足: 全て `NormalizedLandmark` を引数に取る純関数。`visibility` ガードは `calculateMetrics` 内では未適用（呼び出し側で低visibilityフレームを弾く設計）。傷害リスクスコア化の際は各メトリクスに visibility 由来の信頼度重みを掛けるのが望ましい。

---

## 4. 新プロジェクト推奨ディレクトリ構成案

```
pitch-form-analyzer/
├── src/
│   ├── core/                      # UI非依存の解析ロジック（テスト可能な純TS）
│   │   ├── types.ts               # ← lab/types.ts を正本化（Landmark/Frame/LM/Anchor）
│   │   ├── motionWindow.ts        # ← lab そのまま流用
│   │   ├── phaseDetector.ts       # ← lab v1.4.0 そのまま流用（正本）
│   │   ├── metrics.ts             # ← poseAnalyzer.calculateMetrics + angle3/midpoint 抽出
│   │   ├── poseConnections.ts     # ← POSE_CONNECTIONS 分離
│   │   ├── idealRange.ts          # ★新規: メトリクス別 理想レンジ[min,max] 定義
│   │   └── injuryRisk.ts          # ★新規: レンジ逸脱→傷害リスクスコア算出（poseComparator の severity/feedback 骨格を改修移植）
│   ├── mediapipe/
│   │   └── usePoseDetection.ts    # ← 改修流用（配線を lab phaseDetector に張替、モデルはローカル配置検討）
│   ├── render/
│   │   └── frameCapture.ts        # ← computeCropBox/drawOverlay 流用
│   ├── components/
│   │   ├── VideoUploader.tsx      # 流用
│   │   ├── PoseCanvas.tsx         # 流用（ラベル微修正）
│   │   ├── FrameScrubber.tsx      # 改修（5アンカー体系へ）
│   │   ├── RangeChart.tsx         # ← MetricsChart 改修（理想レンジ帯＋現在値）
│   │   ├── RiskScoreDisplay.tsx   # ← ScoreDisplay 改修（傷害リスク）
│   │   └── FeedbackPanel.tsx      # 改修（レンジ逸脱フィードバック）
│   ├── dev/
│   │   ├── GroundTruthLabeler.tsx # 開発用（本番UI非搭載）
│   │   └── validatePhaseDetection.ts
│   ├── App.tsx                    # 改修（比較state除去）
│   └── main.tsx
├── public/models/                 # ★MediaPipe .task / wasm をローカル配置（オフライン/CDN依存排除）
└── research/
    └── w4_asset_inventory.md      # 本ファイル
```

### 破棄リスト（新リポに持ち込まない）
- `data/referenceData.ts`（プロ目標値）
- `components/PitcherSelector.tsx`
- `utils/phaseDetector.ts`（旧780行版）／`utils/phaseAnchors.ts`（lab v1.4.0で代替）
- `poseAnalyzer.detectPhase`（時系列検出に置換）
- `poseComparator.compareWithReference` / `calcOverallScore`（vs参照ロジック本体）

### 分離して改修活用
- `poseComparator` の `TOLERANCE` テーブル・`severity()`・`buildFeedback()` の high/low 2文構造 → `injuryRisk.ts` / `FeedbackPanel` の理想レンジ判定へ移植。

---

## 5. 流用時の技術的注意点

1. **フェーズ検出器の型・配線不整合（最重要）**: `usePoseDetection` は旧 `phaseDetector.ts`（`detectPitchingPhases(frames, handedness)` → フラットな `PhaseDetectionResult { legKickPeak:number, ..., confidences }`）を呼ぶ。lab v1.4.0 は `detectPitchingPhases(input: DetectorInput{frames,handedness,sampleRate,pitchType?})` → `DetectorOutput{anchors, ranges, warnings, meta}`。**フックの呼出し・戻り値展開を全面書換**が必要。`pitchType` を渡さないと 'set' 既定＋warning が出る仕様。
2. **型の二重定義**: lab `types.ts` と parallel `types/index.ts` に `LM` / `NormalizedLandmark` / `PoseFrame` が別定義で存在。parallel の `PoseFrame` は `phase`/`metrics` を内包、lab は `landmarks`/`timestamp` のみ。**core/types.ts に一本化**し、UI用の拡張フィールドは別インタフェースで合成する。
3. **モジュール解決**: lab は import に `.js` 拡張子付き（NodeNext/ESM）。parallel はバンドラ解決（拡張子なし）。tsconfig の `moduleResolution` を揃える必要あり。
4. **外部依存**: lab側は npm外部依存ゼロ（自前 smooth3/quantile）。旧phaseDetectorは `ml-savitzky-golay` に依存＝破棄すれば依存も1つ減る。MediaPipe は `@mediapipe/tasks-vision@0.10.14`。
5. **CDN依存**: `usePoseDetection` が WASM/モデルを jsdelivr / storage.googleapis.com から取得。会社環境/オフライン運用なら `public/models/` にローカル配置＋URL差替を推奨。
6. **サンプリングレート**: フックは33ms(≈30fps)固定。ただし lab phaseDetector は `sampleRate<60` で「MER↔release識別が不安定」と警告。傷害リスクの精度を上げるなら60fps動画＋サンプリング間隔見直しを検討。
7. **座標系前提**: 全メトリクスが MediaPipe正規化座標(y下向き)・横アングル前提。撮影ガイド（横から/カメラ高さ腰程度）を UI で明示しないと `strideLength` / `hipShoulderSep` が系統的にブレる。

---

## 流用できる中核資産3点

1. **lab `phaseDetector.ts` v1.4.0 + `motionWindow.ts` + `types.ts`**（外部依存ゼロの5フェーズ検出パイプライン。正本として core にそのまま搭載）
2. **`poseAnalyzer.calculateMetrics`（7メトリクス算出）+ `angle3`/`midpoint`/`POSE_CONNECTIONS`**（計測コア。理想レンジ判定の入力を生む純関数群）
3. **`usePoseDetection` フック + `frameCapture`**（MediaPipe VIDEOモード統合＝動画→ランドマーク抽出＋クロップ描画。フェーズ検出の配線だけ lab v1.4.0 に張替えれば流用可）
