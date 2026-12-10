// SPDX-License-Identifier: UNLICENSED
pragma solidity 0.8.39;

contract MultiSigWallet {
  address[] public owners;
  mapping(address => bool) public isOwner;
  uint public requiredConfirmations;

  struct Transaction {
    address to;
    uint value;
    bytes data;
    bool executed;
    uint confirmations;
  }

  Transaction[] public transactions;
  mapping(uint => mapping(address => bool)) public isConfirmed;

  event TransactionSubmitted(uint indexed transactionId, address indexed to, uint value);
  event TransactionConfirmed(uint indexed transactionId, address indexed owner);
  event ConfirmationRevoked(uint indexed transactionId, address indexed owner);
  event TransactionExecuted(uint indexed transactionId);

  modifier onlyOwner() {
    require(isOwner[msg.sender], "not an owner");
    _;
  }

  constructor(address[] memory owners_, uint requiredConfirmations_) {
    require(owners_.length > 0, "owners required");
    require(
      requiredConfirmations_ > 0 && requiredConfirmations_ <= owners_.length,
      "invalid confirmations"
    );

    for (uint i = 0; i < owners_.length; i++) {
      address owner = owners_[i];
      require(owner != address(0), "zero owner");
      require(!isOwner[owner], "owner is repeated");

      isOwner[owner] = true;
      owners.push(owner);
    }

    requiredConfirmations = requiredConfirmations_;
  }

  receive() external payable {}

  function submitTransaction(address to, uint value, bytes calldata data) external onlyOwner {
    require(to != address(0), "zero destination");

    uint transactionId = transactions.length;
    transactions.push(
      Transaction({
        to: to,
        value: value,
        data: data,
        executed: false,
        confirmations: 0
      })
    );

    emit TransactionSubmitted(transactionId, to, value);
  }

  function confirmTransaction(uint transactionId) external onlyOwner {
    Transaction storage transaction = transactions[transactionId];
    require(!transaction.executed, "already executed");
    require(!isConfirmed[transactionId][msg.sender], "already confirmed");

    isConfirmed[transactionId][msg.sender] = true;
    transaction.confirmations++;

    emit TransactionConfirmed(transactionId, msg.sender);
  }

  function revokeConfirmation(uint transactionId) external onlyOwner {
    Transaction storage transaction = transactions[transactionId];
    require(!transaction.executed, "already executed");
    require(isConfirmed[transactionId][msg.sender], "not confirmed");

    isConfirmed[transactionId][msg.sender] = false;
    transaction.confirmations--;

    emit ConfirmationRevoked(transactionId, msg.sender);
  }

  function executeTransaction(uint transactionId) external onlyOwner {
    Transaction storage transaction = transactions[transactionId];
    require(!transaction.executed, "already executed");
    require(transaction.confirmations >= requiredConfirmations, "not enough confirmations");

    transaction.executed = true;
    (bool success, ) = transaction.to.call{value: transaction.value}(transaction.data);
    require(success, "transaction failed");

    emit TransactionExecuted(transactionId);
  }
}
