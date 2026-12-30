import "dotenv/config";
import { JsonRpcProvider, Contract } from "ethers";

async function main() {
  const provider = new JsonRpcProvider(process.env.BLOCKCHAIN_RPC_URL);
  const address = process.env.CONSENT_MANAGER_ADDRESS!;

  const contract = new Contract(
    address,
    [
      "function getConsent(string consentId) view returns (string,string,string,string,string,string,uint256,uint256,uint8,bytes32,uint256)",
      "function isConsentActive(string consentId) view returns (bool)",
    ],
    provider
  );

  const consentId = "62a3db45-02ca-412b-b90d-c68e6f4a221e";
  const block = await provider.getBlock("latest");
  if (!block) throw new Error("Latest block unavailable.");

  const c = await contract.getFunction("getConsent")(consentId);
  const validFrom = Number(c[6]);
  const validUntil = Number(c[7]);
  const now = block.timestamp;

  console.log(JSON.stringify({
    chainTimestamp: now,
    validFrom,
    validUntil,
    secondsUntilValid: Math.max(0, validFrom - now),
    secondsUntilExpiry: validUntil - now,
    isConsentActive: await contract.getFunction("isConsentActive")(consentId),
  }, null, 2));

  await provider.destroy();
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});

