import "dotenv/config";
import prisma from "./src/config/prisma";
import { blockchainService } from "./src/services/blockchain.service";

async function main() {
  const sampleCode = "SC-2026-5E553D24E995";

  const sample = await prisma.sample.findUnique({
    where: { sampleCode },
    include: { lifecycleEvents: true },
  });

  console.log("DATABASE RECORD:");
  console.dir(sample, { depth: 4 });

  console.log("BLOCKCHAIN RECORD:");
  console.dir(await blockchainService.getSample(sampleCode), { depth: 4 });
}

main()
  .catch(console.error)
  .finally(async () => prisma.$disconnect());
