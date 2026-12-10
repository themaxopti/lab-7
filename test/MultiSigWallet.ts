import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { encodeFunctionData } from "viem";

import { network } from "hardhat";

const { viem } = await network.create();
const [ownerOne, ownerTwo, ownerThree, outsider] = await viem.getWalletClients();

async function deployWalletAndTarget() {
  const owners = [
    ownerOne.account.address,
    ownerTwo.account.address,
    ownerThree.account.address,
  ];

  const wallet = await viem.deployContract("MultiSigWallet", [owners, 3n]);
  const target = await viem.deployContract("MockTarget");

  return { wallet, target };
}

describe("MultiSigWallet", function () {
  it("submits a transaction", async function () {
    const { wallet, target } = await deployWalletAndTarget();
    const data = encodeFunctionData({
      abi: target.abi,
      functionName: "setValue",
      args: [42n],
    });

    await wallet.write.submitTransaction([target.address, 0n, data]);

    const transaction = await wallet.read.transactions([0n]);
    assert.equal(transaction[0].toLowerCase(), target.address.toLowerCase());
    assert.equal(transaction[1], 0n);
    assert.equal(transaction[2], data);
    assert.equal(transaction[3], false);
    assert.equal(transaction[4], 0n);
  });

  it("rejects transaction submission and confirmation from a non-owner", async function () {
    const { wallet, target } = await deployWalletAndTarget();
    const data = encodeFunctionData({
      abi: target.abi,
      functionName: "setValue",
      args: [42n],
    });

    assert.equal(await wallet.read.isOwner([outsider.account.address]), false);
    await viem.assertions.revertWith(
      wallet.write.submitTransaction([target.address, 0n, data], {
        account: outsider.account,
      }),
      "not an owner",
    );

    await wallet.write.submitTransaction([target.address, 0n, data]);
    await viem.assertions.revertWith(
      wallet.write.confirmTransaction([0n], { account: outsider.account }),
      "not an owner",
    );

    assert.equal((await wallet.read.transactions([0n]))[4], 0n);
    assert.equal(
      await wallet.read.isConfirmed([0n, outsider.account.address]),
      false,
    );
  });

  it("executes a transaction after all three owners confirm it", async function () {
    const { wallet, target } = await deployWalletAndTarget();
    const data = encodeFunctionData({
      abi: target.abi,
      functionName: "setValue",
      args: [42n],
    });

    await wallet.write.submitTransaction([target.address, 0n, data]);
    await wallet.write.confirmTransaction([0n], { account: ownerOne.account });
    await wallet.write.confirmTransaction([0n], { account: ownerTwo.account });
    await wallet.write.confirmTransaction([0n], { account: ownerThree.account });
    await wallet.write.executeTransaction([0n]);

    assert.equal(await target.read.value(), 42n);
    assert.equal((await wallet.read.transactions([0n]))[3], true);
  });

  it("revokes a confirmation and requires three confirmations again", async function () {
    const { wallet, target } = await deployWalletAndTarget();
    const data = encodeFunctionData({
      abi: target.abi,
      functionName: "setValue",
      args: [7n],
    });

    await wallet.write.submitTransaction([target.address, 0n, data]);
    await wallet.write.confirmTransaction([0n], { account: ownerOne.account });
    await wallet.write.confirmTransaction([0n], { account: ownerTwo.account });
    await wallet.write.confirmTransaction([0n], { account: ownerThree.account });
    await wallet.write.revokeConfirmation([0n], { account: ownerTwo.account });

    assert.equal(await wallet.read.isConfirmed([0n, ownerTwo.account.address]), false);
    assert.equal((await wallet.read.transactions([0n]))[4], 2n);
    await viem.assertions.revertWith(
      wallet.write.executeTransaction([0n]),
      "not enough confirmations",
    );

    await wallet.write.confirmTransaction([0n], { account: ownerTwo.account });
    await wallet.write.executeTransaction([0n]);

    assert.equal(await target.read.value(), 7n);
  });
});
