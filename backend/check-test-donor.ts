import "dotenv/config";
import prisma from "./src/config/prisma";

async function main() {
  const donor = await prisma.donor.findUnique({
    where: { donorCode: "DONOR-TEST-001" },
  });

  if (donor) {
    console.log("Donor exists:", {
      id: donor.id,
      donorCode: donor.donorCode,
      userId: donor.userId,
    });
  } else {
    console.log("DONOR-TEST-001 does not exist.");
  }
}

main()
  .catch(console.error)
  .finally(async () => prisma.$disconnect());
