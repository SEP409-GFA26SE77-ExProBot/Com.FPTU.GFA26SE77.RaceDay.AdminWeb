"use client";

import { RouteTab } from "@/context/ActiveTabContext";
import PaymentReconciliationSettlementPanel from "@/components/finance/PaymentReconciliationSettlementPanel";

export default function ManagerPaymentReconciliationPage() {
  return (
    <RouteTab tab="payment-reconciliation">
      <PaymentReconciliationSettlementPanel scope="manager" />
    </RouteTab>
  );
}
