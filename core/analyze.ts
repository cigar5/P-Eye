/**
 * トップレベル分析オーケストレータ（design §5.2 データフロー）
 *
 * 三層を正しい優先順で束ねる:
 *   層0 安全ゲート → （blockなら停止）→ 層A ワークロード → 層B フォーム
 *
 * ⚠️ 現状の実装カバレッジ（M1 時点）:
 *   - 層0 安全ゲート: 実装済み
 *   - 層A ワークロード: 実装済み
 *   - 層B: Tier A 指標（体幹前傾/膝/ストライド）実装済み。
 *     Review / Efficiency サブスコアは M2/M3 で実装予定 → 現状は suppressed で正直に返す。
 */

import { detectPitchingPhases } from './detection/phaseDetector.js';
import type { DetectorInput, PitchType } from './detection/detectorTypes.js';
import { computeTierAMetrics, type EventFrames } from './metrics/tierA.js';
import { evaluateSafetyGate, type CaptureQualityInput } from './scoring/safetyGate.js';
import { computeWorkloadStatus } from './scoring/workloadScore.js';
import type {
  AgeCategory,
  AnalysisOutput,
  FormAnalysis,
  Handedness,
  PoseFrame,
  SafetyGateInput,
  SubScore,
  WorkloadInput,
} from './types.js';

const ANALYZER_VERSION = '0.1.0-M1';

export interface AnalyzeInput {
  frames: PoseFrame[];
  handedness: Handedness;
  ageYears: number;
  sampleRate: number;
  /** 投球タイプ。フォーム検出器に渡す（未指定は検出器側で警告） */
  pitchType?: PitchType;
  safety: SafetyGateInput;
  capture: CaptureQualityInput;
  workload: WorkloadInput;
  /** 身長キャリブレーション（正規化）。未指定はフレームから推定 */
  bodyHeightNormalized?: number;
  /** 解析対象の投球数（トレンド判定用、design §3.4） */
  pitchCountAnalyzed?: number;
}

function ageCategoryOf(ageYears: number): AgeCategory {
  // 15歳以上を成人 norm に寄せる（W1: youth は概ね小学生。中学以降で成人値へ移行）
  return ageYears >= 15 ? 'adult' : 'youth';
}

/** 未実装サブスコアの正直なプレースホルダ（測れたフリをしない） */
function pendingSubScore(reason: string): SubScore {
  return { score: null, contributors: [], suppressed: true, suppressReason: reason };
}

export function analyze(input: AnalyzeInput): AnalysisOutput {
  const warnings: string[] = [];
  const ageCategory = ageCategoryOf(input.ageYears);

  // ── 層0: 安全ゲート ──
  const safety = evaluateSafetyGate(input.safety, input.capture);
  for (const issue of safety.captureQuality.issues) warnings.push(`撮影: ${issue}`);

  // ── 層A: ワークロード（映像と独立、常に算出） ──
  const workload = computeWorkloadStatus(input.workload);

  const meta = {
    captureMode: input.capture.cameraMode,
    ageCategory,
    analyzerVersion: ANALYZER_VERSION,
  };

  // 安全ゲートで blockAnalysis ならフォーム分析は行わない
  if (safety.blockAnalysis) {
    return { safety, workload, form: null, warnings, meta };
  }

  // ── 層B: フォーム（イベント検出 → Tier A 指標） ──
  const detection = detectPitchingPhases({
    frames: input.frames,
    handedness: input.handedness,
    sampleRate: input.sampleRate,
    ...(input.pitchType ? { pitchType: input.pitchType } : {}),
  });
  for (const w of detection.warnings) warnings.push(`検出: ${w}`);

  const fcIdx = detection.anchors.footLand?.frameIndex ?? null;
  const relIdx = detection.anchors.release?.frameIndex ?? null;
  const events: EventFrames = {
    footContact: fcIdx !== null ? input.frames[fcIdx] ?? null : null,
    release: relIdx !== null ? input.frames[relIdx] ?? null : null,
  };

  const metrics = computeTierAMetrics(events, {
    handedness: input.handedness,
    ageCategory,
    ...(input.bodyHeightNormalized !== undefined
      ? { bodyHeightNormalized: input.bodyHeightNormalized }
      : {}),
  });

  const pitchCount = input.pitchCountAnalyzed ?? 1;
  const trendEligible = pitchCount >= 5; // design §3.4: トレンド/リスク言語は5球以上

  const form: FormAnalysis = {
    // Review / Efficiency は M2/M3 で実装。現状は正直に suppressed。
    review: pendingSubScore('Review サブスコアは M3 で実装予定（early-opening 等）'),
    efficiency: pendingSubScore('Efficiency サブスコアは M2 で実装予定'),
    metrics,
    pitchCount,
    trendEligible,
  };

  if (!trendEligible) {
    warnings.push(
      `解析球数 ${pitchCount} 球。トレンド/リスク判断には 5 球以上を推奨（現状は単発の計測値）。`,
    );
  }

  return { safety, workload, form, warnings, meta };
}
