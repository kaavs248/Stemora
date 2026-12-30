import "dotenv/config";
import { JsonRpcProvider, Wallet } from "ethers";

async function main() {
  const rpcUrl = process.env.BLOCKCHAIN_RPC_URL;
  const privateKey = process.env.BLOCKCHAIN_PRIVATE_KEY;

  if (!rpcUrl || !privateKey) {
    throw new Error("Missing blockchain environment configuration");
  }

  const provider = new JsonRpcProvider(rpcUrl);
  const wallet = new Wallet(privateKey, provider);

  const latest = await provider.getTransactionCount(
    wallet.address,
    "latest"
  );
  const pending = await provider.getTransactionCount(
    wallet.address,
    "pending"
  );

  console.log({
    address: wallet.address,
    latest,
    pending,
  });

  await provider.destroy();
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});