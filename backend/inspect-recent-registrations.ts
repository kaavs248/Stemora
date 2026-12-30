import "dotenv/config";
import prisma from "./src/config/prisma";

async function main() {
  const users = await prisma.user.findMany({
    orderBy: { createdAt: "desc" },
    take: 10,
    select: {
      id: true,
      email: true,
      role: true,
      createdAt: true,
      donor: {
        select: {
          id: true,
          donorCode: true,
        },
      },
    },
  });

  console.dir(users, { depth: 5 });
}

main()
  .catch(console.error)
  .finally(() => prisma.$disconnect());
