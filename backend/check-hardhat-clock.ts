import "dotenv/config";
import { JsonRpcProvider } from "ethers";

async function main() {
  const provider = new JsonRpcProvider(process.env.BLOCKCHAIN_RPC_URL);

  const before = await provider.getBlock("latest");
  console.log("Latest block number:", before?.number);
  console.log("Latest block timestamp:", before?.timestamp);

  const blockNumber = await provider.getBlockNumber();
  console.log("Provider block number:", blockNumber);

  await provider.destroy();
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
