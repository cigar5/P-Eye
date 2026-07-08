/**
 * 幾何ヘルパー（角度・ランドマーク選択）
 *
 * MediaPipe 座標系: (0,0) は左上、y は下方向が正 → 小さい y = 画面上方。
 * lab poseAnalyzer の規約を踏襲。
 */

import type { Handedness, NormalizedLandmark } from '../types.js';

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

/** 頂点 b における a-b-c のなす角（度）。0〜180 */
export function angle3(
  a: NormalizedLandmark,
  b: NormalizedLandmark,
  c: NormalizedLandmark,
): number {
  const dx1 = a.x - b.x;
  const dy1 = a.y - b.y;
  const dx2 = c.x - b.x;
  const dy2 = c.y - b.y;
  const dot = dx1 * dx2 + dy1 * dy2;
  const mag = Math.sqrt(dx1 * dx1 + dy1 * dy1) * Math.sqrt(dx2 * dx2 + dy2 * dy2);
  if (mag === 0) return 0;
  return Math.acos(Math.max(-1, Math.min(1, dot / mag))) * (180 / Math.PI);
}

export function midpoint(a: NormalizedLandmark, b: NormalizedLandmark): NormalizedLandmark {
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, z: (a.z + b.z) / 2 };
}

/** ベクトル（from→to）が鉛直上方向となす角（度）。0=真上、90=水平 */
export function angleFromVertical(from: NormalizedLandmark, to: NormalizedLandmark): number {
  const up: NormalizedLandmark = { x: from.x, y: from.y - 0.5, z: from.z };
  return angle3(up, from, to);
}

/** 利き手別の身体パーツ index（右投げ: 軸足=右, 踏み出し脚=左） */
export function sideIndices(handedness: Handedness) {
  const isRight = handedness === 'right';
  return {
    throwShoulder: isRight ? LM.RIGHT_SHOULDER : LM.LEFT_SHOULDER,
    throwElbow: isRight ? LM.RIGHT_ELBOW : LM.LEFT_ELBOW,
    throwWrist: isRight ? LM.RIGHT_WRIST : LM.LEFT_WRIST,
    strideHip: isRight ? LM.LEFT_HIP : LM.RIGHT_HIP,
    strideKnee: isRight ? LM.LEFT_KNEE : LM.RIGHT_KNEE,
    strideAnkle: isRight ? LM.LEFT_ANKLE : LM.RIGHT_ANKLE,
    pivotAnkle: isRight ? LM.RIGHT_ANKLE : LM.LEFT_ANKLE,
  };
}

/**
 * フレームから身体の縦方向スパン（正規化単位）を推定。
 * ストライド長%身長の正規化に使う（身長キャリブレーションの簡易代替）。
 * 鼻〜足首の y 差の最大を身長プロキシとする（直立に近いフレームで最も正確）。
 */
export function estimateBodyHeightNormalized(landmarks: NormalizedLandmark[]): number | null {
  const nose = landmarks[LM.NOSE];
  const lAnkle = landmarks[LM.LEFT_ANKLE];
  const rAnkle = landmarks[LM.RIGHT_ANKLE];
  if (!nose || (!lAnkle && !rAnkle)) return null;
  const ankleY = Math.max(lAnkle?.y ?? -Infinity, rAnkle?.y ?? -Infinity);
  const span = ankleY - nose.y;
  return span > 0 ? span : null;
}
