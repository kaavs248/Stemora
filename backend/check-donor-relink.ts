import "dotenv/config";
import prisma from "./src/config/prisma";

async function main() {
  const donor = await prisma.donor.findUnique({
    where: { donorCode: "DONOR-TEST-001" },
    include: {
      user: { select: { id: true, email: true } },
      samples: { select: { id: true, sampleCode: true } },
      consents: { select: { id: true } },
    },
  });

  const replacement = await prisma.user.findUnique({
    where: { email: "kaavya.donor.test@example.com" },
    select: { id: true, email: true, role: true, donor: true },
  });

  console.log("Current donor:", JSON.stringify(donor, null, 2));
  console.log("Replacement account:", JSON.stringify(replacement, null, 2));
}

main()
  .catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
