import "dotenv/config";
import prisma from "./src/config/prisma";

async function main() {
  const admins = await prisma.user.findMany({
    where: { role: "ADMIN" },
    select: {
      id: true,
      email: true,
      role: true,
    },
  });

  console.log("Existing admin accounts:");
  console.table(admins);

  if (admins.length === 0) {
    console.log("No ADMIN accounts found in the configured database.");
  }
}

main()
  .catch((error) => {
    console.error("Admin lookup failed:", error.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
