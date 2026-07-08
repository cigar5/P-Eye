/**
 * 投球フェーズ検出器 v1.4.0 (5-phase model, pitch-type-aware)
 *
 * 設計: docs/spec.md
 * Codex reviews:
 *   - 2026-05-11: 5-phase 採用
 *   - 2026-06-08 (#1): 検出ロジック調整
 *   - 2026-06-08 (#2): Final ship verdict + confidence semantics fix
 *   - 2026-06 rebuild-review: 過大主張撤回 + 頑健性ガード（本版）
 *
 * v1.4.0 変更点（semantics は据え置き、guard/flag/meta のみ追加）:
 *   - validationStatus: 'validated' → 'fixture-calibrated'（n=1 凍結データの実態）
 *   - visibility ガード: 各アンカーの主要 LM が低 visibility なら lowVisibility=true + 警告
 *   - timestamp sanity: 微小 dt を下限クランプ（速度爆発防止）+ 実効 fps 導出
 *   - pitchType 未指定時に強警告 + meta.pitchTypeProvided
 *
 * ⚠️ legKickPeak / MER / footLand / followThrough / release の検出ロジックは
 *    n=1 過適合リスクのため据え置き（rebuild-review 2026-06 の判断）。
 */

import { detectMotionWindow } from './motionWindow.js';
import {
  LM,
  VISIBILITY_THRESHOLD,
  type AnchorKey,
  type DetectorInput,
  type DetectorOutput,
  type Handedness,
  type PhaseAnchor,
  type PhaseRange,
  type PitchType,
  type PoseFrame,
  type RangeKey,
  type ValidationStatus,
} from './detectorTypes.js';

const DETECTOR_VERSION = '1.4.0';

const RELEASE_FRAME_CORRECTION = 2;

// ─────────────────────────────────────────────────────────────
// Validation status lookup
//
// 2026-06-08 GT 検証結果（凍結 fixture、しきい値 ±0.15s）:
//   set position: fixture 上は全アンカー pass（ただし set fixture は複製のため実質 n=1）
//   windup (n=1): legKickPeak, followThrough は精度限界
//
// ⚠️ 'fixture-calibrated' は「特定 fixture で誤差確認済」であって汎化保証ではない。
// GT サンプル追加時に本テーブルを更新すること。
// ─────────────────────────────────────────────────────────────

function getValidationStatus(
  anchorKey: AnchorKey,
  pitchType: PitchType | undefined,
): ValidationStatus {
  const effectiveType: PitchType = pitchType ?? 'set';

  if (effectiveType === 'set') {
    return 'fixture-calibrated';
  }

  // windup: 凍結 fixture で pass しているアンカーのみ fixture-calibrated
  if (anchorKey === 'release' || anchorKey === 'mer' || anchorKey === 'footLand') {
    return 'fixture-calibrated';
  }
  return 'provisional';
}

/** 各アンカーが算出に使う主要ランドマーク（visibility ガード対象） */
function keyLandmarksFor(anchorKey: AnchorKey, handedness: Handedness): number[] {
  const isRight = handedness === 'right';
  const wrist = isRight ? LM.RIGHT_WRIST : LM.LEFT_WRIST;
  const elbow = isRight ? LM.RIGHT_ELBOW : LM.LEFT_ELBOW;
  const shoulder = isRight ? LM.RIGHT_SHOULDER : LM.LEFT_SHOULDER;
  const knee = isRight ? LM.LEFT_KNEE : LM.RIGHT_KNEE;
  const ankle = isRight ? LM.LEFT_ANKLE : LM.RIGHT_ANKLE;
  switch (anchorKey) {
    case 'release':
    case 'followThrough':
      return [wrist];
    case 'mer':
      return [elbow, shoulder];
    case 'legKickPeak':
      return [knee];
    case 'footLand':
      return [ankle];
  }
}

// ─────────────────────────────────────────────────────────────
// Pitch-type-specific tuning parameters
// ─────────────────────────────────────────────────────────────

interface PitchTypeParams {
  legKickSearchStart: number;
  legKickSearchEnd: number;
  legKickPlateauThreshold: number;
  followThroughSearchStart: number;
  followThroughSearchEnd: number;
  followThroughSpeedThreshold: number;
}

