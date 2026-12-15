"use client";

import OpsShell from "@/components/OpsShell";
import { ActiveTabProvider } from "@/context/ActiveTabContext";
import { PhotographerJobProvider } from "@/context/PhotographerJobContext";
import { OcrJobResumer } from "@/components/photographer/OcrJobResumer";
import { PHOTOGRAPHER_NAV } from "@/config/ops-nav";
import { StaffEventProvider } from "@/context/StaffEventContext";
import StaffEventPicker from "@/components/staff/StaffEventPicker";

export default function PhotographerLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <StaffEventProvider kind="photographer">
    <ActiveTabProvider defaultTab="upload">
      <PhotographerJobProvider>
        <OcrJobResumer />
        <div className="min-h-screen">
          <OpsShell
            groups={PHOTOGRAPHER_NAV.groups}
            homeHref={PHOTOGRAPHER_NAV.homeHref}
            breadcrumbLabel={PHOTOGRAPHER_NAV.breadcrumbLabel}
            footerLabel={PHOTOGRAPHER_NAV.footerLabel}
            footerIcon={PHOTOGRAPHER_NAV.footerIcon}
            headerSlot={<StaffEventPicker className="w-full" />}
          >
            {children}
          </OpsShell>
        </div>
      </PhotographerJobProvider>
    </ActiveTabProvider>
    </StaffEventProvider>
  );
}
