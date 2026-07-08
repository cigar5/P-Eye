/**
 * 層A ワークロード ユニットテスト
 * Pitch Smart 公式値（core/data/pitchSmart.ts）に対する検証。
 */

import { describe, expect, test } from 'vitest';

import { guidelineForAge } from '../core/data/pitchSmart.js';
import { computeWorkloadStatus, requiredRestDays } from '../core/scoring/workloadScore.js';
import type { WorkloadInput } from '../core/types.js';

function base(overrides: Partial<WorkloadInput> = {}): WorkloadInput {
  return {
    ageYears: 10,
    pitchCountToday: 0,
    restDaysSinceLast: 7,
    ...overrides,
  };
}

describe('guidelineForAge', () => {
  test('10歳は 9-10 区分（上限75）', () => {
    expect(guidelineForAge(10).dailyMax).toBe(75);
  });
  test('12歳は 11-12 区分（上限85）', () => {
    expect(guidelineForAge(12).dailyMax).toBe(85);
  });
  test('範囲外の年少（5歳）は最小区分にクランプ', () => {
    expect(guidelineForAge(5).dailyMax).toBe(50);
  });
  test('範囲外の年長（30歳）は最大区分にクランプ', () => {
    expect(guidelineForAge(30).dailyMax).toBe(120);
  });
});

describe('requiredRestDays（Pitch Smart 公式マトリクス）', () => {
  test('9-10歳: 20球=休養0日', () => {
    expect(requiredRestDays(guidelineForAge(10), 20)).toBe(0);
  });
  test('9-10歳: 21球=休養1日（境界）', () => {
    expect(requiredRestDays(guidelineForAge(10), 21)).toBe(1);
  });
  test('9-10歳: 66球=休養4日（最大）', () => {
    expect(requiredRestDays(guidelineForAge(10), 66)).toBe(4);
  });
  test('17-18歳: 30球=休養0日、31球=休養1日', () => {
    const g = guidelineForAge(18);
    expect(requiredRestDays(g, 30)).toBe(0);
    expect(requiredRestDays(g, 31)).toBe(1);
  });
  test('19-22歳: 106球=休養5日（最上位）', () => {
    expect(requiredRestDays(guidelineForAge(20), 106)).toBe(5);
  });
  test('0球は休養0日', () => {
    expect(requiredRestDays(guidelineForAge(10), 0)).toBe(0);
  });
});

describe('computeWorkloadStatus', () => {
  test('上限内・十分休養・コンテキストなし → ok', () => {
    const s = computeWorkloadStatus(base({ pitchCountToday: 30, restDaysSinceLast: 7 }));
    expect(s.level).toBe('ok');
    expect(s.restSufficient).toBe(true);
  });

  test('上限超過 → over', () => {
    const s = computeWorkloadStatus(base({ ageYears: 10, pitchCountToday: 80 }));
    expect(s.level).toBe('over');
    expect(s.pitchCountRatio).toBeGreaterThan(1);
  });

  test('休養不足 → over', () => {
    // 10歳で 60球 = 休養3日必要。1日しか空けていない
    const s = computeWorkloadStatus(base({ pitchCountToday: 60, restDaysSinceLast: 1 }));
    expect(s.requiredRestDays).toBe(3);
    expect(s.restSufficient).toBe(false);
    expect(s.level).toBe('over');
  });

  test('上限の80%以上 → caution', () => {
    // 10歳 上限75、その80% = 60。62球 = ratio 0.83 だが休養は7日で足りる
    const s = computeWorkloadStatus(base({ pitchCountToday: 62, restDaysSinceLast: 7 }));
    // 62球は休養3日必要、7日空けているので restSufficient=true
    expect(s.restSufficient).toBe(true);
    expect(s.level).toBe('caution');
  });

  test('強い疲労申告 → over（フォームが良くてもオーバーライド）', () => {
    const s = computeWorkloadStatus(base({ pitchCountToday: 10, fatigueSelfReport: 'high' }));
    expect(s.level).toBe('over');
  });

  test('コンテキストフラグ（通年投球+既往） → caution 以上', () => {
    const s = computeWorkloadStatus(
      base({ pitchCountToday: 20, throwsYearRound: true, priorInjury: true }),
    );
    expect(s.contextFlags.length).toBeGreaterThanOrEqual(2);
    expect(s.level).not.toBe('ok');
  });

  test('pitchCountRatio が正しく計算される', () => {
    const s = computeWorkloadStatus(base({ ageYears: 12, pitchCountToday: 85 }));
    expect(s.dailyLimit).toBe(85);
    expect(s.pitchCountRatio).toBeCloseTo(1.0, 5);
  });
});