const SET_PARAMS: PitchTypeParams = {
  legKickSearchStart: -0.8,
  legKickSearchEnd: -0.25,
  legKickPlateauThreshold: 0.02,
  followThroughSearchStart: 0.15,
  followThroughSearchEnd: 0.65,
  followThroughSpeedThreshold: 0.18,
};

const WINDUP_PARAMS: PitchTypeParams = {
  legKickSearchStart: -1.2,
  legKickSearchEnd: -0.30,
  legKickPlateauThreshold: 0.04,
  followThroughSearchStart: 0.30,
  followThroughSearchEnd: 1.00,
  followThroughSpeedThreshold: 0.08,
};

function paramsFor(pitchType: PitchType | undefined): PitchTypeParams {
  return pitchType === 'windup' ? WINDUP_PARAMS : SET_PARAMS;
}

// ─────────────────────────────────────────────────────────────
// 主関数
// ─────────────────────────────────────────────────────────────

export function detectPitchingPhases(input: DetectorInput): DetectorOutput {
  const t0 = performance.now();
  const { frames, handedness, sampleRate, pitchType } = input;
  const warnings: string[] = [];
  const params = paramsFor(pitchType);
  const pitchTypeProvided = pitchType !== undefined;

  if (!pitchTypeProvided) {
    warnings.push(
      "⚠️ pitchType not provided — defaulting to 'set'. This is a guess; pass pitchType explicitly in production (auto-classification is not implemented).",
    );
  }

  // 実効 fps を timestamp から導出（sampleRate を盲信しない）
  const effectiveSampleRate = deriveEffectiveSampleRate(frames, sampleRate, warnings);

  if (sampleRate < 60) {
    warnings.push(
      `Sample rate ${sampleRate}fps: MER↔release distinction may be unreliable (recommended: 60fps+).`,
    );
  }

  const motionWindow = detectMotionWindow(frames, handedness);
  if (!motionWindow.detected) {
    warnings.push('Motion window detection failed; using full video as fallback.');
  }

  const windowFrames = frames.filter(
    (f) => f.timestamp >= motionWindow.motionStart && f.timestamp <= motionWindow.motionEnd,
  );

  if (windowFrames.length < 8) {
    warnings.push(`Only ${windowFrames.length} frames in motion window; detection may be poor.`);
  }

  const series = buildFeatureSeries(windowFrames, handedness, sampleRate);

  const releaseAnchor = detectRelease(series, windowFrames, effectiveSampleRate, frames, handedness, pitchType);
  const legKickAnchor = detectLegKickPeak(series, windowFrames, releaseAnchor, effectiveSampleRate, frames, params, handedness, pitchType);
  const merAnchor = detectMER(series, windowFrames, releaseAnchor, effectiveSampleRate, frames, handedness, pitchType);
  const footLandAnchor = detectFootLand(series, windowFrames, legKickAnchor, merAnchor, effectiveSampleRate, frames, handedness, pitchType);
  const followThroughAnchor = detectFollowThrough(series, windowFrames, releaseAnchor, effectiveSampleRate, frames, params, handedness, pitchType);

  const anchors: Record<AnchorKey, PhaseAnchor | null> = {
    legKickPeak: legKickAnchor,
    footLand: footLandAnchor,
    mer: merAnchor,
    release: releaseAnchor,
    followThrough: followThroughAnchor,
  };

  const ranges = buildRanges(anchors, motionWindow);

  for (const [key, anchor] of Object.entries(anchors)) {
    if (anchor && anchor.signalStrength < 0.5) {
      warnings.push(`Low signalStrength (${anchor.signalStrength.toFixed(2)}) for ${key}`);
    }
    if (anchor && anchor.validationStatus === 'provisional') {
      warnings.push(`${key} is marked provisional for pitchType '${pitchType ?? 'set(default)'}'.`);
    }
    if (anchor && anchor.lowVisibility) {
      warnings.push(`${key} relies on low-visibility landmark(s) (<${VISIBILITY_THRESHOLD}); timing may be unreliable.`);
    }
  }

  if (merAnchor && releaseAnchor) {
    const gap = Math.abs(releaseAnchor.timestamp - merAnchor.timestamp);
    if (gap < 0.1) {
      warnings.push(
        `MER-release gap is only ${(gap * 1000).toFixed(0)}ms (<100ms); treat as adjacent anchors in Release Window, not independently precise.`,
      );
    }
  }

  const inferenceTimeMs = performance.now() - t0;

  return {
    anchors,
    ranges,
    warnings,
    meta: {
      sampleRate,
      effectiveSampleRate,
      pitchTypeProvided,
      detectorVersion: DETECTOR_VERSION,
      inferenceTimeMs,
    },
  };
}

