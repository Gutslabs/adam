import policy from "./policy.json";

export type SpendPolicyDecision = {
  allow: boolean;
  reason: string | null;
};

export type SpendPolicyContext = {
  amountUsd: number;
  testsPassed: boolean;
  dailySpentUsd: number;
};

export const evaluateSpendPolicy = ({
  amountUsd,
  testsPassed,
  dailySpentUsd,
}: SpendPolicyContext): SpendPolicyDecision => {
  const config = policy.config;

  if (config.requireTestsPassed && !testsPassed) {
    return {
      allow: false,
      reason: "tests_passed_required",
    };
  }

  if (amountUsd > config.maxSingleSpendUsd) {
    return {
      allow: false,
      reason: "max_single_spend_exceeded",
    };
  }

  if (dailySpentUsd + amountUsd > config.maxDailySpendUsd) {
    return {
      allow: false,
      reason: "max_daily_spend_exceeded",
    };
  }

  return {
    allow: true,
    reason: null,
  };
};
