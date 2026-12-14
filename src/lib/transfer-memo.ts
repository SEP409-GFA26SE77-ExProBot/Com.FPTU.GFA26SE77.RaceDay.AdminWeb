export function normalizeTransferMemo(value: string) {
  return value.normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[đĐ]/g, "D")
    .toUpperCase()
    .replace(/[^A-Z0-9 ]/g, " ")
    .replace(/\s+/g, " ")
    .slice(0, 50);
}

export function transferMemoForRecipient(purpose: "HOAN TIEN" | "GIAI NGAN", name?: string | null) {
  return normalizeTransferMemo(`${purpose} ${(name || "").trim()}`).trim();
}
