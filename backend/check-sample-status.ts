import "dotenv/config";
import prisma from "./src/config/prisma";

async function main() {
  const sample = await prisma.sample.findUnique({
    where: { id: "c028d181-c89d-4c67-b4cb-2a68d562c201" },
    select: {
      id: true,
      sampleCode: true,
      currentStatus: true,
    },
  });

  console.log("Database sample:", sample);
}

main()
  .catch(console.error)
  .finally(async () => prisma.$disconnect());
