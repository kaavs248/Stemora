import "dotenv/config";
import prisma from "./src/config/prisma";

async function main() {
  const roles = await prisma.user.groupBy({
    by: ["role"],
    _count: { _all: true },
  });

  console.log("User counts by role:");
  console.log(JSON.stringify(roles, null, 2));

  console.log("Donor profiles:", await prisma.donor.count());
  console.log("Samples:", await prisma.sample.count());

  const admins = await prisma.user.findMany({
    where: { role: "ADMIN" },
    select: { id: true, email: true },
  });

  console.log("Admin accounts:", JSON.stringify(admins, null, 2));
}

main()
  .catch((error) => {
    console.error("Inspection failed:", error.message);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
