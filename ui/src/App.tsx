import { useCallback, useEffect, useState } from "react";
import { BrowserProvider } from "ethers";
import { OwnerSection } from "./OwnerSection";
import {
  connectMetaMask,
  encodeSetValue,
  loadWalletState,
  MULTISIG_ADDRESS,
  OWNERS,
  sendWalletTransaction,
  TARGET_ADDRESS,
  type WalletAction,
  type WalletTransaction,
} from "./multisig";

export function App() {
  const [provider, setProvider] = useState<BrowserProvider | null>(null);
  const [account, setAccount] = useState("");
  const [transactions, setTransactions] = useState<WalletTransaction[]>([]);
  const [requiredConfirmations, setRequiredConfirmations] = useState<bigint>();
  const [targetValue, setTargetValue] = useState<bigint>();
  const [newValues, setNewValues] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    const injected = window.ethereum;
    if (!injected?.on) {
      return;
    }

    const onAccountsChanged = (...args: unknown[]) => {
      const accounts = args[0];
      setAccount(
        Array.isArray(accounts) && typeof accounts[0] === "string"
          ? accounts[0]
          : "",
      );
    };
    const onChainChanged = () => {
      setProvider(null);
      setAccount("");
      setError("Сеть изменена. Подключитесь снова к Sepolia.");
    };

    injected.on("accountsChanged", onAccountsChanged);
    injected.on("chainChanged", onChainChanged);
    return () => {
      injected.removeListener?.("accountsChanged", onAccountsChanged);
      injected.removeListener?.("chainChanged", onChainChanged);
    };
  }, []);

  const refresh = useCallback(async (connection: BrowserProvider) => {
    const walletState = await loadWalletState(connection);
    setRequiredConfirmations(walletState.requiredConfirmations);
    setTargetValue(walletState.targetValue);
    setTransactions(walletState.transactions);
  }, []);

  const connectWallet = async () => {
    setError("");
    setMessage("");
    try {
      const connection = await connectMetaMask();
      setProvider(connection.provider);
      setAccount(connection.account);
      await refresh(connection.provider);
    } catch (caught) {
      setProvider(null);
      setAccount("");
      setError(caught instanceof Error ? caught.message : String(caught));
    }
  };

  const callWallet = async (
    owner: string,
    method: WalletAction,
    args: (string | bigint)[],
  ) => {
    setError("");
    setMessage("");
    if (!provider || account.toLowerCase() !== owner.toLowerCase()) {
      setError(`Подключите в MetaMask аккаунт владельца ${owner}.`);
      return;
    }

    setBusy(true);
    try {
      await sendWalletTransaction(provider, method, args);
      setMessage(`${method}: транзакция подтверждена в блокчейне.`);
      try {
        await refresh(provider);
      } catch (caught) {
        setError(
          `Транзакция выполнена, но список не обновился: ${
            caught instanceof Error ? caught.message : String(caught)
          }`,
        );
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
    } finally {
      setBusy(false);
    }
  };

  const addTransaction = async (owner: string) => {
    let data: string;
    try {
      data = encodeSetValue(newValues[owner] ?? "");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
      return;
    }

    await callWallet(owner, "submitTransaction", [TARGET_ADDRESS, 0n, data]);
  };

  return (
    <main>
      <h1>MultiSig Wallet</h1>
      <p>Multisig контракт: {MULTISIG_ADDRESS}</p>
      <p>Контракт-цель: {TARGET_ADDRESS}</p>
      <p>
        Сеть: Sepolia
        {requiredConfirmations !== undefined &&
          `; необходимо подтверждений: ${requiredConfirmations.toString()}`}
      </p>
      <p>
        Текущее значение MockTarget:{" "}
        {targetValue === undefined ? "не загружено" : targetValue.toString()}
      </p>

      <button type="button" onClick={connectWallet}>
        {account ? "Подключить / обновить аккаунт" : "Подключить MetaMask"}
      </button>
      <p>Подключённый аккаунт: {account || "не подключён"}</p>

      {message && <p role="status">{message}</p>}
      {error && <p role="alert">{error}</p>}

      {OWNERS.map((owner) => (
        <OwnerSection
          key={owner}
          owner={owner}
          account={account}
          transactions={transactions}
          requiredConfirmations={requiredConfirmations}
          busy={busy}
          newValue={newValues[owner] ?? ""}
          onNewValueChange={(address, value) =>
            setNewValues((current) => ({ ...current, [address]: value }))
          }
          onAddTransaction={(address) => void addTransaction(address)}
          onConfirm={(address, id) =>
            void callWallet(address, "confirmTransaction", [BigInt(id)])
          }
          onRevoke={(address, id) =>
            void callWallet(address, "revokeConfirmation", [BigInt(id)])
          }
          onExecute={(address, id) =>
            void callWallet(address, "executeTransaction", [BigInt(id)])
          }
        />
      ))}
    </main>
  );
}
