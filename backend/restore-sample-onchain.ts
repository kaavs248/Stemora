import "dotenv/config";
import prisma from "./src/config/prisma";
import { blockchainService } from "./src/services/blockchain.service";

async function main() {
  const sampleCode = "SC-2026-5E553D24E995";

  const sample = await prisma.sample.findUnique({
    where: { sampleCode },
    select: {
      sampleCode: true,
      sampleType: true,
      currentStatus: true,
      donor: { select: { donorCode: true } }
    }
  });

  if (!sample) {
    throw new Error("Sample not found in PostgreSQL");
  }

  const connection = await blockchainService.getConnectionInfo();
  console.log("Blockchain connection:", connection);
  console.log("Existing database sample:", {
    sampleCode: sample.sampleCode,
    currentStatus: sample.currentStatus,
    donorCode: sample.donor.donorCode
  });

  const metadata = JSON.stringify({
    sampleCode: sample.sampleCode,
    sampleType: sample.sampleType,
    initialStatus: "COLLECTED"
  });

  const tx = await blockchainService.registerSample(
    sample.sampleCode,
    sample.donor.donorCode,
    metadata
  );

  console.log("Registration transaction:", tx);

  const onChain = await blockchainService.getSample(sample.sampleCode);
  console.log("Verified on-chain sample:", onChain);

  if (onChain.donorReference !== sample.donor.donorCode) {
    throw new Error("On-chain donor reference does not match PostgreSQL");
  }

  console.log("PASS: Existing sample is registered on the current chain.");
}

main()
  .catch((error) => {
    console.error("Sample registration/verification failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => prisma.$disconnect());
