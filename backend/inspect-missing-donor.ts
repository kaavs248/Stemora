import "dotenv/config";
import prisma from "./src/config/prisma";

async function main() {
  const user = await prisma.user.findUnique({
    where: { email: "donor.test@example.com" },
    select: {
      id: true,
      email: true,
      role: true,
      donor: {
        select: {
          id: true,
          donorCode: true,
          samples: {
            select: {
              id: true,
              sampleCode: true,
            },
          },
          consents: {
            select: {
              id: true,
            },
          },
        },
      },
    },
  });

  console.dir(user, { depth: 5 });
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