// ─────────────────────────────────────────────────────────────
// timestamp sanity
// ─────────────────────────────────────────────────────────────

/** timestamp 列の dt 中央値から実効 fps を導出。異常があれば警告 */
function deriveEffectiveSampleRate(
  frames: PoseFrame[],
  nominalSampleRate: number,
  warnings: string[],
): number {
  if (frames.length < 2) return nominalSampleRate;

  const dts: number[] = [];
  let nonMonotonic = 0;
  for (let i = 1; i < frames.length; i++) {
    const dt = (frames[i]?.timestamp ?? 0) - (frames[i - 1]?.timestamp ?? 0);
    if (dt <= 0) {
      nonMonotonic++;
      continue;
    }
    dts.push(dt);
  }
  if (nonMonotonic > 0) {
    warnings.push(`${nonMonotonic} non-monotonic/zero timestamp gap(s) detected.`);
  }
  if (dts.length === 0) return nominalSampleRate;

  dts.sort((a, b) => a - b);
  const medianDt = dts[Math.floor(dts.length / 2)] ?? 1 / nominalSampleRate;
  const effFps = medianDt > 0 ? 1 / medianDt : nominalSampleRate;

  if (Math.abs(effFps - nominalSampleRate) / nominalSampleRate > 0.15) {
    warnings.push(
      `Effective fps ${effFps.toFixed(1)} differs >15% from nominal ${nominalSampleRate}; uncertaintySec uses effective value.`,
    );
  }
  return effFps;
}

// ─────────────────────────────────────────────────────────────
// 特徴量シリーズ
// ─────────────────────────────────────────────────────────────

interface FeatureSeries {
  wristSpeed: number[];
  elbowAboveShoulder: number[];
  strideKneeY: number[];
  strideKneeVy: number[];
  strideAnkleY: number[];
  strideAnkleVy: number[];
  timestamps: number[];
}

/** dt を下限クランプ（微小 dt による速度爆発を防止） */
function safeDt(rawDt: number, nominalDt: number): number {
  const floor = nominalDt * 0.5;
  if (rawDt <= 0) return nominalDt;
  return Math.max(rawDt, floor);
}

