import "dotenv/config";
import { blockchainService } from "./src/services/blockchain.service";

async function main() {
  console.log("Connection:", await blockchainService.getConnectionInfo());
  console.log(
    "On-chain sample:",
    await blockchainService.getSample("SC-2026-5E553D24E995")
  );
}

main().catch((error) => {
  console.error("Sample check failed:", error);
  process.exitCode = 1;
});
