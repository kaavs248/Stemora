import "dotenv/config";
import { blockchainService } from "./src/services/blockchain.service";

async function main() {
  const consentId = "62a3db45-02ca-412b-b90d-c68e6f4a221e";

  const connection = await blockchainService.getConnectionInfo();
  console.log("Blockchain connection:", connection);

  const active = await blockchainService.isConsentActive(consentId);

  console.log("Consent ID:", consentId);
  console.log("On-chain active:", active);

  if (!active) {
    throw new Error(
      "Consent is not active on-chain. Investigate before declaring integration verified.",
    );
  }

  console.log("PASS: consent is active on-chain.");
}

main()
  .catch((error) => {
    console.error("ON-CHAIN VERIFICATION FAILED:", error.message);
    process.exitCode = 1;
  });
