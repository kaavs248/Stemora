import "dotenv/config";
import prisma from "./src/config/prisma";

async function main() {
  const users = await prisma.user.findMany({
    where: { role: "RESEARCHER" },
    select: {
      id: true,
      email: true,
      role: true,
      researcher: {
        select: {
          id: true,
          researcherCode: true,
          verificationStatus: true,
        },
      },
    },
  });

  if (users.length === 0) {
    console.log("No users with role RESEARCHER were found.");
    return;
  }

  console.log(JSON.stringify(users, null, 2));
}

main()
  .catch(console.error)
  .finally(async () => {
    await prisma.$disconnect();
  });