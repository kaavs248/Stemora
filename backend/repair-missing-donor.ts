import "dotenv/config";
import { randomUUID } from "node:crypto";
import prisma from "./src/config/prisma";

async function main() {
  const email = "kaavyavenkates208@gmail.com";

  const user = await prisma.user.findUnique({
    where: { email },
    include: { donor: true },
  });

  if (!user) {
    throw new Error(`User not found: ${email}`);
  }

  if (user.role !== "DONOR") {
    throw new Error(`Expected DONOR role, found ${user.role}`);
  }

  if (user.donor) {
    console.log("Donor profile already exists:", {
      userId: user.id,
      donorId: user.donor.id,
      donorCode: user.donor.donorCode,
    });
    return;
  }

  const donor = await prisma.$transaction(async (tx) => {
    const currentUser = await tx.user.findUnique({
      where: { id: user.id },
      include: { donor: true },
    });

    if (!currentUser || currentUser.role !== "DONOR") {
      throw new Error("User changed or is no longer a donor.");
    }

    if (currentUser.donor) {
      return currentUser.donor;
    }

    return tx.donor.create({
      data: {
        userId: currentUser.id,
        donorCode: `DONOR-${randomUUID().toUpperCase()}`,
      },
    });
  });

  console.log("Donor profile verified/created:", {
    userId: user.id,
    email: user.email,
    donorId: donor.id,
    donorCode: donor.donorCode,
  });
}

main()
  .catch((error) => {
    console.error("Donor repair failed:", error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
