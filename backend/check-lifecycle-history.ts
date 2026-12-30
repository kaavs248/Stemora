import "dotenv/config";
import prisma from "./src/config/prisma";

async function main() {
  const sample = await prisma.sample.findUnique({
    where: { id: "c028d181-c89d-4c67-b4cb-2a68d562c201" },
    include: {
      lifecycleEvents: {
        orderBy: { timestamp: "asc" },
      },
    },
  });

  console.dir(sample, { depth: 5 });
}

main()
  .catch(console.error)
  .finally(async () => prisma.$disconnect());
