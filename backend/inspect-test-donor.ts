import "dotenv/config";
import prisma from "./src/config/prisma";

async function main() {
  const donor = await prisma.donor.findUnique({
    where: { donorCode: "DONOR-TEST-001" },
  });

  if (!donor) {
    console.log("Donor record not found.");
    return;
  }

  const user = await prisma.user.findUnique({
    where: { id: donor.userId },
    select: { email: true, role: true },
  });

  const samples = await prisma.sample.count({
    where: { donorId: donor.id },
  });

  const consents = await prisma.consent.count({
    where: { donorId: donor.id },
  });

  console.log({ donor, linkedUser: user, samples, consents });
}

main()
  .catch(console.error)
  .finally(async () => prisma.$disconnect());
