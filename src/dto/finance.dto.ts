export type AdminPayoutStatus =
  | "pending"
  | "approved"
  | "transferred"
  | "rejected";

export interface AdminBankAccountDto {
  bin?: string;
  bankName: string;
  accountNumber: string;
  accountHolderName: string;
}

export interface AdminPayoutRequestDto {
  id: string;
  organizerId: string;
  organizerName: string;
  eventId?: string;
  eventName?: string;
  amount: number;
  note?: string;
  status: AdminPayoutStatus;
  rejectReason?: string;
  bankAccount: AdminBankAccountDto;
  createdAt: string;
  receiptUrl?: string;
}

export type SystemErrorRefundStatus =
  | "approved"
  | "requested"
  | "processing"
  | "refunded"
  | "rejected";

export interface ManagerSystemErrorRefundDto {
  id: string;
  paymentId: string;
  registrationId: string;
  eventId: string;
  userId: string;
  paidAmount: number;
  refundAmount: number;
  refundPercent: number;
  reason: string;
  status: SystemErrorRefundStatus | string;
  createdAt: string;
  updatedAt?: string;
  rejectReason?: string;
  eventName?: string | null;
  registrationStatus?: string | null;
  runnerName?: string | null;
  runnerEmail?: string | null;
  bibNumber?: string | null;
  reasonText?: string | null;
  evidenceUrls?: string[] | null;
  claimCategory?: "system_error" | "late_payment" | "organizer_rejected" | "event_cancelled" | string;
  bankAccount?: AdminBankAccountDto | null;
  receiptUrl?: string | null;
  approvedAt?: string | null;
  transferredAt?: string | null;
}

export interface PaymentDiscrepancyDto {
  code: string;
  severity: "high" | "medium" | "low" | string;
  eventId: string;
  eventName: string;
  paymentId?: string | null;
  orderCode?: number | null;
  registrationId?: string | null;
  runnerName?: string | null;
  runnerEmail?: string | null;
  amount: number;
  currency: string;
  paymentStatus: string;
  registrationStatus: string;
  refundStatus?: string | null;
  message: string;
  canAutoResolveLatePayment: boolean;
}

export interface ReconciliationTransactionRowDto {
  paymentId: string;
  orderCode: number;
  registrationId: string;
  userId: string;
  runnerName: string;
  runnerEmail: string;
  distanceName: string;
  amount: number;
  currency: string;
  paymentStatus: string;
  registrationStatus: string;
  refundStatus?: string | null;
  transactionReference?: string | null;
  createdAtUtc: string;
  paidAtUtc?: string | null;
  matchStatus: string;
  note?: string | null;
}

export interface EventReconciliationDto {
  eventId: string;
  eventName: string;
  eventStatus: string;
  payOsPaidTotal: number;
  payOsRefundedTotal: number;
  ledgerGrossRevenue: number;
  ledgerRefundedTotal: number;
  paidOrderCount: number;
  refundedOrderCount: number;
  pendingOrderCount: number;
  expiredOrderCount: number;
  pendingRefundCount: number;
  pendingRefundAmount: number;
  discrepancyCount: number;
  isBalanced: boolean;
  reconciledAtUtc: string;
  discrepancies: PaymentDiscrepancyDto[];
  items: ReconciliationTransactionRowDto[];
  totalItems: number;
  page: number;
  pageSize: number;
}

export interface PlatformReconciliationDto {
  totalEventsChecked: number;
  eventsWithDiscrepancies: number;
  totalDiscrepancies: number;
  latePaymentUnhandledCount: number;
  pendingRefundClaimsCount: number;
  totalGrossRevenue: number;
  totalRefunded: number;
  totalWithdrawn: number;
  totalEscrowHeld: number;
  discrepancies: PaymentDiscrepancyDto[];
  totalDiscrepancyCount: number;
  page: number;
  pageSize: number;
}

export interface ReconciliationRunResultDto {
  payOsMockMode: boolean;
  checkedGatewayOrders: number;
  recoveredPaidOrders: number;
  markedExpiredOrders: number;
  reconciledEvents: number;
  remainingDiscrepancies: number;
  executedAtUtc: string;
}

export interface ResolveLatePaymentResultDto {
  paymentId: string;
  registrationId: string;
  resolution: "restored" | "refund_requested" | string;
  message: string;
}

export interface SettlementPayoutItemDto {
  id: string;
  amount: number;
  status: string;
  note?: string | null;
  rejectReason?: string | null;
  receiptUrl?: string | null;
  createdAtUtc: string;
  transferredAtUtc?: string | null;
}

export interface EventSettlementDto {
  eventId: string;
  eventName: string;
  organizerUserId: string;
  organizerName: string;
  eventStatus: string;
  eventDate: string;
  withdrawPhase: string;
  settlementStatus: string;
  ticketsSold: number;
  grossRevenue: number;
  platformFeePercent: number;
  platformFeeAmount: number;
  refundedTotal: number;
  pendingRefundCount: number;
  pendingRefundAmount: number;
  netToOrganizer: number;
  withdrawnTotal: number;
  payoutPending: number;
  availableToWithdraw: number;
  escrowHeld: number;
  currency: string;
  hasDiscrepancy: boolean;
  discrepancyCount: number;
  payouts: SettlementPayoutItemDto[];
}

export interface PagedSettlementsDto {
  items: EventSettlementDto[];
  totalCount: number;
  page: number;
  pageSize: number;
  totalGrossRevenue: number;
  totalPlatformFee: number;
  totalRefunded: number;
  totalNetToOrganizer: number;
  totalWithdrawn: number;
  totalEscrowHeld: number;
}
