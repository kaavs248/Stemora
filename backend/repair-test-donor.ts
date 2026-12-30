import "dotenv/config";
import { randomUUID } from "node:crypto";
import prisma from "./src/config/prisma";

async function main() {
  const donor = await prisma.donor.findUnique({
    where: { donorCode: "DONOR-TEST-001" },
  });

  if (!donor) {
    throw new Error("DONOR-TEST-001 was not found.");
  }

  const donorUser = await prisma.user.findUnique({
    where: { email: "kaavya.donor.test@example.com" },
  });

  if (!donorUser || donorUser.role !== "DONOR") {
    throw new Error(
      "The separate donor test account is missing or does not have the DONOR role."
    );
  }

  const existingDonor = await prisma.donor.findUnique({
    where: { userId: donorUser.id },
  });

  if (existingDonor && existingDonor.id !== donor.id) {
    throw new Error(
      "The donor test user already has another donor profile. No changes made."
    );
  }

  const repaired = await prisma.donor.update({
    where: { donorCode: "DONOR-TEST-001" },
    data: {
      id: randomUUID(),
      userId: donorUser.id,
    },
  });

  console.log("Donor record repaired:", {
    id: repaired.id,
    donorCode: repaired.donorCode,
    userId: repaired.userId,
  });
}

main()
  .catch((error) => {
    console.error("Repair failed:", error.message);
    process.exitCode = 1;
  })
  .finally(async () => prisma.$disconnect());
