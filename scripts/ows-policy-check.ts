import { evaluateSpendPolicy } from "../src/ows/evaluateSpendPolicy";

const input = await new Response(Bun.stdin.stream()).text();
const payload = input ? (JSON.parse(input) as Record<string, unknown>) : {};
const context = (payload.context ?? payload) as Record<string, unknown>;
const decision = evaluateSpendPolicy({
  amountUsd: Number(context.amountUsd ?? 0),
  testsPassed: Boolean(context.testsPassed),
  dailySpentUsd: Number(context.dailySpentUsd ?? 0),
});

console.log(JSON.stringify(decision));
