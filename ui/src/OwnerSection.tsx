import type { WalletTransaction } from "./multisig";

type OwnerSectionProps = {
  owner: string;
  account: string;
  transactions: WalletTransaction[];
  requiredConfirmations?: bigint;
  busy: boolean;
  newValue: string;
  onNewValueChange: (owner: string, value: string) => void;
  onAddTransaction: (owner: string) => void;
  onConfirm: (owner: string, transactionId: string) => void;
  onRevoke: (owner: string, transactionId: string) => void;
  onExecute: (owner: string, transactionId: string) => void;
};

export function OwnerSection({
  owner,
  account,
  transactions,
  requiredConfirmations,
  busy,
  newValue,
  onNewValueChange,
  onAddTransaction,
  onConfirm,
  onRevoke,
  onExecute,
}: OwnerSectionProps) {
  const isCurrentOwner = account.toLowerCase() === owner.toLowerCase();

  return (
    <section>
      <hr />
      <h2>Владелец: {owner}</h2>
      <p>
        {isCurrentOwner
          ? "Этот аккаунт подключён."
          : "Для действий подключите этот адрес в MetaMask."}
      </p>
      <label>
        Новое значение MockTarget:{" "}
        <input
          type="number"
          min="0"
          step="1"
          value={newValue}
          onChange={(event) => onNewValueChange(owner, event.target.value)}
        />
      </label>{" "}
      <button
        type="button"
        disabled={busy || !isCurrentOwner}
        onClick={() => onAddTransaction(owner)}
      >
        add transaction
      </button>

      {transactions.map((transaction) => {
        const isConfirmed =
          transaction.confirmedBy[owner.toLowerCase()] ?? false;
        const canExecute =
          requiredConfirmations !== undefined &&
          transaction.confirmations >= requiredConfirmations;

        return (
          <div key={transaction.id}>
            <p>
              Транзакция #{transaction.id}: to {transaction.to}, value{" "}
              {transaction.value.toString()}, подтверждений{" "}
              {transaction.confirmations.toString()}
              {transaction.executed ? " (выполнена)" : ""}
            </p>
            <button
              type="button"
              disabled={
                busy ||
                !isCurrentOwner ||
                isConfirmed ||
                transaction.executed
              }
              onClick={() => onConfirm(owner, transaction.id)}
            >
              confirmTransaction
            </button>{" "}
            <button
              type="button"
              disabled={
                busy ||
                !isCurrentOwner ||
                !isConfirmed ||
                transaction.executed
              }
              onClick={() => onRevoke(owner, transaction.id)}
            >
              revokeTransaction
            </button>{" "}
            <button
              type="button"
              disabled={
                busy ||
                !isCurrentOwner ||
                transaction.executed ||
                !canExecute
              }
              onClick={() => onExecute(owner, transaction.id)}
            >
              executeTransaction
            </button>
          </div>
        );
      })}
    </section>
  );
}
