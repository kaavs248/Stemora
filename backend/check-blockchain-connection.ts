import "dotenv/config";
import { blockchainService } from "./src/services/blockchain.service";

async function main() {
  console.log(await blockchainService.getConnectionInfo());
}

main().catch(console.error);
