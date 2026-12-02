"use client";

import { RouteTab } from "@/context/ActiveTabContext";
import PaymentReconciliationSettlementPanel from "@/components/finance/PaymentReconciliationSettlementPanel";

export default function AdministratorFinancePage() {
  return (
    <RouteTab tab="finance">
      <PaymentReconciliationSettlementPanel scope="admin" />
    </RouteTab>
  );
}
