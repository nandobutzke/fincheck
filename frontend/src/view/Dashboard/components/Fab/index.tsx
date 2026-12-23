import { PlusIcon } from "@radix-ui/react-icons";
import { DropdownMenu } from "../../../components/DropdownMenu";
import { CategoryIcon } from "../../../components/icons/categories/CategoryIcon";
import { BankAccountIcon } from "../../../components/icons/BankAccountIcon";
import { useDashboard } from "../DasboardContext/useDashboard";
import { TransactionType } from "../../../../enums/TransactionType";

const roundButtonClass = "flex h-12 w-12 items-center justify-center rounded-full bg-teal-900 text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-900";

export function Fab() {
  const { openNewAccountModal, openNewTransactionModal } = useDashboard();

  return (
    <div className="fixed bottom-4 right-4 z-30">
      <DropdownMenu.Root>
        <DropdownMenu.Trigger>
          <button type="button" aria-label="Adicionar" className={roundButtonClass}>
            <PlusIcon aria-hidden="true" />
          </button>
        </DropdownMenu.Trigger>

        <DropdownMenu.Content>
          <DropdownMenu.Item className="gap-2" onSelect={() => openNewTransactionModal(TransactionType.EXPENSE)}>
            <CategoryIcon type={TransactionType.EXPENSE} />
            Nova Despesa
          </DropdownMenu.Item>
          <DropdownMenu.Item className="gap-2" onSelect={() => openNewTransactionModal(TransactionType.INCOME)}>
            <CategoryIcon type={TransactionType.INCOME} />
            Nova Receita
          </DropdownMenu.Item>
          <DropdownMenu.Item className="gap-2" onSelect={openNewAccountModal}>
            <BankAccountIcon />
            Nova Conta
          </DropdownMenu.Item>
        </DropdownMenu.Content>
      </DropdownMenu.Root>
    </div>
  );
}
