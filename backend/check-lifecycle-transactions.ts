import "dotenv/config";
import { JsonRpcProvider } from "ethers";

async function main() {
  const provider = new JsonRpcProvider("http://127.0.0.1:8545");

  const hashes = [
    "0x262691df8781e9524c343abe585b201ca3f71e91be42a3031832fb7f9ef4d880",
    "0x275bf168b6521a2aeb3537b0bc01b4668d95cb2c1ad8f32a8f34aa19993cf752",
    "0x1a7244318cba9056e03af34c89493b78aa867254dece6ea2b329f2d93fb27b33",
  ];

  console.log("Current chain ID:", (await provider.getNetwork()).chainId);

  for (const hash of hashes) {
    const receipt = await provider.getTransactionReceipt(hash);
    console.log(hash, receipt
      ? { status: receipt.status, blockNumber: receipt.blockNumber }
      : "NOT FOUND ON CURRENT CHAIN");
  }

  await provider.destroy();
}

main().catch(console.error);
