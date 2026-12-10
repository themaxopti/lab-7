import { buildModule } from "@nomicfoundation/hardhat-ignition/modules";

export default buildModule("MultiSigWalletModule", (m) => {
  const owners = m.getParameter<string[]>("owners");
  const requiredConfirmations = m.getParameter<bigint>("requiredConfirmations");

  const multiSigWallet = m.contract("MultiSigWallet", [
    owners,
    requiredConfirmations,
  ]);

  return { multiSigWallet };
});
