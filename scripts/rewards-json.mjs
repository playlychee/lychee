import { readFileSync } from "node:fs";

/** Reads contracts/script/rewards.json keeping amountPerPull exact (it's a bare integer > 2^53). */
export function readRewards(path = "contracts/script/rewards.json") {
  const text = readFileSync(path, "utf8").replace(/"amountPerPull": (\d+)/g, '"amountPerPull": "$1"');
  return JSON.parse(text).rewards;
}
