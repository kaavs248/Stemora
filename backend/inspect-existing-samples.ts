import "dotenv/config";
import prisma from "./src/config/prisma";

async function main() {
  const samples = await prisma.sample.findMany({
    where: {
      sampleCode: {
        in: [
          "SC-2026-5E553D24E995",
          "SC-2026-D759DF0982F1"
        ]
      }
    },
    select: {
      id: true,
      sampleCode: true,
      currentStatus: true,
      donorId: true,
      donor: {
        select: {
          donorCode: true
        }
      },
      lifecycleEvents: {
        orderBy: { timestamp: "asc" },
        select: {
          id: true,
          fromStatus: true,
          toStatus: true,
          blockchainTxHash: true
        }
      }
    }
  });

  console.dir(samples, { depth: null });
}

main()
  .catch(console.error)
  .finally(async () => prisma.$disconnect());
