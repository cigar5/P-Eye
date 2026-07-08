/**
 * 投球モーション窓検出
 *
 * 手首速度のピーク = リリースの瞬間を基点に、その前後を motion window とする。
 * 動画前半のセットアップ・後半のフィニッシュを除外することで、
 * フェーズ検出器が「実投球区間」のみを対象にできる。
 *
 * 既存合格実装 (output/2026-05-09T05-10-03/src/utils/motionWindow.ts) を流用。
 */

import { LM, type Handedness, type MotionWindow, type PoseFrame } from './detectorTypes.js';

const PRE_RELEASE_SEC = 1.8;
const POST_RELEASE_SEC = 0.5;
const MIN_PEAK_VELOCITY = 0.015;

function getThrowingWristIndex(handedness: Handedness): number {
  return handedness === 'right' ? LM.RIGHT_WRIST : LM.LEFT_WRIST;
}

/** 2D 距離。z（単眼 MediaPipe で低精度）を除外し、release 検出の 2D 手首速度と前処理を統一
 *  （rebuild-review 2026-06 / Codex ROI #8） */
function distance2d(
  a: { x: number; y: number },
  b: { x: number; y: number },
): number {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return Math.sqrt(dx * dx + dy * dy);
}

function fallbackWindow(frames: PoseFrame[]): MotionWindow {
  const first = frames[0];
  const last = frames[frames.length - 1];
  return {
    motionStart: first?.timestamp ?? 0,
    motionEnd: last?.timestamp ?? 0,
    detected: false,
  };
}

export function detectMotionWindow(
  frames: PoseFrame[],
  handedness: Handedness,
): MotionWindow {
  if (frames.length === 0) {
    return { motionStart: 0, motionEnd: 0, detected: false };
  }
  if (frames.length < 5) {
    return fallbackWindow(frames);
  }

  const wristIndex = getThrowingWristIndex(handedness);

  const velocities: number[] = new Array(frames.length).fill(0);
  for (let i = 1; i < frames.length; i++) {
    const cur = frames[i]?.landmarks[wristIndex];
    const prev = frames[i - 1]?.landmarks[wristIndex];
    const dt = (frames[i]?.timestamp ?? 0) - (frames[i - 1]?.timestamp ?? 0);
    if (!cur || !prev || dt <= 0) continue;
    velocities[i] = distance2d(cur, prev) / dt;
  }

  let peakIdx = 0;
  let peakVel = 0;
  for (let i = 0; i < velocities.length; i++) {
    const v = velocities[i] ?? 0;
    if (v > peakVel) {
      peakVel = v;
      peakIdx = i;
    }
  }

  if (peakVel < MIN_PEAK_VELOCITY) {
    return fallbackWindow(frames);
  }

  const releaseTime = frames[peakIdx]?.timestamp ?? 0;
  const videoStart = frames[0]?.timestamp ?? 0;
  const videoEnd = frames[frames.length - 1]?.timestamp ?? 0;

  const motionStart = Math.max(videoStart, releaseTime - PRE_RELEASE_SEC);
  const motionEnd = Math.min(videoEnd, releaseTime + POST_RELEASE_SEC);

  if (motionEnd - motionStart < 0.5) {
    return fallbackWindow(frames);
  }

  return { motionStart, motionEnd, detected: true };
}
