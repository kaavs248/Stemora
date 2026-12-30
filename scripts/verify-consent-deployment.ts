
import { network } from "hardhat";

async function main() {
  const { ethers } = await network.connect();

  const consentManager = await ethers.getContractAt(
    "ConsentManager",
    "0xCf7Ed3AccA5a467e9e704C703E8D87F634fB0Fc9"
  );

  const accessRolesAddress = await consentManager.accessRoles();

  console.log("ConsentManager:", await consentManager.getAddress());
  console.log("Connected AccessRoles:", accessRolesAddress);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
