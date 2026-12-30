import "dotenv/config";
import prisma from "./src/config/prisma";

async function main() {
  const requestId = "361d460a-d595-4022-86e7-f2726b403d55";

  const request = await prisma.accessRequest.findUnique({
    where: { id: requestId },
    include: {
      accessGrant: true,
    },
  });

  console.log(JSON.stringify(request, null, 2));
}

main()
  .catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
