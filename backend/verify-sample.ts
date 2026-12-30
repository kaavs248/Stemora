import "dotenv/config";
import { JsonRpcProvider, Contract } from "ethers";

async function main() {
  const provider = new JsonRpcProvider(
    process.env.BLOCKCHAIN_RPC_URL
  );

  const address = process.env.SAMPLE_REGISTRY_ADDRESS!;

  const abi = [
    "function getSample(string sampleId) view returns (string, string, uint8, uint256, uint256, address, bytes32)"
  ];

  const registry = new Contract(address, abi, provider);

  const sampleCode = "SC-2026-D759DF0982F1";
  const getSample = registry.getFunction("getSample");
  const result = await getSample(sampleCode);

  const statuses: Record<number, string> = {
    0: "COLLECTED",
    1: "PROCESSING",
    2: "TESTING",
    3: "STORED",
    4: "TRANSFERRED",
    5: "RELEASED",
    6: "DESTROYED",
  };

  console.log({
    sampleId: result[0],
    donorReference: result[1],
    status: statuses[Number(result[2])] ?? `UNKNOWN (${result[2]})`,
    custodian: result[5],
    metadataHash: result[6],
  });

  await provider.destroy();
}

main().catch((error) => {
  console.error("Blockchain verification failed:", error.message);
  process.exitCode = 1;
});

