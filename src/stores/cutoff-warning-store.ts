"use client";
import { create } from "zustand";
import type { CutoffWarningNotification } from "@/api/cutoff-warnings";
import type { OpsNotificationStreamItem } from "@/api/ops-notifications";

/**
 * Shared between the workspace-wide SSE listener (toasts) and the Thông báo page (live lists),
 * so the browser keeps a single stream open. The stream carries cut-off warnings and the other
 * race-day notifications (kind "OpsNotification").
 */
type CutoffWarningFeed = {
  connected: boolean;
  /** Bumped on every notification and on each (re)connect; the page refetches when it changes. */
  version: number;
  /** Cut-off warnings and notifications received since the page was opened, to highlight new rows. */
  freshIds: string[];
  setConnected: (connected: boolean) => void;
  receive: (notification: CutoffWarningNotification | OpsNotificationStreamItem) => void;
  resync: () => void;
};

export const useCutoffWarningFeed = create<CutoffWarningFeed>((set) => ({
  connected: false,
  version: 0,
  freshIds: [],
  setConnected: (connected) => set({ connected }),
  receive: (notification) =>
    set((state) => {
      const id = notification.kind === "OpsNotification"
        ? notification.id
        : notification.kind === "CutoffWarningRaised"
          ? notification.warningId
          : null;
      return {
        version: state.version + 1,
        freshIds: id ? [id, ...state.freshIds.filter((x) => x !== id)].slice(0, 100) : state.freshIds,
      };
    }),
  resync: () => set((state) => ({ version: state.version + 1 })),
}));
