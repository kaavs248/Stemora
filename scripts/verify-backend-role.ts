
import { network } from "hardhat";
import { Wallet, JsonRpcProvider } from "ethers";
import fs from "node:fs";
import path from "node:path";

async function main() {
  const { ethers } = await network.connect();

  const envPath = path.resolve("backend", ".env");
  const envText = fs.readFileSync(envPath, "utf8");

  function getEnv(name: string): string {
    const match = envText.match(
      new RegExp(`^\\s*${name}\\s*=\\s*["']?([^\\r\\n"']+)`, "m")
    );
    if (!match) {
      throw new Error(`Missing ${name} in backend/.env`);
    }
    return match[1].trim();
  }

  const rpcUrl = getEnv("BLOCKCHAIN_RPC_URL");
  const privateKey = getEnv("BLOCKCHAIN_PRIVATE_KEY");
  const rolesAddress = getEnv("ACCESS_ROLES_ADDRESS");

  const provider = new JsonRpcProvider(rpcUrl);
  const backendWallet = new Wallet(privateKey, provider);

  const accessRoles = await ethers.getContractAt(
    "AccessRoles",
    rolesAddress
  );

  const bankOperatorRole = await accessRoles.BANK_OPERATOR_ROLE();
  const isOperator = await accessRoles.hasRole(
    bankOperatorRole,
    backendWallet.address
  );

  console.log("Backend signer:", backendWallet.address);
  console.log("Has BANK_OPERATOR_ROLE:", isOperator);

  await provider.destroy();
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
