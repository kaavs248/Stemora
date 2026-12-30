
import "dotenv/config";
import { blockchainService } from "./src/services/blockchain.service";

async function main() {
  const connection = await blockchainService.getConnectionInfo();
  console.log("Connected:", connection);

  const consentId = "CONSENT-E2E-1792561048424";

  const result = await blockchainService.revokeConsent(consentId);

  console.log("Consent revoked successfully");
  console.log("Consent ID:", consentId);
  console.log("Transaction hash:", result.transactionHash);
  console.log("Block number:", result.blockNumber);
}

main().catch((error) => {
  console.error("Consent revocation failed:", error);
  process.exitCode = 1;
});
