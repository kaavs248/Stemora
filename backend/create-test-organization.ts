
import "dotenv/config";
import prisma from "./src/config/prisma";

async function main() {
  const name = "STEMORA Test Research Institute";

  const existing = await prisma.organization.findFirst({
    where: { name },
  });

  if (existing) {
    console.log("Organization already exists:");
    console.log({
      id: existing.id,
      name: existing.name,
      verificationStatus: existing.verificationStatus,
    });
    return;
  }

  const organization = await prisma.organization.create({
    data: {
      name,
      type: "RESEARCH_INSTITUTE",
      verificationStatus: "PENDING",
    },
  });

  console.log("Test organization created:");
  console.log({
    id: organization.id,
    name: organization.name,
    verificationStatus: organization.verificationStatus,
  });
}

main()
  .catch((error) => {
    console.error("Failed to create test organization:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
