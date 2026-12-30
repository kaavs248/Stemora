import "dotenv/config";
import prisma from "./src/config/prisma";
import { blockchainService } from "./src/services/blockchain.service";

async function main() {
  const sampleCode = "SC-2026-5E553D24E995";

  const sample = await prisma.sample.findUnique({
    where: { sampleCode },
    include: { lifecycleEvents: true, donor: true },
  });

  if (!sample) {
    throw new Error(`Sample ${sampleCode} not found in PostgreSQL.`);
  }

  const connection = await blockchainService.getConnectionInfo();
  console.log("Blockchain connection:", connection);

  let onChainSample: Awaited<ReturnType<typeof blockchainService.getSample>> | null = null;

  try {
    onChainSample = await blockchainService.getSample(sampleCode);
    console.log("Sample already exists on-chain:", onChainSample);
  } catch {
    console.log("Sample not found on-chain; attempting registration.");
  }

  let txHash: string | null = null;

  if (onChainSample) {
    if (
      onChainSample.sampleId !== sampleCode ||
      onChainSample.donorReference !== sample.donor.donorCode
    ) {
      throw new Error("On-chain sample data does not match PostgreSQL. Manual review required.");
    }
    console.log("Existing on-chain sample matches PostgreSQL; no new registration sent.");
  } else {
    const result = await blockchainService.registerSample(
      sample.sampleCode,
      sample.donor.donorCode,
      JSON.stringify({
        sampleCode: sample.sampleCode,
        sampleType: sample.sampleType,
        initialStatus: sample.currentStatus,
      }),
    );
    txHash = result.transactionHash;
    console.log("Registration confirmed:", result);
  }

  if (txHash) {
    const initialEvent = sample.lifecycleEvents.find(
      (event) =>
        event.fromStatus === "COLLECTED" &&
        event.toStatus === "COLLECTED",
    );

    if (!initialEvent) {
      throw new Error("No initial COLLECTED lifecycle event found to update.");
    }

    await prisma.lifecycleEvent.update({
      where: { id: initialEvent.id },
      data: { blockchainTxHash: txHash },
    });

    console.log("Saved blockchain transaction hash to existing lifecycle event.");
  }

  console.log("Reconciliation complete.");
}

main()
  .catch((error) => {
    console.error("Reconciliation failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => prisma.$disconnect());
