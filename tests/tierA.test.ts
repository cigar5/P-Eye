/**
 * Tier A 指標 ユニットテスト（合成フレームで幾何を検証）
 */

import { describe, expect, test } from 'vitest';

import { LM } from '../core/metrics/geometry.js';
import {
  computeTierAMetrics,
  leadKneeFlexion,
  strideLengthPercent,
  trunkForwardTilt,
  type EventFrames,
} from '../core/metrics/tierA.js';
import type { NormalizedLandmark, PoseFrame } from '../core/types.js';

/** 33 ランドマークを (0.5,0.5) で埋め、指定 index を上書きするフレーム生成 */
function frame(overrides: Record<number, [number, number]>, timestamp = 0): PoseFrame {
  const landmarks: NormalizedLandmark[] = [];
  for (let i = 0; i < 33; i++) landmarks.push({ x: 0.5, y: 0.5, z: 0, visibility: 1 });
  for (const [idx, [x, y]] of Object.entries(overrides)) {
    landmarks[Number(idx)] = { x, y, z: 0, visibility: 1 };
  }
  return { landmarks, timestamp };
}

describe('trunkForwardTilt', () => {
  test('直立（肩が腰の真上）→ 前傾≈0°', () => {
    const lms = frame({
      [LM.LEFT_HIP]: [0.45, 0.6],
      [LM.RIGHT_HIP]: [0.55, 0.6],
      [LM.LEFT_SHOULDER]: [0.45, 0.3],
      [LM.RIGHT_SHOULDER]: [0.55, 0.3],
    }).landmarks;
    const t = trunkForwardTilt(lms)!;
    expect(t).toBeLessThan(5);
  });

  test('45°前傾（肩が斜め前上）→ ≈45°', () => {
    // midHip (0.5,0.6) → midShoulder を右上45°方向に
    const lms = frame({
      [LM.LEFT_HIP]: [0.45, 0.6],
      [LM.RIGHT_HIP]: [0.55, 0.6],
      [LM.LEFT_SHOULDER]: [0.65, 0.4],
      [LM.RIGHT_SHOULDER]: [0.75, 0.4],
    }).landmarks;
    // midShoulder (0.7,0.4): 水平+0.2, 上+0.2 → 鉛直から45°
    const t = trunkForwardTilt(lms)!;
    expect(t).toBeGreaterThan(40);
    expect(t).toBeLessThan(50);
  });

  test('ランドマーク欠落 → null', () => {
    const lms = frame({}).landmarks;
    lms[LM.LEFT_HIP] = undefined as unknown as NormalizedLandmark;
    expect(trunkForwardTilt(lms)).toBeNull();
  });
});

describe('leadKneeFlexion（右投げ、踏み出し脚=左）', () => {
  test('完全伸展（股-膝-足首が一直線）→ 屈曲≈0°', () => {
    const lms = frame({
      [LM.LEFT_HIP]: [0.5, 0.4],
      [LM.LEFT_KNEE]: [0.5, 0.6],
      [LM.LEFT_ANKLE]: [0.5, 0.8],
    }).landmarks;
    const f = leadKneeFlexion(lms, 'right')!;
    expect(f).toBeLessThan(5);
  });

  test('90°屈曲（内角90°）→ 屈曲≈90°', () => {
    // 膝を頂点に、股が真上・足首が真横 → 内角90°、屈曲=180-90=90
    const lms = frame({
      [LM.LEFT_HIP]: [0.5, 0.4],
      [LM.LEFT_KNEE]: [0.5, 0.6],
      [LM.LEFT_ANKLE]: [0.7, 0.6],
    }).landmarks;
    const f = leadKneeFlexion(lms, 'right')!;
    expect(f).toBeGreaterThan(85);
    expect(f).toBeLessThan(95);
  });
});

describe('strideLengthPercent', () => {
  test('足間水平0.5・身長1.0 → 50%身長', () => {
    const lms = frame({
      [LM.LEFT_ANKLE]: [0.2, 0.8], // stride (右投げ)
      [LM.RIGHT_ANKLE]: [0.7, 0.8], // pivot
    }).landmarks;
    const s = strideLengthPercent(lms, 'right', 1.0)!;
    expect(s).toBeCloseTo(50, 1);
  });

  test('身長0 → null（ゼロ除算回避）', () => {
    const lms = frame({ [LM.LEFT_ANKLE]: [0.2, 0.8], [LM.RIGHT_ANKLE]: [0.7, 0.8] }).landmarks;
    expect(strideLengthPercent(lms, 'right', 0)).toBeNull();
  });
});

describe('computeTierAMetrics 統合', () => {
  const fc = frame(
    {
      [LM.LEFT_HIP]: [0.45, 0.5],
      [LM.RIGHT_HIP]: [0.55, 0.5],
      [LM.LEFT_KNEE]: [0.45, 0.68],
      [LM.LEFT_ANKLE]: [0.55, 0.85],
      [LM.RIGHT_ANKLE]: [0.75, 0.85],
      [LM.NOSE]: [0.5, 0.2],
    },
    3.3,
  );
  const rel = frame(
    {
      [LM.LEFT_HIP]: [0.45, 0.55],
      [LM.RIGHT_HIP]: [0.55, 0.55],
      [LM.LEFT_SHOULDER]: [0.6, 0.35],
      [LM.RIGHT_SHOULDER]: [0.7, 0.35],
      [LM.LEFT_KNEE]: [0.5, 0.72],
      [LM.LEFT_ANKLE]: [0.5, 0.9],
    },
    3.44,
  );

  test('全イベント揃い → 4指標返る、体幹前傾は high', () => {
    const events: EventFrames = { footContact: fc, release: rel };
    const results = computeTierAMetrics(events, { handedness: 'right', ageCategory: 'youth' });
    expect(results).toHaveLength(4);
    const tilt = results.find((r) => r.key === 'trunkForwardTilt')!;
    expect(tilt.effectiveConfidence).toBe('high');
    expect(tilt.value).not.toBeNull();
  });

  test('イベント欠落 → 該当指標 value=null / suppressed', () => {
    const events: EventFrames = { footContact: null, release: rel };
    const results = computeTierAMetrics(events, { handedness: 'right', ageCategory: 'youth' });
    const knee = results.find((r) => r.key === 'leadKneeFlexionFC')!;
    expect(knee.value).toBeNull();
    expect(knee.effectiveConfidence).toBe('suppressed');
  });

  test('身長プロキシ未指定のストライドは medium + 参考ノート', () => {
    const events: EventFrames = { footContact: fc, release: rel };
    const results = computeTierAMetrics(events, { handedness: 'right', ageCategory: 'youth' });
    const stride = results.find((r) => r.key === 'strideLength')!;
    expect(stride.effectiveConfidence).toBe('medium');
    expect(stride.displayNote).toContain('キャリブレーション');
  });

  test('youth と adult でストライドの理想レンジが切り替わる', () => {
    const events: EventFrames = { footContact: fc, release: rel };
    const y = computeTierAMetrics(events, { handedness: 'right', ageCategory: 'youth' }).find(
      (r) => r.key === 'strideLength',
    )!;
    const a = computeTierAMetrics(events, { handedness: 'right', ageCategory: 'adult' }).find(
      (r) => r.key === 'strideLength',
    )!;
    expect(y.idealRange!.min).toBeLessThan(a.idealRange!.min);
    expect(y.idealRange!.source).toContain('youth');
  });
});
