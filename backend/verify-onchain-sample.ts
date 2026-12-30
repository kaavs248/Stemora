import "dotenv/config";
import { ethers } from "ethers";
import fs from "node:fs";
import path from "node:path";

async function main() {
  const rpcUrl = process.env.BLOCKCHAIN_RPC_URL;
  if (!rpcUrl) throw new Error("BLOCKCHAIN_RPC_URL is missing");

  const deploymentPath = path.resolve("../deployment.json");
  const deployment = JSON.parse(fs.readFileSync(deploymentPath, "utf8"));
  const artifactPath = path.resolve("../artifacts/contracts/samplereg.sol/SampleRegistry.json");
  const artifact = JSON.parse(fs.readFileSync(artifactPath, "utf8"));

  const provider = new ethers.JsonRpcProvider(rpcUrl);
  const contract = new ethers.Contract(
    deployment.SampleRegistry,
    artifact.abi,
    provider
  );

  const sampleCode = "SC-2026-5E553D24E995";
  const sample = await contract.getFunction("getSample")(sampleCode);
  const statusNames = [
    "COLLECTED",
    "PROCESSING",
    "TESTING",
    "STORED",
    "TRANSFERRED",
    "RELEASED",
    "DESTROYED"
  ];
  const status = Number(sample[2]);

  console.log("Sample code:", sampleCode);
  console.log("On-chain status:", statusNames[status] ?? `UNKNOWN (${status})`);
  console.log("Donor reference:", sample[1]);
  console.log("Custodian:", sample[3]);

  if (status !== 1) {
    throw new Error("Expected on-chain status PROCESSING");
  }

  console.log("PASS: blockchain status matches PostgreSQL PROCESSING");
  await provider.destroy();
}

main().catch((error) => {
  console.error("Verification failed:", error.message);
  process.exitCode = 1;
});


