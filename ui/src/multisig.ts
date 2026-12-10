import { BrowserProvider, Contract, type Eip1193Provider } from "ethers";
import Web3 from "web3";

export const MULTISIG_ADDRESS = "0x1caF690b2679153935b6cc8152a484cE1584280F";
export const TARGET_ADDRESS = "0x094c924ABDfF6Cfaa35537343085a4C3642095eF";
export const SEPOLIA_CHAIN_ID = 11155111n;
export const OWNERS = [
  "0x4f4b31a72A431f68000a7871E89a94EC9c537824",
  "0x5Fe5505C9Cb0E722b78F1b8e18a03a0b73a3C0f5",
  "0x14926f0D75c54F83FBdA53141c905d9dC3852F64",
];

const MULTISIG_DEPLOYMENT_BLOCK = 12308019;
const MULTISIG_ABI = [
  "event TransactionSubmitted(uint256 indexed transactionId, address indexed to, uint256 value)",
  "function submitTransaction(address to, uint256 value, bytes data)",
  "function confirmTransaction(uint256 transactionId)",
  "function revokeConfirmation(uint256 transactionId)",
  "function executeTransaction(uint256 transactionId)",
  "function transactions(uint256) view returns (address to, uint256 value, bytes data, bool executed, uint256 confirmations)",
  "function isConfirmed(uint256, address) view returns (bool)",
  "function requiredConfirmations() view returns (uint256)",
];
const TARGET_ABI = [
  "function setValue(uint256 _newValue)",
  "function value() view returns (uint256)",
];
const web3 = new Web3();

declare global {
  interface Window {
    ethereum?: Eip1193Provider & {
      on?: (event: string, listener: (...args: unknown[]) => void) => void;
      removeListener?: (
        event: string,
        listener: (...args: unknown[]) => void,
      ) => void;
    };
  }
}

export type WalletAction =
  | "submitTransaction"
  | "confirmTransaction"
  | "revokeConfirmation"
  | "executeTransaction";

export type WalletTransaction = {
  id: string;
  to: string;
  value: bigint;
  executed: boolean;
  confirmations: bigint;
  confirmedBy: Record<string, boolean>;
};

export type WalletState = {
  transactions: WalletTransaction[];
  requiredConfirmations: bigint;
  targetValue: bigint;
};

function parseTransaction(result: unknown, id: string) {
  if (!Array.isArray(result)) {
    throw new Error(`Не удалось прочитать транзакцию ${id}.`);
  }

  const [to, value, , executed, confirmations] = result;
  if (
    typeof to !== "string" ||
    typeof value !== "bigint" ||
    typeof executed !== "boolean" ||
    typeof confirmations !== "bigint"
  ) {
    throw new Error(`Контракт вернул некорректные данные транзакции ${id}.`);
  }

  return { id, to, value, executed, confirmations };
}

export async function connectMetaMask() {
  if (!window.ethereum) {
    throw new Error("MetaMask не найден. Установите кошелёк и обновите страницу.");
  }

  const provider = new BrowserProvider(window.ethereum);
  await provider.send("eth_requestAccounts", []);
  const network = await provider.getNetwork();
  if (network.chainId !== SEPOLIA_CHAIN_ID) {
    throw new Error("Переключите MetaMask на сеть Sepolia.");
  }

  const signer = await provider.getSigner();
  return { provider, account: await signer.getAddress() };
}

export async function loadWalletState(
  provider: BrowserProvider,
): Promise<WalletState> {
  const wallet = new Contract(MULTISIG_ADDRESS, MULTISIG_ABI, provider);
  const target = new Contract(TARGET_ADDRESS, TARGET_ABI, provider);
  const [confirmationCount, currentValue, events] = await Promise.all([
    wallet.getFunction("requiredConfirmations")(),
    target.getFunction("value")(),
    wallet.queryFilter(
      "TransactionSubmitted",
      MULTISIG_DEPLOYMENT_BLOCK,
      "latest",
    ),
  ]);

  const ids = [
    ...new Set(
      events.map((event) => {
        const parsed = wallet.interface.parseLog(event);
        if (!parsed) {
          throw new Error("Не удалось разобрать событие новой транзакции.");
        }
        return BigInt(parsed.args[0]).toString();
      }),
    ),
  ];
  const transactions = await Promise.all(
    ids.map(async (id) => {
      const [rawTransaction, ...ownerConfirmations] = await Promise.all([
        wallet.getFunction("transactions")(BigInt(id)),
        ...OWNERS.map((owner) =>
          wallet.getFunction("isConfirmed")(BigInt(id), owner),
        ),
      ]);
      const transaction = parseTransaction(rawTransaction, id);

      return {
        ...transaction,
        confirmedBy: Object.fromEntries(
          OWNERS.map((owner, index) => [
            owner.toLowerCase(),
            ownerConfirmations[index] === true,
          ]),
        ),
      };
    }),
  );

  return {
    transactions,
    requiredConfirmations: BigInt(confirmationCount),
    targetValue: BigInt(currentValue),
  };
}

export function encodeSetValue(value: string) {
  if (!/^\d+$/.test(value)) {
    throw new Error("Укажите целое неотрицательное значение для MockTarget.");
  }

  return web3.eth.abi.encodeFunctionCall(
    {
      name: "setValue",
      type: "function",
      inputs: [{ name: "_newValue", type: "uint256" }],
    },
    [BigInt(value).toString()],
  );
}

export async function sendWalletTransaction(
  provider: BrowserProvider,
  method: WalletAction,
  args: (string | bigint)[],
) {
  const signer = await provider.getSigner();
  const wallet = new Contract(MULTISIG_ADDRESS, MULTISIG_ABI, signer);
  const pendingTransaction = await wallet.getFunction(method)(...args);
  const receipt = await pendingTransaction.wait();
  if (!receipt) {
    throw new Error("Сеть не вернула подтверждение транзакции.");
  }
}