function buildFeatureSeries(frames: PoseFrame[], handedness: Handedness, sampleRate: number): FeatureSeries {
  const indices = getLandmarkIndices(handedness);
  const nominalDt = 1 / sampleRate;
  const wristSpeed: number[] = [];
  const elbowAboveShoulder: number[] = [];
  const strideKneeY: number[] = [];
  const strideAnkleY: number[] = [];
  const strideAnkleVy: number[] = [];
  const timestamps: number[] = [];

  for (let i = 0; i < frames.length; i++) {
    const frame = frames[i];
    if (!frame) continue;

    const wrist = frame.landmarks[indices.throwWrist];
    const elbow = frame.landmarks[indices.throwElbow];
    const shoulder = frame.landmarks[indices.throwShoulder];
    const knee = frame.landmarks[indices.strideKnee];
    const ankle = frame.landmarks[indices.strideAnkle];

    timestamps.push(frame.timestamp);

    if (i === 0 || !wrist) {
      wristSpeed.push(0);
    } else {
      const prev = frames[i - 1]?.landmarks[indices.throwWrist];
      const dt = safeDt(frame.timestamp - (frames[i - 1]?.timestamp ?? frame.timestamp), nominalDt);
      if (!prev) {
        wristSpeed.push(0);
      } else {
        const dx = wrist.x - prev.x;
        const dy = wrist.y - prev.y;
        wristSpeed.push(Math.sqrt(dx * dx + dy * dy) / dt);
      }
    }

    elbowAboveShoulder.push(elbow && shoulder ? elbow.y - shoulder.y : 0);
    strideKneeY.push(knee?.y ?? 0);
    strideAnkleY.push(ankle?.y ?? 0);

    if (i === 0) {
      strideAnkleVy.push(0);
    } else {
      const prevAnkle = frames[i - 1]?.landmarks[indices.strideAnkle];
      const dt = safeDt(frame.timestamp - (frames[i - 1]?.timestamp ?? frame.timestamp), nominalDt);
      if (!prevAnkle || !ankle) {
        strideAnkleVy.push(0);
      } else {
        strideAnkleVy.push((ankle.y - prevAnkle.y) / dt);
      }
    }
  }

  const smoothedKneeY = smooth3(strideKneeY);
  const strideKneeVy: number[] = new Array(smoothedKneeY.length).fill(0);
  for (let i = 1; i < smoothedKneeY.length; i++) {
    const dt = safeDt((timestamps[i] ?? 0) - (timestamps[i - 1] ?? 0), nominalDt);
    strideKneeVy[i] = ((smoothedKneeY[i] ?? 0) - (smoothedKneeY[i - 1] ?? 0)) / dt;
  }

  return {
    wristSpeed: smooth3(wristSpeed),
    elbowAboveShoulder: smooth3(elbowAboveShoulder),
    strideKneeY: smoothedKneeY,
    strideKneeVy: smooth3(strideKneeVy),
    strideAnkleY: smooth3(strideAnkleY),
    strideAnkleVy: smooth3(strideAnkleVy),
    timestamps,
  };
}

function getLandmarkIndices(handedness: Handedness) {
  const isRight = handedness === 'right';
  return {
    throwShoulder: isRight ? LM.RIGHT_SHOULDER : LM.LEFT_SHOULDER,
    throwElbow: isRight ? LM.RIGHT_ELBOW : LM.LEFT_ELBOW,
    throwWrist: isRight ? LM.RIGHT_WRIST : LM.LEFT_WRIST,
    strideKnee: isRight ? LM.LEFT_KNEE : LM.RIGHT_KNEE,
    strideAnkle: isRight ? LM.LEFT_ANKLE : LM.RIGHT_ANKLE,
  };
}

function smooth3(values: number[]): number[] {
  if (values.length < 3) return [...values];
  const result: number[] = new Array(values.length);
  result[0] = values[0] ?? 0;
  result[values.length - 1] = values[values.length - 1] ?? 0;
  for (let i = 1; i < values.length - 1; i++) {
    const a = values[i - 1] ?? 0;
    const b = values[i] ?? 0;
    const c = values[i + 1] ?? 0;
    result[i] = (a + b + c) / 3;
  }
  return result;
}

// ─────────────────────────────────────────────────────────────
// アンカー検出器（semantics は v1.3.0 から据え置き）
// ─────────────────────────────────────────────────────────────

function detectRelease(
  series: FeatureSeries,
  windowFrames: PoseFrame[],
  sampleRate: number,
  allFrames: PoseFrame[],
  handedness: Handedness,
  pitchType: PitchType | undefined,
): PhaseAnchor | null {
  const { wristSpeed } = series;
  if (wristSpeed.length === 0) return null;

  let peakIdx = 0;
  let peakVal = -Infinity;
  for (let i = 0; i < wristSpeed.length; i++) {
    const v = wristSpeed[i] ?? -Infinity;
    if (v > peakVal) {
      peakVal = v;
      peakIdx = i;
    }
  }

  const correctedIdx = Math.max(0, peakIdx - RELEASE_FRAME_CORRECTION);
  const meanSpeed = mean(wristSpeed);
  const signalStrength = meanSpeed > 0 ? Math.min(1, peakVal / (meanSpeed * 5)) : 0;

  return makeAnchor(correctedIdx, windowFrames, sampleRate, signalStrength, 'release', handedness, pitchType, allFrames);
}

