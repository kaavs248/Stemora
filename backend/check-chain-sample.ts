import "dotenv/config";
import { blockchainService } from "./src/services/blockchain.service";

async function main() {
  const sampleCode = "SC-2026-5E553D24E995";
  const sample = await blockchainService.getSample(sampleCode);
  console.log("Blockchain sample:", sample);
}

main().catch(console.error);
