import "dotenv/config";
import { JsonRpcProvider } from "ethers";
import { blockchainService } from "./src/services/blockchain.service";

async function main() {
  const provider = new JsonRpcProvider("http://127.0.0.1:8545");

  const addresses = {
    SampleRegistry: "0x9fE46736679d2D9a65F0992F2272dE9f3c7fa6e0",
    ConsentManager: "0xCf7Ed3AccA5a467e9e704C703E8D87F634fB0Fc9",
    AuditLogger: "0xDc64a140Aa3E981100a9becA4E685f962f0cF6C9",
    AccessControl: "0x5FC8d32690cc91D4c39d9d3abcBD16989F875707",
  };

  for (const [name, address] of Object.entries(addresses)) {
    const code = await provider.getCode(address);
    console.log(`${name}:`, code === "0x" ? "NO CONTRACT CODE" : "contract code exists");
  }

  try {
    console.log(
      "Sample via blockchain service:",
      await blockchainService.getSample("SC-2026-5E553D24E995")
    );
  } catch (error) {
    console.log("Service lookup error:", String(error));
  }

  await provider.destroy();
}

main().catch(console.error);
