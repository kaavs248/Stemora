import "dotenv/config";
import prisma from "./src/config/prisma";

async function main() {
  const donors = await prisma.donor.findMany({
    select: {
      id: true,
      donorCode: true,
      user: { select: { email: true, role: true } },
      samples: {
        select: {
          id: true,
          sampleCode: true,
          currentStatus: true,
          consents: {
            select: {
              id: true,
              status: true,
              blockchainSyncStatus: true,
            },
          },
        },
      },
    },
  });

  console.log(JSON.stringify(donors, null, 2));
}

main()
  .catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
