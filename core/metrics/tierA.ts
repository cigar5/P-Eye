/**
 * Tier A 指標（2Dで数値信頼できる、矢状面）— design §2.2
 *
 * 対象: 体幹前傾（release）/ 踏み出し膝屈曲（FC）/ 膝伸展（release）/ ストライド長（FC）
 * すべてイベントフレーム（foot contact, release）基準。イベントは phaseDetector 由来。
 *
 * 角度定義（UI ツールチップにも明記、W1 §3）:
 *   - 体幹前傾 = 腰中心→肩中心ベクトルが鉛直上方向となす角
 *   - 膝屈曲   = 180° − (股関節-膝-足首の内角)。0=完全伸展、大きいほど深く曲げる
 *   - ストライド長 = 軸足と踏み出し足の水平距離 / 身長プロキシ × 100（%身長）
 */

import { idealRangeFor } from '../data/idealRanges.js';
import type {
  AgeCategory,
  EffectiveConfidence,
  Handedness,
  MetricKey,
  MetricResult,
  MetricTier,
  NormalizedLandmark,
  PoseFrame,
} from '../types.js';
import {
  angle3,
  angleFromVertical,
  estimateBodyHeightNormalized,
  midpoint,
  sideIndices,
  LM,
} from './geometry.js';

export interface EventFrames {
  /** foot contact フレーム（phaseDetector footLand） */
  footContact: PoseFrame | null;
  /** release フレーム（phaseDetector release） */
  release: PoseFrame | null;
}

export interface TierAContext {
  handedness: Handedness;
  ageCategory: AgeCategory;
  /** 身長プロキシ（正規化）。未指定なら各フレームから推定 */
  bodyHeightNormalized?: number;
}

// ── 個別計算（純関数） ──

/** 体幹前傾角（度）。腰中心→肩中心が鉛直となす角 */
export function trunkForwardTilt(lms: NormalizedLandmark[]): number | null {
  const lHip = lms[LM.LEFT_HIP];
  const rHip = lms[LM.RIGHT_HIP];
  const lSh = lms[LM.LEFT_SHOULDER];
  const rSh = lms[LM.RIGHT_SHOULDER];
  if (!lHip || !rHip || !lSh || !rSh) return null;
  const midHip = midpoint(lHip, rHip);
  const midShoulder = midpoint(lSh, rSh);
  return angleFromVertical(midHip, midShoulder);
}

/** 踏み出し膝屈曲角（度）。180 − 内角。0=完全伸展 */
export function leadKneeFlexion(lms: NormalizedLandmark[], handedness: Handedness): number | null {
  const idx = sideIndices(handedness);
  const hip = lms[idx.strideHip];
  const knee = lms[idx.strideKnee];
  const ankle = lms[idx.strideAnkle];
  if (!hip || !knee || !ankle) return null;
  const interior = angle3(hip, knee, ankle);
  return 180 - interior;
}

/** ストライド長（%身長）。軸足と踏み出し足の水平距離 / 身長プロキシ × 100 */
export function strideLengthPercent(
  lms: NormalizedLandmark[],
  handedness: Handedness,
  bodyHeightNormalized: number,
): number | null {
  if (bodyHeightNormalized <= 0) return null;
  const idx = sideIndices(handedness);
  const strideFoot = lms[idx.strideAnkle];
  const pivotFoot = lms[idx.pivotAnkle];
  if (!strideFoot || !pivotFoot) return null;
  const horiz = Math.abs(strideFoot.x - pivotFoot.x);
  return (horiz / bodyHeightNormalized) * 100;
}

// ── 判定（理想レンジ照合 → MetricResult） ──

function buildResult(
  key: MetricKey,
  tier: MetricTier,
  value: number | null,
  age: AgeCategory,
  confidence: EffectiveConfidence,
  displayNote?: string,
): MetricResult {
  const idealRange = idealRangeFor(key, age);
  let inRange: boolean | null = null;
  if (value !== null && idealRange && confidence !== 'suppressed') {
    inRange = value >= idealRange.min && value <= idealRange.max;
  }
  return {
    key,
    tier,
    value: confidence === 'suppressed' ? null : value,
    idealRange,
    inRange,
    effectiveConfidence: confidence,
    ...(displayNote ? { displayNote } : {}),
  };
}

/**
 * Tier A 指標をイベントフレームから算出し、理想レンジ判定した MetricResult[] を返す。
 * イベント欠落・ランドマーク欠落時は value=null（測れたフリをしない）。
 */
export function computeTierAMetrics(events: EventFrames, ctx: TierAContext): MetricResult[] {
  const results: MetricResult[] = [];
  const { handedness, ageCategory } = ctx;

  // 体幹前傾（release 基準）
  {
    const lms = events.release?.landmarks ?? null;
    const value = lms ? trunkForwardTilt(lms) : null;
    results.push(
      buildResult(
        'trunkForwardTilt',
        'A',
        value,
        ageCategory,
        value === null ? 'suppressed' : 'high',
      ),
    );
  }

  // 踏み出し膝屈曲（FC 基準）
  {
    const lms = events.footContact?.landmarks ?? null;
    const value = lms ? leadKneeFlexion(lms, handedness) : null;
    results.push(
      buildResult(
        'leadKneeFlexionFC',
        'A',
        value,
        ageCategory,
        value === null ? 'suppressed' : 'high',
      ),
    );
  }

  // 膝伸展（release 基準）— 同じ屈曲式を release フレームで。伸展方向（小さい角）が良い
  {
    const lms = events.release?.landmarks ?? null;
    const value = lms ? leadKneeFlexion(lms, handedness) : null;
    results.push(
      buildResult(
        'leadKneeExtensionRelease',
        'A',
        value,
        ageCategory,
        value === null ? 'suppressed' : 'high',
      ),
    );
  }

  // ストライド長（FC 基準、%身長）
  {
    const lms = events.footContact?.landmarks ?? null;
    const bodyH =
      ctx.bodyHeightNormalized ??
      (lms ? estimateBodyHeightNormalized(lms) ?? undefined : undefined);
    const value = lms && bodyH ? strideLengthPercent(lms, handedness, bodyH) : null;
    // 身長プロキシが推定値の場合は confidence を medium に落とす（キャリブレーション未実施）
    const usedEstimate = ctx.bodyHeightNormalized === undefined;
    const confidence: EffectiveConfidence =
      value === null ? 'suppressed' : usedEstimate ? 'medium' : 'high';
    results.push(
      buildResult(
        'strideLength',
        'A',
        value,
        ageCategory,
        confidence,
        usedEstimate ? '身長キャリブレーション未実施（推定値。参考）' : undefined,
      ),
    );
  }

  return results;
}
