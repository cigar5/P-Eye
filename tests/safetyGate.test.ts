/**
 * 層0 安全ゲート ユニットテスト
 * ハード安全ルール（Codex）: 痛みは全てをオーバーライド、低品質映像は分析を止める。
 */

import { describe, expect, test } from 'vitest';

import {
  evaluateCaptureQuality,
  evaluateSafetyGate,
  type CaptureQualityInput,
} from '../core/scoring/safetyGate.js';
import type { SafetyGateInput } from '../core/types.js';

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

describe('evaluateCaptureQuality', () => {
  test('良好な撮影 → passed', () => {
    const q = evaluateCaptureQuality(goodCapture());
    expect(q.passed).toBe(true);
    expect(q.issues).toHaveLength(0);
  });

  test('全身が入っていない → 不合格', () => {
    const q = evaluateCaptureQuality(goodCapture({ fullBodyInFrame: false }));
    expect(q.passed).toBe(false);
    expect(q.issues.join()).toContain('全身');
  });

  test('低可視性 → 不合格', () => {
    const q = evaluateCaptureQuality(goodCapture({ meanLandmarkVisibility: 0.4 }));
    expect(q.passed).toBe(false);
    expect(q.issues.join()).toContain('可視性');
  });

  test('fps 低すぎ → 不合格', () => {
    const q = evaluateCaptureQuality(goodCapture({ fps: 15 }));
    expect(q.passed).toBe(false);
    expect(q.issues.join()).toContain('fps');
  });

  test('踏み出し脚がカメラ反対側 → 警告だが致命ではない（passed維持）', () => {
    const q = evaluateCaptureQuality(goodCapture({ frontLegCameraSide: false }));
    expect(q.passed).toBe(true);
    expect(q.issues.join()).toContain('オクルージョン');
  });

  test('モーションブラー → 警告だが致命ではない', () => {
    const q = evaluateCaptureQuality(goodCapture({ motionBlurSuspected: true }));
    expect(q.passed).toBe(true);
    expect(q.issues.join()).toContain('ブラー');
  });
});

describe('evaluateSafetyGate', () => {
  const noPain: SafetyGateInput = { hasPain: false };

  test('痛みなし・良好撮影 → blockAnalysis=false', () => {
    const r = evaluateSafetyGate(noPain, goodCapture());
    expect(r.blockAnalysis).toBe(false);
  });

  test('痛みあり → blockAnalysis=true（撮影が良好でもオーバーライド）', () => {
    const r = evaluateSafetyGate({ hasPain: true, painDetail: '肘の内側' }, goodCapture());
    expect(r.blockAnalysis).toBe(true);
    expect(r.reason).toContain('休養');
    expect(r.reason).toContain('肘の内側');
  });

  test('痛みは撮影品質より優先（痛みあり+低品質でも痛み理由が先）', () => {
    const r = evaluateSafetyGate({ hasPain: true }, goodCapture({ fps: 10 }));
    expect(r.blockAnalysis).toBe(true);
    expect(r.reason).toContain('痛み');
  });

  test('痛みなし・撮影品質不合格 → blockAnalysis=true', () => {
    const r = evaluateSafetyGate(noPain, goodCapture({ fullBodyInFrame: false }));
    expect(r.blockAnalysis).toBe(true);
    expect(r.reason).toContain('撮影品質');
  });

  test('危険を煽る医療的断定語を使わない', () => {
    const r = evaluateSafetyGate({ hasPain: true }, goodCapture());
    // 「診断」「危険」等の断定でなく相談・休養の促し
    expect(r.reason).toMatch(/相談|休養/);
    expect(r.reason).not.toContain('診断');
  });
});
