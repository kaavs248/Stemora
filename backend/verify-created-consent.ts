import "dotenv/config";
import prisma from "./src/config/prisma";

async function main() {
  const consent = await prisma.consent.findUnique({
    where: {
      id: "62a3db45-02ca-412b-b90d-c68e6f4a221e",
    },
    include: {
      donor: { select: { donorCode: true } },
      sample: { select: { sampleCode: true } },
    },
  });

  if (!consent) {
    throw new Error("Consent not found in PostgreSQL.");
  }

  console.log("DATABASE CONSENT VERIFICATION");
  console.log(JSON.stringify({
    id: consent.id,
    donorCode: consent.donor.donorCode,
    sampleCode: consent.sample.sampleCode,
    status: consent.status,
    researchAllowed: consent.researchAllowed,
    clinicalUseAllowed: consent.clinicalUseAllowed,
    commercialUseAllowed: consent.commercialUseAllowed,
    dataSharingAllowed: consent.dataSharingAllowed,
    blockchainSyncStatus: consent.blockchainSyncStatus,
    blockchainTxHash: consent.blockchainTxHash,
  }, null, 2));

  if (
    consent.blockchainSyncStatus !== "SYNCED" ||
    consent.blockchainTxHash !==
      "0x65d999f3812a2609b45593703c837e1fab0856e602acf3ea66459c6142a38f21"
  ) {
    throw new Error("Database blockchain synchronization fields do not match.");
  }

  console.log("PASS: database record and transaction hash match the API response.");
}

main()
  .catch((error) => {
    console.error("Verification failed:", error.message);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
