
import "dotenv/config";
import prisma from "./src/config/prisma";

const USER_ID = "b303e1b9-edcd-4d04-9a9b-7bbc84fa80e2";
const ORGANIZATION_ID = "a183cc00-fe70-4879-af5e-57b2db7436ad";

async function main() {
  const user = await prisma.user.findUnique({
    where: { id: USER_ID },
  });

  if (!user || user.role !== "RESEARCHER") {
    throw new Error("User not found or user role is not RESEARCHER.");
  }

  const existingProfile = await prisma.researcher.findUnique({
    where: { userId: USER_ID },
  });

  if (existingProfile) {
    console.log("Researcher profile already exists:", existingProfile);
    return;
  }

  const organization = await prisma.organization.findUnique({
    where: { id: ORGANIZATION_ID },
  });

  if (!organization) {
    throw new Error("Test organization not found.");
  }

  const researcher = await prisma.researcher.create({
    data: {
      userId: USER_ID,
      organizationId: ORGANIZATION_ID,
      researcherCode: `RES-${user.id}`,
      verificationStatus: "PENDING",
    },
  });

  console.log("Researcher profile created:", {
    id: researcher.id,
    userId: researcher.userId,
    researcherCode: researcher.researcherCode,
    organizationId: researcher.organizationId,
    verificationStatus: researcher.verificationStatus,
  });
}

main()
  .catch((error) => {
    console.error("Failed to create researcher profile:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
