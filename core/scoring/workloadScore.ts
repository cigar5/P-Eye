/**
 * 層A: ワークロード・ステータス（design §3）
 *
 * 映像不要・予防の主エンジン。MLB Pitch Smart 準拠（core/data/pitchSmart.ts、公式検証済み）。
 *
 * 設計原則:
 *   - youth は「投球数 × 疲労」が支配的リスク（W2: HR≈36倍）
 *   - 「ワークロードは良いメカニクスをオーバーライド」（Codex 合議）
 *   - 傷害確率を出さない。ガイドラインに対する状態（ok/caution/over）を示す
 */

import { guidelineForAge, type PitchSmartGuideline } from '../data/pitchSmart.js';
import type { WorkloadInput, WorkloadStatus } from '../types.js';

/** ある投球数に対して Pitch Smart が要求する休養日数を返す */
export function requiredRestDays(guideline: PitchSmartGuideline, pitchCount: number): number {
  if (pitchCount <= 0) return 0;
  for (const t of guideline.restThresholds) {
    if (pitchCount <= t.maxPitches) return t.restDays;
  }
  // restThresholds は最後が Infinity 前提だが、念のため最大値
  const last = guideline.restThresholds[guideline.restThresholds.length - 1];
  return last?.restDays ?? 0;
}

/**
 * ワークロード状態を算出。
 * level:
 *   - 'over'    : 当日投球数が年齢別上限を超過、または必要休養が不足
 *   - 'caution' : 上限の 80% 以上、またはコンテキストリスクあり
 *   - 'ok'      : それ以外
 */
export function computeWorkloadStatus(input: WorkloadInput): WorkloadStatus {
  const guideline = guidelineForAge(input.ageYears);
  const dailyLimit = guideline.dailyMax;
  const pitchCountRatio = dailyLimit > 0 ? input.pitchCountToday / dailyLimit : 0;

  // 直近の登板でどれだけ投げたかは pitchCountToday を用いる
  // （前回登板の球数が別途あるなら requiredRestDays に渡す設計余地。M0 は当日ベース）
  const requiredRest = requiredRestDays(guideline, input.pitchCountToday);
  const restSufficient = input.restDaysSinceLast >= requiredRest;

  const contextFlags: string[] = [];
  if (input.throwsYearRound) contextFlags.push('通年投球（休養期の確保を推奨）');
  if (input.alsoCatcher) contextFlags.push('捕手兼任（投球以外の送球負荷も加算）');
  if (input.rapidGrowth) contextFlags.push('急成長期（骨端線が靭帯より弱い時期）');
  if (input.priorInjury) contextFlags.push('既往あり（再発リスク、専門家の確認を）');
  if (input.fatigueSelfReport === 'high') contextFlags.push('強い疲労の自己申告');
  else if (input.fatigueSelfReport === 'moderate') contextFlags.push('中程度の疲労の自己申告');

  // level 判定（上位条件が優先）
  let level: WorkloadStatus['level'] = 'ok';
  const overLimit = input.pitchCountToday > dailyLimit;
  const restShortfall = !restSufficient;
  const highFatigue = input.fatigueSelfReport === 'high';

  if (overLimit || restShortfall || highFatigue) {
    level = 'over';
  } else if (pitchCountRatio >= 0.8 || contextFlags.length > 0) {
    level = 'caution';
  }

  return {
    pitchCountRatio,
    dailyLimit,
    requiredRestDays: requiredRest,
    restSufficient,
    contextFlags,
    level,
  };
}
