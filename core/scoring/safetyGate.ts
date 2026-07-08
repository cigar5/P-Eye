/**
 * 層0: 安全ゲート（design §3, §6.1）— 全スコアをオーバーライド
 *
 * Codex 合議で新設。フォームより上位の安全層:
 *   1. 痛みゲート: 痛み/しびれ/速度低下の申告があれば分析を止め、休養＋相談を促す
 *   2. 撮影品質ゲート: アングル/fps/可視性/画角/前脚の向き/ブラーを採点し、
 *      不合格なら該当スコアを抑制（バッジだけにしない = 不確実性の伝播）
 *
 * ハード安全ルール（Codex）:
 *   - 痛みは全スコアをオーバーライド
 *   - 低信頼度映像はリスク結論を抑制
 *   - フォームスコアを傷害確率として提示しない
 *   - 子供に「危険」言語を使わない → 「休養して大人/専門家に相談」
 */

import type {
  CaptureMode,
  CaptureQuality,
  SafetyGateInput,
  SafetyGateResult,
} from '../types.js';

/** 撮影品質の最低要件（design §5A, §7 / W3） */
export const CAPTURE_QUALITY_THRESHOLDS = {
  /** これ未満の平均 visibility は不合格 */
  minMeanVisibility: 0.5,
  /** 高fps 推奨ライン（kinematic sequence 用）。未満は sequence 系を抑制 */
  recommendedFps: 120,
  /** 最低 fps。未満は全フォーム分析を抑制 */
  minFps: 25,
} as const;

export interface CaptureQualityInput {
  cameraMode: CaptureMode;
  fps: number;
  fullBodyInFrame: boolean;
  frontLegCameraSide: boolean;
  meanLandmarkVisibility: number;
  motionBlurSuspected: boolean;
}

/** 撮影品質を採点。passed=false なら該当フォームスコアを抑制する */
export function evaluateCaptureQuality(input: CaptureQualityInput): CaptureQuality {
  const issues: string[] = [];

  if (!input.fullBodyInFrame) {
    issues.push('全身が画角に入っていません（脚上げ〜フォロースルーが切れる恐れ）');
  }
  if (!input.frontLegCameraSide) {
    issues.push('踏み出し脚がカメラの反対側です（オクルージョンで誤差が倍増、W3）');
  }
  if (input.meanLandmarkVisibility < CAPTURE_QUALITY_THRESHOLDS.minMeanVisibility) {
    issues.push(
      `ランドマーク可視性が低い（平均 ${input.meanLandmarkVisibility.toFixed(2)} < ${CAPTURE_QUALITY_THRESHOLDS.minMeanVisibility}）`,
    );
  }
  if (input.fps < CAPTURE_QUALITY_THRESHOLDS.minFps) {
    issues.push(`fps が低すぎます（${input.fps} < ${CAPTURE_QUALITY_THRESHOLDS.minFps}）`);
  }
  if (input.motionBlurSuspected) {
    issues.push('モーションブラーの疑い（明るい場所・高速シャッター推奨）');
  }

  // passed: 致命的な問題（可視性/fps下限/画角）がないこと。
  // frontLeg・blur は警告だが致命ではない（該当指標のみ後段で抑制）
  const fatal =
    !input.fullBodyInFrame ||
    input.meanLandmarkVisibility < CAPTURE_QUALITY_THRESHOLDS.minMeanVisibility ||
    input.fps < CAPTURE_QUALITY_THRESHOLDS.minFps;

  return {
    cameraMode: input.cameraMode,
    fps: input.fps,
    fullBodyInFrame: input.fullBodyInFrame,
    frontLegCameraSide: input.frontLegCameraSide,
    meanLandmarkVisibility: input.meanLandmarkVisibility,
    motionBlurSuspected: input.motionBlurSuspected,
    passed: !fatal,
    issues,
  };
}

/**
 * 安全ゲートを評価。
 * blockAnalysis=true なら、フォームのスコアリングを続行してはならない。
 */
export function evaluateSafetyGate(
  safety: SafetyGateInput,
  capture: CaptureQualityInput,
): SafetyGateResult {
  const captureQuality = evaluateCaptureQuality(capture);

  // 痛みは全てをオーバーライド。分析を止める。
  if (safety.hasPain) {
    return {
      blockAnalysis: true,
      reason:
        '痛み・しびれ・違和感の申告があります。フォーム分析より休養を優先してください。' +
        '症状が続く場合は保護者・指導者・医療機関に相談を。' +
        (safety.painDetail ? `（申告: ${safety.painDetail}）` : ''),
      captureQuality,
    };
  }

  // 撮影品質が致命的に不足する場合もフォーム分析はブロック（誤った所見を出さない）
  if (!captureQuality.passed) {
    return {
      blockAnalysis: true,
      reason:
        '撮影品質がフォーム分析の最低要件を満たしていません。撮り直しを推奨します。',
      captureQuality,
    };
  }

  return {
    blockAnalysis: false,
    captureQuality,
  };
}
