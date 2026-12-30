import { network } from "hardhat";

async function main() {
  const { ethers } = await network.connect();

  const consentManager = await ethers.getContractAt(
    "ConsentManager",
    "0xCf7Ed3AccA5a467e9e704C703E8D87F634fB0Fc9"
  );

  const consentId = "62a3db45-02ca-412b-b90d-c68e6f4a221e";

  console.log(
    "Consent active:",
    await consentManager.isConsentActive(consentId)
  );

  try {
    const consent = await consentManager.getConsent(consentId);
    console.log("Consent record:", consent);
  } catch (error) {
    console.log("Consent record not found on this chain.");
  }
}

main().catch(console.error);
