import "dotenv/config";
import { createHash } from "node:crypto";
import prisma from "./src/config/prisma";
import { blockchainService } from "./src/services/blockchain.service";

async function main() {
  const sampleCode = "SC-2026-5E553D24E995";

  const sample = await prisma.sample.findFirst({
    where: { sampleCode },
  });

  if (!sample) {
    throw new Error(`Existing database sample not found: ${sampleCode}`);
  }

  try {
    const existing = await blockchainService.getSample(sampleCode);
    console.log("Sample already exists on-chain:", existing);
    return;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (!message.includes("Sample does not exist")) throw error;
  }

  const metadata = JSON.stringify({
    sampleType: "CORD_BLOOD",
    initialDatabaseStatus: sample.currentStatus,
    source: "STEMORA existing sample reconciliation",
  });

  const tx = await blockchainService.registerSample(
    sampleCode,
    "DONOR-TEST-001",
    metadata,
  );

  console.log(
  "Sample registration transaction:",
  tx.transactionHash
);
  console.log("On-chain sample:", await blockchainService.getSample(sampleCode));
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

