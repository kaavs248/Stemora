import "dotenv/config";
import prisma from "./src/config/prisma";
import { blockchainService } from "./src/services/blockchain.service";

async function main() {
  const sampleCode = "SC-2026-5E553D24E995";

  const sample = await prisma.sample.findUnique({
    where: { sampleCode },
    select: { sampleCode: true, currentStatus: true }
  });

  if (!sample) throw new Error("Sample not found in PostgreSQL");
  if (sample.currentStatus !== "PROCESSING") {
    throw new Error(`Expected PROCESSING in PostgreSQL; found ${sample.currentStatus}`);
  }

  const current = await blockchainService.getSample(sampleCode);
  console.log("Current on-chain status:", current.status);

  if (current.status !== "PROCESSING") {
    const tx = await blockchainService.recordLifecycleEvent(sampleCode, 1);
    console.log("Status update transaction:", tx);
  } else {
    console.log("On-chain status already matches PostgreSQL.");
  }

  const verified = await blockchainService.getSample(sampleCode);
  console.log("Verified on-chain status:", verified.status);

  if (verified.status !== sample.currentStatus) {
    throw new Error("PostgreSQL and blockchain statuses still differ");
  }

  console.log("PASS: Sample status matches PostgreSQL.");
}

main()
  .catch((error) => {
    console.error("Status synchronization failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => prisma.$disconnect());
