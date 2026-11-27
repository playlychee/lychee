// Regenerates typed ABIs for the frontend after `forge build`.
import { readFileSync, writeFileSync } from "node:fs";
const out = (name) => JSON.parse(readFileSync(`contracts/out/${name}.sol/${name}.json`, "utf8")).abi;
writeFileSync(
  "lib/blockchain/machine-abi.ts",
  `// Generated from contracts/out by scripts/export-abi.mjs — do not edit by hand.\nexport const lycheeMachineAbi = ${JSON.stringify(out("LycheeMachine"), null, 2)} as const;\n`,
);
console.log("wrote lib/blockchain/machine-abi.ts");
