import "dotenv/config";
import { JsonRpcProvider } from "ethers";
import prisma from "./src/config/prisma";

async function main() {
  const sampleId = "c028d181-c89d-4c67-b4cb-2a68d562c201";
  const actorId = "7d247546-a2b6-41fc-8ca9-abd4381b8845";

  const transitions = [
    {
      fromStatus: "COLLECTED" as const,
      toStatus: "PROCESSING" as const,
      transactionHash:
        "0xeeec6c7f48669923b2061368397b0f690899b7eb2ece30776ce15c8092e0ab7f",
      blockNumber: 10,
    },
    {
      fromStatus: "PROCESSING" as const,
      toStatus: "TESTING" as const,
      transactionHash:
        "0x7ca8283831691319c994f61de8bea80192af28153da3c8dda90079150cbb923f",
      blockNumber: 11,
    },
  ];

  const provider = new JsonRpcProvider("http://127.0.0.1:8545");

  try {
    const sample = await prisma.sample.findUniqueOrThrow({
      where: { id: sampleId },
    });

    if (sample.currentStatus !== "TESTING") {
      throw new Error(
        `Expected database TESTING, found ${sample.currentStatus}. No records inserted.`
      );
    }

    for (const transition of transitions) {
      const receipt = await provider.getTransactionReceipt(
        transition.transactionHash
      );

      if (
        !receipt ||
        receipt.status !== 1 ||
        receipt.blockNumber !== transition.blockNumber
      ) {
        throw new Error(
          `Transaction verification failed: ${transition.transactionHash}. No records inserted.`
        );
      }
    }

    const result = await prisma.$transaction(async (tx) => {
      const createdEvents = [];

      for (const transition of transitions) {
        const existing = await tx.lifecycleEvent.findFirst({
          where: { blockchainTxHash: transition.transactionHash },
        });

        if (existing) {
          throw new Error(
            `Lifecycle event already exists for ${transition.transactionHash}. Stopping to avoid duplicates.`
          );
        }

        const event = await tx.lifecycleEvent.create({
          data: {
            sampleId,
            fromStatus: transition.fromStatus,
            toStatus: transition.toStatus,
            performedBy: actorId,
            reason: "Blockchain lifecycle reconciliation after local chain reset",
            blockchainTxHash: transition.transactionHash,
            metadata: {
              reconciliation: true,
              blockNumber: transition.blockNumber,
            },
          },
        });

        await tx.auditLog.create({
          data: {
            actorId,
            action: "SAMPLE_LIFECYCLE_RECONCILED",
            entityType: "Sample",
            entityId: sampleId,
            blockchainTxHash: transition.transactionHash,
            metadata: {
              fromStatus: transition.fromStatus,
              toStatus: transition.toStatus,
              blockNumber: transition.blockNumber,
              reconciliation: true,
            },
          },
        });

        createdEvents.push(event);
      }

      return createdEvents;
    });

    console.log("Created reconciliation lifecycle events:", result);
    console.log("Created 2 audit logs.");
    console.log("Database sample status remains TESTING.");
  } finally {
    await provider.destroy();
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error("Audit reconciliation failed:", error);
  process.exitCode = 1;
});