function detectMER(
  series: FeatureSeries,
  windowFrames: PoseFrame[],
  releaseAnchor: PhaseAnchor | null,
  sampleRate: number,
  allFrames: PoseFrame[],
  handedness: Handedness,
  pitchType: PitchType | undefined,
): PhaseAnchor | null {
  if (!releaseAnchor) return null;
  const { elbowAboveShoulder, timestamps } = series;
  if (elbowAboveShoulder.length === 0) return null;

  const releaseTime = releaseAnchor.timestamp;
  let startIdx = 0;
  for (let i = 0; i < timestamps.length; i++) {
    if ((timestamps[i] ?? 0) >= releaseTime - 0.5) {
      startIdx = i;
      break;
    }
  }
  let endIdx = elbowAboveShoulder.length - 1;
  for (let i = startIdx; i < timestamps.length; i++) {
    if ((timestamps[i] ?? 0) >= releaseTime) {
      endIdx = i;
      break;
    }
  }

  let bestIdx = startIdx;
  let bestVal = Infinity;
  for (let i = startIdx; i <= endIdx; i++) {
    const v = elbowAboveShoulder[i] ?? Infinity;
    if (v < bestVal) {
      bestVal = v;
      bestIdx = i;
    }
  }

  const signalStrength = Math.min(1, Math.max(0, -bestVal / 0.05));
  return makeAnchor(bestIdx, windowFrames, sampleRate, signalStrength, 'mer', handedness, pitchType, allFrames);
}

function detectLegKickPeak(
  series: FeatureSeries,
  windowFrames: PoseFrame[],
  releaseAnchor: PhaseAnchor | null,
  sampleRate: number,
  allFrames: PoseFrame[],
  params: PitchTypeParams,
  handedness: Handedness,
  pitchType: PitchType | undefined,
): PhaseAnchor | null {
  const { strideKneeY, strideKneeVy, timestamps } = series;
  if (strideKneeY.length === 0) return null;

  const releaseTime = releaseAnchor?.timestamp ?? timestamps[timestamps.length - 1] ?? 0;
  const searchStartTime = releaseTime + params.legKickSearchStart;
  const searchEndTime = releaseTime + params.legKickSearchEnd;

  let startIdx = 0;
  let endIdx = strideKneeY.length - 1;
  for (let i = 0; i < timestamps.length; i++) {
    const t = timestamps[i] ?? 0;
    if (t < searchStartTime) startIdx = i + 1;
    if (t >= searchEndTime) {
      endIdx = i;
      break;
    }
  }
  startIdx = Math.max(0, Math.min(startIdx, strideKneeY.length - 1));
  endIdx = Math.max(startIdx, Math.min(endIdx, strideKneeY.length - 1));

  let minY = Infinity;
  for (let i = startIdx; i <= endIdx; i++) {
    const v = strideKneeY[i] ?? Infinity;
    if (v < minY) minY = v;
  }

  const PEAK_PROXIMITY = params.legKickPlateauThreshold * 1.5;
  let crossIdx: number | null = null;
  for (let i = startIdx + 1; i <= endIdx; i++) {
    const prev = strideKneeVy[i - 1] ?? 0;
    const cur = strideKneeVy[i] ?? 0;
    const y = strideKneeY[i] ?? Infinity;
    if (prev < 0 && cur >= 0 && y <= minY + PEAK_PROXIMITY) {
      crossIdx = i;
    }
  }

  let plateauIdx = startIdx;
  for (let i = startIdx; i <= endIdx; i++) {
    const v = strideKneeY[i] ?? Infinity;
    if (v <= minY + params.legKickPlateauThreshold) {
      plateauIdx = i;
    }
  }

  const chosenIdx = crossIdx ?? plateauIdx;

  const windowSlice = strideKneeY.slice(startIdx, endIdx + 1).filter((v): v is number => v !== undefined);
  const median = quantile(windowSlice, 0.5);
  const baseSig = Math.min(1, Math.max(0, (median - minY) / 0.05));
  const signalStrength = crossIdx !== null ? Math.min(1, baseSig + 0.3) : baseSig;

  return makeAnchor(chosenIdx, windowFrames, sampleRate, signalStrength, 'legKickPeak', handedness, pitchType, allFrames);
}

