
import "dotenv/config";
import { JsonRpcProvider, Contract } from "ethers";
import { readFileSync } from "node:fs";

async function main() {
  const provider = new JsonRpcProvider("http://127.0.0.1:8545");

  try {
    const deployment = JSON.parse(
      readFileSync("../deployment.json", "utf8")
    );

    console.log("Chain ID:", (await provider.getNetwork()).chainId);
    console.log("Deployment addresses:", deployment);

    const registryAddress =
      deployment.SampleRegistry ?? deployment.sampleRegistry;

    if (!registryAddress) {
      console.log(
        "Could not identify SampleRegistry address in deployment.json"
      );
      return;
    }

    const registry = new Contract(
      registryAddress,
      [
        "function getSample(string sampleId) view returns (tuple(string sampleId, string donorReference, uint8 status, address custodian))",
      ],
      provider
    );

    if (typeof registry.getSample !== "function") {
      throw new Error("SampleRegistry getSample method is unavailable");
    }

    try {
      const sample = await registry.getSample(
        "SC-2026-5E553D24E995"
      );
      console.log("On-chain sample:", sample);
    } catch (error) {
      console.log("Sample lookup failed:", String(error));
    }
  } finally {
    await provider.destroy();
  }
}

main().catch(console.error);
