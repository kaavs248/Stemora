import { network } from "hardhat";

const { ethers } = await network.connect();

const accessRolesAddress = "0x5FbDB2315678afecb367f032d93F642f64180aa3";
const backendSigner = "0xa0Ee7A142d267C1f36714E4a8F75612F20a79720";

const accessRoles = await ethers.getContractAt(
  "AccessRoles",
  accessRolesAddress
);

const role = await accessRoles.BANK_OPERATOR_ROLE();
const alreadyHasRole = await accessRoles.hasRole(role, backendSigner);

if (alreadyHasRole) {
  console.log("Backend signer already has BANK_OPERATOR_ROLE.");
} else {
  const tx = await accessRoles.grantRole(role, backendSigner);
  await tx.wait();
  console.log("BANK_OPERATOR_ROLE granted. Transaction:", tx.hash);
}

console.log(
  "Verified role:",
  await accessRoles.hasRole(role, backendSigner)
);
