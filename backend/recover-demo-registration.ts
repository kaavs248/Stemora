import "dotenv/config";
import prisma from "./src/config/prisma";
import { blockchainService } from "./src/services/blockchain.service";

async function main() {
  const sampleCode = "SC-2026-7930EEEBF942";

  const sample = await prisma.sample.findUnique({
    where: { sampleCode },
    include: {
      donor: { select: { donorCode: true } },
      lifecycleEvents: { orderBy: { timestamp: "asc" } },
    },
  });

  if (!sample) {
    throw new Error(`Database sample not found: ${sampleCode}`);
  }

  if (sample.currentStatus !== "COLLECTED") {
    throw new Error(
      `Unexpected database status ${sample.currentStatus}; refusing recovery`,
    );
  }

  if (!sample.donor?.donorCode) {
    throw new Error("Donor reference is missing; refusing recovery");
  }

  let alreadyOnChain = false;

  try {
    const chainSample = await blockchainService.getSample(sampleCode);
    alreadyOnChain = true;

    console.log("Sample already exists on-chain:", chainSample);
    console.log("No registration transaction submitted.");
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);

    if (!message.includes("Sample does not exist")) {
      throw new Error(`Unable to verify chain state safely: ${message}`);
    }
  }

  if (alreadyOnChain) return;

  const initialEvent = sample.lifecycleEvents.find(
    (event) =>
      event.fromStatus === "COLLECTED" &&
      event.toStatus === "COLLECTED",
  );

  if (!initialEvent) {
    throw new Error(
      "Initial COLLECTED lifecycle event not found; refusing registration",
    );
  }

  const metadata = JSON.stringify({
    sampleCode: sample.sampleCode,
    sampleType: sample.sampleType,
    initialStatus: sample.currentStatus,
  });

  console.log("Registering existing database sample:", sampleCode);

  const result = await blockchainService.registerSample(
    sampleCode,
    sample.donor.donorCode,
    metadata,
  );

  const confirmedSample = await blockchainService.getSample(sampleCode);

  if (
    confirmedSample.status !== "COLLECTED" ||
    confirmedSample.donorReference !== sample.donor.donorCode
  ) {
    throw new Error(
      "Registration confirmed but on-chain details differ; investigate before further changes",
    );
  }

  await prisma.lifecycleEvent.update({
    where: { id: initialEvent.id },
    data: { blockchainTxHash: result.transactionHash },
  });

  console.log("RECOVERY SUCCESSFUL");
  console.log({
    sampleCode,
    databaseStatus: sample.currentStatus,
    blockchainStatus: confirmedSample.status,
    transactionHash: result.transactionHash,
    blockNumber: result.blockNumber,
    lifecycleEventUpdated: initialEvent.id,
  });
}

main()
  .catch((error) => {
    console.error("RECOVERY FAILED:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
