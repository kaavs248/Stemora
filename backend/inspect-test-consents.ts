import "dotenv/config";
import prisma from "./src/config/prisma";

async function main() {
  const sample = await prisma.sample.findUnique({
    where: { sampleCode: "SC-2026-5E553D24E995" },
    select: {
      id: true,
      sampleCode: true,
      currentStatus: true,
      consents: {
        orderBy: { version: "desc" },
        select: {
          id: true,
          status: true,
          version: true,
          researchAllowed: true,
          clinicalUseAllowed: true,
          commercialUseAllowed: true,
          dataSharingAllowed: true,
          blockchainSyncStatus: true,
          blockchainTxHash: true,
          blockchainRevocationTxHash: true
        }
      }
    }
  });

  console.dir(sample, { depth: null });
}

main()
  .catch(console.error)
  .finally(async () => prisma.$disconnect());