function detectFootLand(
  series: FeatureSeries,
  windowFrames: PoseFrame[],
  legKickAnchor: PhaseAnchor | null,
  merAnchor: PhaseAnchor | null,
  sampleRate: number,
  allFrames: PoseFrame[],
  handedness: Handedness,
  pitchType: PitchType | undefined,
): PhaseAnchor | null {
  if (!legKickAnchor || !merAnchor) return null;
  const { strideAnkleVy, strideAnkleY, timestamps } = series;
  if (strideAnkleVy.length === 0) return null;

  const startTime = legKickAnchor.timestamp;
  const endTime = merAnchor.timestamp;

  let startIdx = 0;
  let endIdx = timestamps.length - 1;
  for (let i = 0; i < timestamps.length; i++) {
    const t = timestamps[i] ?? 0;
    if (t < startTime) startIdx = i;
    if (t >= endTime) {
      endIdx = i;
      break;
    }
  }

  const windowYSlice = strideAnkleY.slice(startIdx, endIdx + 1).filter((v): v is number => v !== undefined);
  const minY = windowYSlice.length > 0 ? Math.min(...windowYSlice) : 0;
  const maxY = windowYSlice.length > 0 ? Math.max(...windowYSlice) : 1;
  const span = maxY - minY;
  const threshold = minY + 0.90 * span;

  let thresholdIdx: number | null = null;
  for (let i = startIdx; i <= endIdx; i++) {
    const y = strideAnkleY[i] ?? 0;
    const vy = strideAnkleVy[i] ?? 0;
    if (y >= threshold && vy > 0) {
      thresholdIdx = i;
      break;
    }
  }

  let maxYIdx = startIdx;
  let curMax = -Infinity;
  for (let i = startIdx; i <= endIdx; i++) {
    const v = strideAnkleY[i] ?? -Infinity;
    if (v > curMax) {
      curMax = v;
      maxYIdx = i;
    }
  }

  const chosenIdx = thresholdIdx ?? maxYIdx;
  const chosenY = strideAnkleY[chosenIdx] ?? 0;
  const yScore = span > 0 ? (chosenY - minY) / span : 0.5;
  const thresholdScore = thresholdIdx !== null ? 1 : 0.3;
  const signalStrength = (yScore + thresholdScore) / 2;

  return makeAnchor(chosenIdx, windowFrames, sampleRate, signalStrength, 'footLand', handedness, pitchType, allFrames);
}

function detectFollowThrough(
  series: FeatureSeries,
  windowFrames: PoseFrame[],
  releaseAnchor: PhaseAnchor | null,
  sampleRate: number,
  allFrames: PoseFrame[],
  params: PitchTypeParams,
  handedness: Handedness,
  pitchType: PitchType | undefined,
): PhaseAnchor | null {
  if (!releaseAnchor) return null;
  const { wristSpeed, timestamps } = series;
  const releaseTime = releaseAnchor.timestamp;

  const searchStartTime = releaseTime + params.followThroughSearchStart;
  const searchEndTime = releaseTime + params.followThroughSearchEnd;

  let startIdx = 0;
  let endIdx = wristSpeed.length - 1;
  for (let i = 0; i < timestamps.length; i++) {
    const t = timestamps[i] ?? 0;
    if (t < searchStartTime) startIdx = i + 1;
    if (t >= searchEndTime) {
      endIdx = i;
      break;
    }
  }
  startIdx = Math.max(0, Math.min(startIdx, wristSpeed.length - 1));
  endIdx = Math.max(startIdx, Math.min(endIdx, wristSpeed.length - 1));

  let peakStart = 0;
  let peakEnd = wristSpeed.length - 1;
  for (let i = 0; i < timestamps.length; i++) {
    const t = timestamps[i] ?? 0;
    if (t < releaseTime - 0.15) peakStart = i + 1;
    if (t >= releaseTime + 0.15) {
      peakEnd = i;
      break;
    }
  }
  let peak = 0;
  for (let i = peakStart; i <= peakEnd; i++) {
    const v = wristSpeed[i] ?? 0;
    if (v > peak) peak = v;
  }

  const decayThreshold = params.followThroughSpeedThreshold;
  let crossIdx: number | null = null;
  for (let i = startIdx; i <= endIdx - 2; i++) {
    const v1 = wristSpeed[i] ?? Infinity;
    const v2 = wristSpeed[i + 1] ?? Infinity;
    const v3 = wristSpeed[i + 2] ?? Infinity;
    if (v1 < peak * decayThreshold && v2 < peak * decayThreshold && v3 < peak * decayThreshold) {
      crossIdx = i;
      break;
    }
  }

  const fallbackIdx = Math.floor((startIdx + endIdx) / 2);
  const chosenIdx = crossIdx ?? fallbackIdx;
  const signalStrength = crossIdx !== null ? 0.85 : 0.5;

  return makeAnchor(chosenIdx, windowFrames, sampleRate, signalStrength, 'followThrough', handedness, pitchType, allFrames);
}

