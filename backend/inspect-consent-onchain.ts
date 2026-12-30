import "dotenv/config";
import { JsonRpcProvider, Contract } from "ethers";

async function main() {
  const provider = new JsonRpcProvider(
    process.env.BLOCKCHAIN_RPC_URL
  );

  const address = process.env.CONSENT_MANAGER_ADDRESS;
  if (!address) throw new Error("CONSENT_MANAGER_ADDRESS is missing.");

  const contract = new Contract(
    address,
    [
      "function getConsent(string consentId) view returns (string,string,string,string,string,string,uint256,uint256,uint8,bytes32,uint256)",
      "function isConsentActive(string consentId) view returns (bool)",
    ],
    provider
  );

  const consentId = "62a3db45-02ca-412b-b90d-c68e6f4a221e";

  console.log("RPC chain:", (await provider.getNetwork()).chainId.toString());
  console.log("Contract:", address);

  try {
    const c = await contract.getFunction("getConsent")(consentId);
    const active = await contract.getFunction("isConsentActive")(consentId);

    console.log("ON-CHAIN CONSENT FOUND");
    console.log(JSON.stringify({
      consentId: c[0],
      sampleId: c[1],
      donorReference: c[2],
      organization: c[3],
      purpose: c[4],
      usageType: c[5],
      validFrom: c[6].toString(),
      validUntil: c[7].toString(),
      status: Number(c[8]) === 0 ? "ACTIVE" : "REVOKED",
      restrictionsHash: c[9],
      updatedAt: c[10].toString(),
      isActiveNow: active,
    }, null, 2));
  } catch (error) {
    console.log("ON-CHAIN CONSENT READ FAILED");
    console.log(error instanceof Error ? error.message : String(error));
  }

  await provider.destroy();
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});

