import { useLayoutEffect, useRef, useState } from "react";
import { Logo } from "../components/Logo";
import { UserMenu } from "../components/UserMenu";
import { Accounts } from "./components/Accounts";
import { DashboardContext, DashboardProvider } from "./components/DasboardContext";
import { Fab } from "./components/Fab";
import { AskFincheckProvider } from "./components/FinanceChat/AskFincheckContext";
import { FinanceChatPanel } from "./components/FinanceChat/FinanceChatPanel";
import { Transactions } from "./components/Transactions";
import { EditAccountModal } from "./modals/EditAccountModal";
import { NewAccountModal } from "./modals/NewAccountModal";
import { NewTransactionModal } from "./modals/NewTransactionModal";

export function Dashboard() {
  const transactionsRef = useRef<HTMLDivElement>(null);
  const [transactionsCovered, setTransactionsCovered] = useState(false);

  useLayoutEffect(() => {
    const node = transactionsRef.current;
    if (!node) return;
    node.inert = transactionsCovered;
  }, [transactionsCovered]);

  return (
    <DashboardProvider>
      <AskFincheckProvider>
      <DashboardContext.Consumer>
        {({ accountBeingEdited }) => (
          <div className="w-full h-full p-4 md:px-8 md:pb-8 md:pt-6 flex flex-col gap-4">
            <header className="flex justify-between items-center">
              <Logo className="h-6 text-teal-900" />
              <UserMenu />
            </header>

            <main className="flex-1 flex gap-4 flex-col md:flex-row max-h-full min-h-0">
              <div className="w-full md:h-full md:w-1/2">
                <Accounts />
              </div>
              <div className="relative flex w-full min-w-0 shrink-0 flex-col gap-3 max-md:pb-20 md:h-full md:min-h-0 md:w-1/2 md:shrink md:pb-0">
                <FinanceChatPanel onCoverChange={setTransactionsCovered} />
                <div ref={transactionsRef} className="min-h-[28rem] min-w-0 md:min-h-0 md:flex-1">
                  <Transactions />
                </div>
              </div>
            </main>

            <Fab />
            <NewAccountModal />
            <NewTransactionModal />
            {accountBeingEdited && <EditAccountModal />}
          </div>
        )}
      </DashboardContext.Consumer>
      </AskFincheckProvider>
    </DashboardProvider>
  );
}
