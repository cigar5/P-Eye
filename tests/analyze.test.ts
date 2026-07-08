/**
 * 統合テスト — analyze() の三層パイプライン end-to-end
 */

import { describe, expect, test } from 'vitest';

import { analyze, type AnalyzeInput } from '../core/analyze.js';
import { LM } from '../core/metrics/geometry.js';
import type { CaptureQualityInput } from '../core/scoring/safetyGate.js';
import type { NormalizedLandmark, PoseFrame } from '../core/types.js';

/** 投球らしい合成フレーム列（手首速度ピークを中盤に作り release を検出させる） */
function syntheticPitch(n: number, fps: number): PoseFrame[] {
  const frames: PoseFrame[] = [];
  for (let i = 0; i < n; i++) {
    const p = i / n;
    const landmarks: NormalizedLandmark[] = [];
    for (let k = 0; k < 33; k++) landmarks.push({ x: 0.5, y: 0.5, z: 0, visibility: 1 });
    // 主要関節にそれらしい動きを与える
    landmarks[LM.NOSE] = { x: 0.5, y: 0.2, z: 0, visibility: 1 };
    landmarks[LM.LEFT_HIP] = { x: 0.45, y: 0.55, z: 0, visibility: 1 };
    landmarks[LM.RIGHT_HIP] = { x: 0.55, y: 0.55, z: 0, visibility: 1 };
    landmarks[LM.LEFT_SHOULDER] = { x: 0.45 + 0.15 * p, y: 0.35, z: 0, visibility: 1 };
    landmarks[LM.RIGHT_SHOULDER] = { x: 0.55 + 0.15 * p, y: 0.35, z: 0, visibility: 1 };
    // 投げ手（右）手首を中盤で大きく動かす
    const wristY = 0.5 - 0.3 * Math.sin(p * Math.PI);
    landmarks[LM.RIGHT_WRIST] = { x: 0.5 + 0.35 * p, y: wristY, z: 0, visibility: 1 };
    landmarks[LM.RIGHT_ELBOW] = { x: 0.52 + 0.2 * p, y: 0.4, z: 0, visibility: 1 };
    // 踏み出し脚（左）: 膝を上げてから接地
    const kneeY = 0.7 - 0.15 * Math.exp(-((p - 0.3) ** 2) / 0.02);
    landmarks[LM.LEFT_KNEE] = { x: 0.45, y: kneeY, z: 0, visibility: 1 };
    landmarks[LM.LEFT_ANKLE] = { x: 0.4 + 0.2 * p, y: 0.85, z: 0, visibility: 1 };
    landmarks[LM.RIGHT_ANKLE] = { x: 0.6, y: 0.85, z: 0, visibility: 1 };
    frames.push({ landmarks, timestamp: i / fps });
  }
  return frames;
}

function goodCapture(overrides: Partial<CaptureQualityInput> = {}): CaptureQualityInput {
  return {
    cameraMode: 'sagittal',
    fps: 120,
    fullBodyInFrame: true,
    frontLegCameraSide: true,
    meanLandmarkVisibility: 0.9,
    motionBlurSuspected: false,
    ...overrides,
  };
}

function baseInput(overrides: Partial<AnalyzeInput> = {}): AnalyzeInput {
  return {
    frames: syntheticPitch(60, 120),
    handedness: 'right',
    ageYears: 11,
    sampleRate: 120,
    pitchType: 'set',
    safety: { hasPain: false },
    capture: goodCapture(),
    workload: { ageYears: 11, pitchCountToday: 20, restDaysSinceLast: 4 },
    ...overrides,
  };
}

describe('analyze() 三層パイプライン', () => {
  test('正常系: safety通過・workload算出・form(Tier A)生成', () => {
    const out = analyze(baseInput());
    expect(out.safety.blockAnalysis).toBe(false);
    expect(out.workload).not.toBeNull();
    expect(out.form).not.toBeNull();
    expect(out.form!.metrics.length).toBe(4);
    expect(out.meta.analyzerVersion).toContain('M1');
  });

  test('痛みゲート: form=null で分析停止（workload は出る）', () => {
    const out = analyze(baseInput({ safety: { hasPain: true, painDetail: '肩の後ろ' } }));
    expect(out.safety.blockAnalysis).toBe(true);
    expect(out.form).toBeNull();
    expect(out.workload).not.toBeNull(); // ワークロードは映像と独立で常に出る
    expect(out.safety.reason).toContain('休養');
  });

  test('撮影品質不合格: form=null', () => {
    const out = analyze(baseInput({ capture: goodCapture({ fullBodyInFrame: false }) }));
    expect(out.safety.blockAnalysis).toBe(true);
    expect(out.form).toBeNull();
  });

  test('ワークロード超過は form とは独立に over 判定', () => {
    const out = analyze(
      baseInput({ workload: { ageYears: 11, pitchCountToday: 90, restDaysSinceLast: 0 } }),
    );
    expect(out.workload!.level).toBe('over');
  });

  test('単発解析は trendEligible=false + 警告', () => {
    const out = analyze(baseInput({ pitchCountAnalyzed: 1 }));
    expect(out.form!.trendEligible).toBe(false);
    expect(out.warnings.some((w) => w.includes('5 球'))).toBe(true);
  });

  test('Review/Efficiency は M1 では suppressed（測れたフリをしない）', () => {
    const out = analyze(baseInput());
    expect(out.form!.review.suppressed).toBe(true);
    expect(out.form!.efficiency.suppressed).toBe(true);
    expect(out.form!.review.suppressReason).toContain('M3');
  });

  test('15歳以上は adult カテゴリ', () => {
    const out = analyze(baseInput({ ageYears: 16, workload: { ageYears: 16, pitchCountToday: 20, restDaysSinceLast: 4 } }));
    expect(out.meta.ageCategory).toBe('adult');
  });
});
