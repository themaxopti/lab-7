// SPDX-License-Identifier: UNLICENSED
pragma solidity 0.8.39;

contract MockTarget {
    uint256 public value;
    event ValueChanged(uint256 newValue, address caller);

    function setValue(uint256 _newValue) external {
        value = _newValue;
        emit ValueChanged(_newValue, msg.sender);
    }
}