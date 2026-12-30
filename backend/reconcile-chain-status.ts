import "dotenv/config";
import { blockchainService } from "./src/services/blockchain.service";

async function main() {
  const sampleId = "SC-2026-5E553D24E995";

  let sample = await blockchainService.getSample(sampleId);
  console.log("Initial status:", sample.status);

  if (sample.status === "COLLECTED") {
    const tx = await blockchainService.recordLifecycleEvent(sampleId, 1);
    console.log("COLLECTED -> PROCESSING transaction:", tx);
    sample = await blockchainService.getSample(sampleId);
    console.log("After first transition:", sample.status);
  }

  if (sample.status === "PROCESSING") {
    const tx = await blockchainService.recordLifecycleEvent(sampleId, 2);
    console.log("PROCESSING -> TESTING transaction:", tx);
    sample = await blockchainService.getSample(sampleId);
    console.log("After second transition:", sample.status);
  }

  if (sample.status !== "TESTING") {
    throw new Error(`Expected TESTING, got ${sample.status}`);
  }

  console.log("SUCCESS: blockchain sample is now TESTING.");
}

main().catch((error) => {
  console.error("Reconciliation failed:", error);
  process.exitCode = 1;
});
