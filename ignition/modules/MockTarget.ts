import { buildModule } from "@nomicfoundation/hardhat-ignition/modules";

export default buildModule("MockTargetModule", (m) => {
  const mockTarget = m.contract("MockTarget");

  return { mockTarget };
});
