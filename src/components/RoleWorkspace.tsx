"use client";

import type { ReactNode } from "react";
import OpsShell from "@/components/OpsShell";
import { ActiveTabProvider } from "@/context/ActiveTabContext";
import { ADMINISTRATOR_NAV, MANAGER_NAV, PHOTOGRAPHER_NAV, RACE_STAFF_NAV } from "@/config/ops-nav";
import CutoffWarningListener from "@/components/emergency/CutoffWarningListener";
import { StaffEventProvider } from "@/context/StaffEventContext";
import StaffEventPicker from "@/components/staff/StaffEventPicker";

const navigation = {
  ADMIN: ADMINISTRATOR_NAV,
  MANAGER: MANAGER_NAV,
  RACE_STAFF: RACE_STAFF_NAV,
  PHOTOGRAPHER: PHOTOGRAPHER_NAV,
};

export default function RoleWorkspace({ role, children }: { role: keyof typeof navigation; children: ReactNode }) {
  const nav = navigation[role];
  const staffKind = role === "RACE_STAFF" ? "race-staff" : role === "PHOTOGRAPHER" ? "photographer" : null;
  const shell = (
    <ActiveTabProvider defaultTab={nav.groups.flatMap((group) => group.items).find((item) => item.href === nav.homeHref)?.id || nav.groups[0]?.items[0]?.id || ""}>
      <div className="min-h-screen">
        {role === "RACE_STAFF" && <CutoffWarningListener />}
        <OpsShell groups={nav.groups} homeHref={nav.homeHref} breadcrumbLabel={nav.breadcrumbLabel} footerLabel={nav.footerLabel} footerIcon={nav.footerIcon} headerSlot={staffKind ? <StaffEventPicker className="w-full" /> : undefined}>
          {children}
        </OpsShell>
      </div>
    </ActiveTabProvider>
  );
  return staffKind ? <StaffEventProvider kind={staffKind}>{shell}</StaffEventProvider> : shell;
}
