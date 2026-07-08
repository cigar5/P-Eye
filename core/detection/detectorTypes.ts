/**
 * Pose Estimation Lab 型定義
 *
 * 投球フェーズ検出の入出力契約。
 * 5-phase model (Codex review 2026-05-11): Balance / Stride / ArmTiming / Release / Finish
 *
 * v1.4.0 (rebuild-review 2026-06): 過大主張の撤回 + 頑健性ガード
 *   - ValidationStatus: 'validated' → 'fixture-calibrated'（n=1 凍結データの実態を反映）
 *   - PhaseAnchor に lowVisibility フラグ
 *   - DetectorOutput.meta に effectiveSampleRate / pitchTypeProvided
 */

// ─────────────────────────────────────────────────────────────
// 入力: MediaPipe Pose ランドマーク時系列
// ─────────────────────────────────────────────────────────────

export interface NormalizedLandmark {
  x: number;
  y: number;
  z: number;
  visibility?: number;
}

export interface PoseFrame {
  /** MediaPipe Pose の 33 ランドマーク */
  landmarks: NormalizedLandmark[];
  /** タイムスタンプ（秒） */
  timestamp: number;
}

export type Handedness = 'right' | 'left';

/** 投球タイプ。動作プロファイルが大きく異なるため検出器の閾値が異なる */
export type PitchType = 'windup' | 'set';

export interface DetectorInput {
  frames: PoseFrame[];
  handedness: Handedness;
  /** 公称フレームレート (fps)。実効値は timestamp から導出され meta.effectiveSampleRate に出る */
  sampleRate: number;
  /**
   * 投球タイプ。
   * ⚠️ 未指定時は 'set' で処理されるが warnings に強警告を出す。
   * 本番では呼び出し側が明示すること（自律分類は未実装）。
   */
  pitchType?: PitchType;
}

// ─────────────────────────────────────────────────────────────
// 出力: 5 アンカー + 5 範囲 + 警告
// ─────────────────────────────────────────────────────────────

export type AnchorKey = 'legKickPeak' | 'footLand' | 'mer' | 'release' | 'followThrough';

export type RangeKey = 'balance' | 'stride' | 'armTiming' | 'releasePhase' | 'finish';

/**
 * バリデーション状況。**凍結 fixture に対する** 検証実績ベース。
 *
 * ⚠️ 重要（rebuild-review 2026-06）: 検証データは set 1 trace（複製ラベル 2 件）+ windup 1 trace のみ。
 * したがって「一般的な精度の保証」ではなく、**特定 fixture でのキャリブレーション実績**を表す。
 *
 * - fixture-calibrated: 凍結 fixture で ±0.15s 内の誤差を確認済（汎化保証ではない）
 * - provisional: 凍結 fixture でも誤差超過 or サンプル不足で未確認
 */
export type ValidationStatus = 'fixture-calibrated' | 'provisional';

export interface PhaseAnchor {
  /** 検出時刻（秒） */
  timestamp: number;
  /** frames 配列のインデックス */
  frameIndex: number;
  /** 信号強度 0.0〜1.0: アルゴリズムがピークを明確に検出できた度合い。
   *  ⚠️ タイミング精度（誤差秒）の指標ではない。タイミング精度は validationStatus を参照。 */
  signalStrength: number;
  /** 該当 pitchType × anchorKey の fixture 検証ステータス */
  validationStatus: ValidationStatus;
  /** このアンカーの算出に使った主要ランドマークが低 visibility（<0.5）フレームに依存している */
  lowVisibility: boolean;
  /** ±n 秒の不確実性。実効 fps の逆数 */
  uncertaintySec: number;
}

export interface PhaseRange {
  startTimestamp: number;
  endTimestamp: number;
  startSignalStrength: number;
  endSignalStrength: number;
}

export interface DetectorOutput {
  anchors: Record<AnchorKey, PhaseAnchor | null>;
  ranges: Record<RangeKey, PhaseRange | null>;
  /** 低信頼度・サンプリング不足・pitchType 未指定等の警告メッセージ */
  warnings: string[];
  meta: {
    /** 入力で渡された公称 fps */
    sampleRate: number;
    /** timestamp 中央値から導出した実効 fps */
    effectiveSampleRate: number;
    /** pitchType が明示的に渡されたか（false = 'set' default が適用された） */
    pitchTypeProvided: boolean;
    detectorVersion: string;
    inferenceTimeMs: number;
  };
}

// ─────────────────────────────────────────────────────────────
// 内部: モーション窓
// ─────────────────────────────────────────────────────────────

export interface MotionWindow {
  motionStart: number;
  motionEnd: number;
  detected: boolean;
}

// ─────────────────────────────────────────────────────────────
// MediaPipe Pose ランドマーク index 定義
// ─────────────────────────────────────────────────────────────

export const LM = {
  NOSE: 0,
  LEFT_SHOULDER: 11,
  RIGHT_SHOULDER: 12,
  LEFT_ELBOW: 13,
  RIGHT_ELBOW: 14,
  LEFT_WRIST: 15,
  RIGHT_WRIST: 16,
  LEFT_HIP: 23,
  RIGHT_HIP: 24,
  LEFT_KNEE: 25,
  RIGHT_KNEE: 26,
  LEFT_ANKLE: 27,
  RIGHT_ANKLE: 28,
} as const;

/** visibility ガードの閾値。これ未満のランドマークは「低信頼」とみなす */
export const VISIBILITY_THRESHOLD = 0.5;

// ─────────────────────────────────────────────────────────────
// 検証用: ground truth ファイル形式
// ─────────────────────────────────────────────────────────────

export interface GroundTruth {
  videoFilename: string;
  duration: number;
  handedness: Handedness;
  phaseModelVersion: string;
  pitchType?: PitchType;
  phases: Record<AnchorKey, number>;
  labeledAt: string;
}
