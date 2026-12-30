import "dotenv/config";
import bcrypt from "bcrypt";
import prisma from "./src/config/prisma";
import readline from "node:readline/promises";
import { stdin as input, stdout as output } from "node:process";

async function main() {
  const email = "kaavya.test@example.com";

  const user = await prisma.user.findUnique({
    where: { email },
    select: { id: true, email: true, role: true },
  });

  if (!user || user.role !== "ADMIN") {
    throw new Error("Expected existing ADMIN account not found. No changes made.");
  }

  const rl = readline.createInterface({ input, output });
  let password: string;

  try {
    password = await rl.question("Enter a NEW temporary development password: ");
    const confirmation = await rl.question("Confirm the new password: ");

    if (password !== confirmation) {
      throw new Error("Passwords do not match. No changes made.");
    }

    if (Buffer.byteLength(password, "utf8") < 8 ||
        Buffer.byteLength(password, "utf8") > 72) {
      throw new Error("Password must be between 8 and 72 bytes. No changes made.");
    }
  } finally {
    rl.close();
  }

  const passwordHash = await bcrypt.hash(password, 10);

  await prisma.user.update({
    where: { id: user.id },
    data: { passwordHash },
  });

  console.log("Password updated for the existing ADMIN account.");
  console.log("Email:", user.email);
  console.log("Role:", user.role);
  console.log("Password and hash were not printed.");
}

main()
  .catch((error) => {
    console.error("Admin password reset failed:", error.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
