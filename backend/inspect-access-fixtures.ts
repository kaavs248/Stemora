import "dotenv/config";
import prisma from "./src/config/prisma";

async function main() {
  const [samples, researchers, consents] = await Promise.all([
    prisma.sample.findMany({
      select: {
        id: true,
        sampleCode: true,
        currentStatus: true,
        donor: { select: { donorCode: true } },
      },
    }),
    prisma.researcher.findMany({
      select: {
        id: true,
        verificationStatus: true,
        organization: {
          select: {
            id: true,
            name: true,
            verificationStatus: true,
          },
        },
        user: { select: { email: true } },
      },
    }),
    prisma.consent.findMany({
      where: { status: "ACTIVE" },
      select: {
        id: true,
        sampleId: true,
        version: true,
        researchAllowed: true,
        commercialUseAllowed: true,
        blockchainSyncStatus: true,
      },
    }),
  ]);

  console.log(JSON.stringify({ samples, researchers, consents }, null, 2));
}

main()
  .catch(console.error)
  .finally(async () => prisma.$disconnect());
