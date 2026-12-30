import "dotenv/config";
import bcrypt from "bcrypt";
import prisma from "./src/config/prisma";

async function main() {
  const email = "kaavya.donor.test@example.com";
  const temporaryPassword = "StemoraTest#2026";

  const user = await prisma.user.findUnique({
    where: { email },
    include: { donor: true },
  });

  if (!user || user.role !== "DONOR" || !user.donor) {
    throw new Error("Expected linked test donor account not found.");
  }

  const passwordHash = await bcrypt.hash(temporaryPassword, 10);

  await prisma.user.update({
    where: { id: user.id },
    data: { passwordHash },
  });

  console.log("Temporary password set successfully.");
  console.log("Email:", email);
  console.log("Donor code:", user.donor.donorCode);
  console.log("Password field updated: passwordHash");
}

main()
  .catch((error) => {
    console.error("Password update failed:", error.message);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
