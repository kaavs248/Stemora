import "dotenv/config";
import prisma from "./src/config/prisma";

async function main() {
  const users = await prisma.user.findMany({
    where: {
      email: {
        in: [
          "donor.test@example.com",
          "kaavya.donor.test@example.com",
        ],
      },
    },
    select: {
      id: true,
      email: true,
      role: true,
      donor: {
        select: {
          id: true,
          donorCode: true,
        },
      },
    },
  });

  console.dir(users, { depth: 4 });
}

main()
  .catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
