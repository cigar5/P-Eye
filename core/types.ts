/**
 * pitch-form-analyzer コア型定義（設計スケルトン）
 *
 * 設計書: docs/design.md v2（Codex 合議反映）
 * 実装は次回セッション M0 から。本ファイルは型契約の確定版スケルトン。
 *
 * 設計の背骨:
 *   - 三層スコア（層0 安全 / 層A ワークロード / 層B フォーム）
 *   - 撮影モード分離（Sagittal / Rotation）で指標 confidence を動的化
 *   - 2Dで測れないものを測れたフリをしない（Tier + ValidationStatus）
 */

// ─────────────────────────────────────────────────────────────
// 入力（pose-estimation-lab v1.4.0 と互換）
// ─────────────────────────────────────────────────────────────

export interface NormalizedLandmark {
  x: number;
  y: number;
  z: number;
  visibility?: number;
}

export interface PoseFrame {
  landmarks: NormalizedLandmark[];
  timestamp: number;
}

export type Handedness = 'right' | 'left';

/** 撮影モード。指標ごとの信頼度を動的に変える（design §5A） */
export type CaptureMode = 'sagittal' | 'rotation';

/** 年齢カテゴリ。理想レンジを切り替える（design §2、ストライド長 youth 66% vs 成人 83%） */
export type AgeCategory = 'youth' | 'adult';

// ─────────────────────────────────────────────────────────────
// 信頼度の格付け（design §2.1）
// ─────────────────────────────────────────────────────────────

/** 2D計測の信頼度 Tier */
export type MetricTier = 'A' | 'B' | 'C';

/** 撮影モード整合を加味した実効信頼度 */
export type EffectiveConfidence = 'high' | 'medium' | 'low' | 'suppressed';

// ─────────────────────────────────────────────────────────────
// 層0: 安全ゲート（design §3, §6.1）— 全スコアをオーバーライド
// ─────────────────────────────────────────────────────────────

export interface SafetyGateInput {
  /** 肘/肩の痛み・しびれ・速度低下・異常な張りの申告 */
  hasPain: boolean;
  painDetail?: string;
}

export interface CaptureQuality {
  cameraMode: CaptureMode;
  fps: number;
  fullBodyInFrame: boolean;
  frontLegCameraSide: boolean; // 踏み出し脚がカメラ側か（オクルージョン回避）
  meanLandmarkVisibility: number;
  motionBlurSuspected: boolean;
  /** 総合判定。false なら該当スコアを抑制 */
  passed: boolean;
  issues: string[];
}

export interface SafetyGateResult {
  /** true なら分析を止め休養/相談を促す（フォームスコアリング続行しない） */
  blockAnalysis: boolean;
  reason?: string;
  captureQuality: CaptureQuality;
}

// ─────────────────────────────────────────────────────────────
// 層A: ワークロード（design §3）— 映像不要・予防の主エンジン
// ─────────────────────────────────────────────────────────────

export interface WorkloadInput {
  ageYears: number;
  pitchCountToday: number;
  restDaysSinceLast: number;
  fatigueSelfReport?: 'none' | 'mild' | 'moderate' | 'high';
  /** コンテキスト（design §3 v2追加） */
  throwsYearRound?: boolean;
  alsoCatcher?: boolean;
  rapidGrowth?: boolean;
  priorInjury?: boolean;
}

export interface WorkloadStatus {
  /** Pitch Smart 年齢別上限に対する割合 */
  pitchCountRatio: number;
  dailyLimit: number;
  requiredRestDays: number;
  restSufficient: boolean;
  contextFlags: string[];
  /** 'ok' | 'caution' | 'over' */
  level: 'ok' | 'caution' | 'over';
}

// ─────────────────────────────────────────────────────────────
// 指標（層B、design §2.2）
// ─────────────────────────────────────────────────────────────

export type MetricKey =
  | 'trunkForwardTilt' // Tier A（release）
  | 'leadKneeFlexionFC' // Tier A（foot contact）
  | 'leadKneeExtensionRelease' // Tier A（release、伸展方向が良い）
  | 'strideLength' // Tier A（%身長、youth/adult 切替）
  | 'trunkLateralTilt' // Tier B
  | 'armSlot' // Tier B
  | 'legLiftHeight' // Tier B（理想%未確立、相対ブレのみ）
  | 'earlyOpening' // Tier B/C（ETR+timing 複合、撮影モード依存）
  | 'armLag' // Tier B（FC 時の肘下がり）
  | 'frontFootPosition' // Tier B
  | 'hipShoulderSeparation' // Tier C（順序のみ）
  | 'releaseConsistency' // Tier C（相対ブレ、マルチピッチ）
  | 'kinematicSequence'; // Tier C→高fps専用

export interface IdealRange {
  min: number;
  max: number;
  unit: string;
  /** 出典（design の research 由来） */
  source: string;
}

export interface MetricResult {
  key: MetricKey;
  tier: MetricTier;
  /** 実測値。撮影モード外・低信頼で null（数値を出さない） */
  value: number | null;
  idealRange: IdealRange | null;
  /** 理想レンジ内か。null = 判定に足る信頼度なし */
  inRange: boolean | null;
  effectiveConfidence: EffectiveConfidence;
  /** UI 表示ラベル（「参考」「早期開きの可能性」等） */
  displayNote?: string;
}

// ─────────────────────────────────────────────────────────────
// 層B: スコア（design §3）— Review と Efficiency を分離
// ─────────────────────────────────────────────────────────────

export interface SubScore {
  /** 0..1。低信頼で抑制されうる（design §3.1 不確実性の伝播） */
  score: number | null;
  contributors: Array<{ key: MetricKey; weight: number; normalizedDeviation: number | null }>;
  suppressed: boolean;
  suppressReason?: string;
}

export interface FormAnalysis {
  /** メカニクス・レビュー（旧 Risk を非医療化） */
  review: SubScore;
  efficiency: SubScore;
  metrics: MetricResult[];
  /** 単発か複数球か。単発はリスク/トレンド言語を出さない（design §3.4） */
  pitchCount: number;
  trendEligible: boolean;
}

// ─────────────────────────────────────────────────────────────
// 統合出力
// ─────────────────────────────────────────────────────────────

export interface AnalysisOutput {
  safety: SafetyGateResult;
  workload: WorkloadStatus | null;
  /** safety.blockAnalysis または撮影品質不合格なら null */
  form: FormAnalysis | null;
  warnings: string[];
  meta: {
    captureMode: CaptureMode;
    ageCategory: AgeCategory;
    analyzerVersion: string;
  };
}
