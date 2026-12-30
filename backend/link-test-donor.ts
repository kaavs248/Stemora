import "dotenv/config";
import prisma from "./src/config/prisma";

async function main() {
  await prisma.$transaction(async (tx) => {
    const donor = await tx.donor.findUnique({
      where: { donorCode: "DONOR-TEST-001" },
    });

    const replacement = await tx.user.findUnique({
      where: { email: "kaavya.donor.test@example.com" },
      include: { donor: true },
    });

    if (!donor) throw new Error("Expected donor profile not found.");
    if (!replacement || replacement.role !== "DONOR") {
      throw new Error("Replacement donor account not found or invalid.");
    }
    if (replacement.donor) {
      throw new Error("Replacement account already has a donor profile.");
    }
    if (donor.userId === replacement.id) {
      console.log("Donor profile is already linked correctly.");
      return;
    }

    const originalUser = await tx.user.findUnique({
      where: { id: donor.userId },
      select: { email: true },
    });

    if (originalUser?.email !== "donor.test@example.com") {
      throw new Error("Original donor relationship changed; aborting.");
    }

    await tx.donor.update({
      where: { id: donor.id },
      data: { userId: replacement.id },
    });

    console.log("Donor profile linked to replacement account.");
    console.log("Donor ID preserved:", donor.id);
    console.log("Donor code preserved:", donor.donorCode);
    console.log("Replacement email:", replacement.email);
  });
}

main()
  .catch((error) => {
    console.error("Relink failed:", error.message);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
