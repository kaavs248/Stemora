import "dotenv/config";
import prisma from "./src/config/prisma";

async function main() {
  const sample = await prisma.sample.findUnique({
    where: { sampleCode: "SC-2026-7930EEEBF942" },
    include: {
      lifecycleEvents: { orderBy: { timestamp: "asc" } },
    },
  });

  console.log(JSON.stringify(sample, null, 2));
}

main().finally(() => prisma.$disconnect());
