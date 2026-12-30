import "dotenv/config";
import { blockchainService } from "./src/services/blockchain.service";

async function main() {
  const sampleCode = "SC-2026-7930EEEBF942";

  try {
    const sample = await blockchainService.getSample(sampleCode);
    console.log("ON-CHAIN SAMPLE FOUND:");
    console.log(JSON.stringify(sample, null, 2));
  } catch (error) {
    console.log("ON-CHAIN CHECK FAILED:");
    console.log(error instanceof Error ? error.message : String(error));
  }
}

main();