// ─────────────────────────────────────────────────────────────
// 補助
// ─────────────────────────────────────────────────────────────

/** 選択フレーム ±2 で主要 LM の visibility をチェックし、低 visibility なら true */
function checkLowVisibility(
  windowFrames: PoseFrame[],
  windowIdx: number,
  keyLandmarks: number[],
): boolean {
  let lowCount = 0;
  let total = 0;
  for (let d = -2; d <= 2; d++) {
    const fr = windowFrames[windowIdx + d];
    if (!fr) continue;
    for (const lm of keyLandmarks) {
      const vis = fr.landmarks[lm]?.visibility ?? 1;
      total++;
      if (vis < VISIBILITY_THRESHOLD) lowCount++;
    }
  }
  // 周辺フレームの過半数で低 visibility なら警告対象
  return total > 0 && lowCount / total > 0.5;
}

function makeAnchor(
  windowIdx: number,
  windowFrames: PoseFrame[],
  sampleRate: number,
  signalStrength: number,
  anchorKey: AnchorKey,
  handedness: Handedness,
  pitchType: PitchType | undefined,
  allFrames: PoseFrame[],
): PhaseAnchor | null {
  const frame = windowFrames[windowIdx];
  if (!frame) return null;

  const globalIdx = allFrames.findIndex((f) => f.timestamp === frame.timestamp);
  const keyLms = keyLandmarksFor(anchorKey, handedness);
  const lowVisibility = checkLowVisibility(windowFrames, windowIdx, keyLms);

  return {
    timestamp: frame.timestamp,
    frameIndex: globalIdx >= 0 ? globalIdx : windowIdx,
    signalStrength: Math.max(0, Math.min(1, signalStrength)),
    validationStatus: getValidationStatus(anchorKey, pitchType),
    lowVisibility,
    uncertaintySec: 1 / sampleRate,
  };
}

function buildRanges(
  anchors: Record<AnchorKey, PhaseAnchor | null>,
  motionWindow: { motionStart: number; motionEnd: number },
): Record<RangeKey, PhaseRange | null> {
  const make = (
    start: PhaseAnchor | { timestamp: number; signalStrength: number } | null,
    end: PhaseAnchor | { timestamp: number; signalStrength: number } | null,
  ): PhaseRange | null => {
    if (!start || !end) return null;
    return {
      startTimestamp: start.timestamp,
      endTimestamp: end.timestamp,
      startSignalStrength: 'signalStrength' in start ? start.signalStrength : 1,
      endSignalStrength: 'signalStrength' in end ? end.signalStrength : 1,
    };
  };

  return {
    balance: make({ timestamp: motionWindow.motionStart, signalStrength: 1 }, anchors.legKickPeak),
    stride: make(anchors.legKickPeak, anchors.footLand),
    armTiming: make(anchors.footLand, anchors.mer),
    releasePhase: make(anchors.mer, anchors.release),
    finish: make(anchors.release, anchors.followThrough),
  };
}

function mean(values: number[]): number {
  if (values.length === 0) return 0;
  let sum = 0;
  for (const v of values) sum += v;
  return sum / values.length;
}

function quantile(values: number[], q: number): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const pos = (sorted.length - 1) * q;
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  if (lo === hi) return sorted[lo] ?? 0;
  const frac = pos - lo;
  return (sorted[lo] ?? 0) * (1 - frac) + (sorted[hi] ?? 0) * frac;
}
