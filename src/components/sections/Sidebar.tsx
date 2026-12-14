"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { logout } from "@/api/auth";
import { useAuthStore } from "@/stores/auth-store";
import { mapAppRole } from "@/lib/role";
import { ROLES_CONFIG, RoleConfig, NavItemConfig } from "@/config/roles";
import { useActiveTab } from "@/context/ActiveTabContext";
import {
  QrCode,
  PenTool,
  AlertTriangle,
  ClipboardList,
  Map,
  HeartPulse,
  Siren,
  Bell,
  Timer,
  Layers,
  FileCheck,
  Flag,
  Users,
  Scale,
  ShieldCheck,
  BarChart3,
  Calendar,
  UploadCloud,
  Scan,
  Edit,
  LineChart,
  Send,
  Inbox,
  Camera,
  ChevronLeft,
  ChevronRight,
  CircleDot,
  Banknote,
  PiggyBank,
  Settings,
  Package,
  Percent,
  UsersRound,
  MessageSquareWarning,
  TimerReset,
  UserX,
} from "lucide-react";

export interface SidebarProps {
  /** Explicit active tab ID for the current route */
  tab?: string;
  /** Role ID ("race-staff" | "admin" | "manager" | "photographer") */
  role?: string;
  roleName?: string;
  roleAbbr?: string;
  roleIcon?: string | React.ReactNode;
  roleColor?: string;
  roleColorRgb?: string;
  basePath?: string;
  navItems?: NavItemConfig[];
  collapsed?: boolean;
  onToggleCollapse?: () => void;
  onSelectTab?: (tabId: string) => void;
  /** Ẩn Live Sync / Change Role (admin thật). */
  hideDemoFooter?: boolean;
  style?: React.CSSProperties;
  className?: string;
}

function renderNavIcon(id: string, color: string, isActive: boolean) {
  const iconProps = {
    size: 17,
    strokeWidth: 1.75,
    style: {
      color: isActive ? color : "var(--text-secondary)",
      flexShrink: 0,
      transition: "color 0.15s ease",
    },
  };

  switch (id) {
    case "scanner":
      return <QrCode {...iconProps} />;
    case "athletes":
      return <UsersRound {...iconProps} />;
    case "manual":
      return <PenTool {...iconProps} />;
    case "issues":
      return <AlertTriangle {...iconProps} />;
    case "status":
      return <ClipboardList {...iconProps} />;
    case "map":
      return <Map {...iconProps} />;
    case "medical":
      return <HeartPulse {...iconProps} />;
    case "emergency":
      return <Siren {...iconProps} />;
    case "notifications":
      return <Bell {...iconProps} />;
    case "cutoff":
      return <Timer {...iconProps} />;
    case "inventory":
      return <Layers {...iconProps} />;
    case "approvals":
      return <FileCheck {...iconProps} />;
    case "payouts":
      return <Banknote {...iconProps} />;
    case "refund-claims":
      return <AlertTriangle {...iconProps} />;
    case "finance":
      return <PiggyBank {...iconProps} />;
    case "settings":
      return <Settings {...iconProps} />;
    case "users":
      return <Users {...iconProps} />;
    case "reconciliation":
    case "payment-reconciliation":
      return <Scale {...iconProps} />;
    case "audit":
      return <ShieldCheck {...iconProps} />;
    case "events":
      return <Flag {...iconProps} />;
    case "reports":
      return <MessageSquareWarning {...iconProps} />;
    case "timing-reports":
      return <TimerReset {...iconProps} />;
    case "race-status":
      return <UserX {...iconProps} />;
    case "stats":
      return <BarChart3 {...iconProps} />;
    case "assignments":
      return <Calendar {...iconProps} />;
    case "upload":
      return <UploadCloud {...iconProps} />;
    case "ocr":
      return <Scan {...iconProps} />;
    case "corrections":
      return <Edit {...iconProps} />;
    case "analytics":
      return <LineChart {...iconProps} />;
    case "publish":
      return <Send {...iconProps} />;
    case "requests":
      return <Inbox {...iconProps} />;
    case "package-durations":
      return <Package {...iconProps} />;
    case "package-capacities":
      return <UsersRound {...iconProps} />;
    case "promos":
      return <Percent {...iconProps} />;
    default:
      return <CircleDot {...iconProps} />;
  }
}

function renderRoleIcon(roleKey: string, color: string) {
  const iconProps = { size: 18, strokeWidth: 1.75, style: { color } };
  switch (roleKey.toLowerCase()) {
    case "race-staff":
      return <Map {...iconProps} />;
    case "manager":
      return <FileCheck {...iconProps} />;
    case "administrator":
    case "admin":
    case "adm":
      return <ShieldCheck {...iconProps} />;
    case "photographer":
    case "pho":
      return <Camera {...iconProps} />;
    default:
      return <ShieldCheck {...iconProps} />;
  }
}

export default function Sidebar({
  tab,
  role: propRole,
  roleName: propRoleName,
  roleAbbr: propRoleAbbr,
  roleIcon: propRoleIcon,
  roleColor: propRoleColor,
  roleColorRgb: propRoleColorRgb,
  basePath: propBasePath,
  navItems: propNavItems,
  collapsed: controlledCollapsed,
  onToggleCollapse,
  onSelectTab,
  hideDemoFooter = false,
  style,
  className,
}: SidebarProps) {
  const pathname = usePathname();
  const user = useAuthStore((state) => state.user);
  const contextTab = useActiveTab().activeTab;

  const [internalCollapsed, setInternalCollapsed] = useState(false);
  const isCollapsed = controlledCollapsed !== undefined ? controlledCollapsed : internalCollapsed;
  const toggleCollapse = onToggleCollapse ?? (() => setInternalCollapsed((prev) => !prev));

  const activeRoleKey = mapAppRole(propRole ?? user?.roleName).toLowerCase().replace("_", "-");

  const roleConfig: RoleConfig | undefined = ROLES_CONFIG[activeRoleKey];

  const roleName = propRoleName ?? roleConfig?.name ?? "RaceDay Admin";
  const roleAbbr = propRoleAbbr ?? roleConfig?.roleAbbr ?? "ADM";
  const roleColor = propRoleColor ?? roleConfig?.roleColor ?? "#F59E0B";
  const roleColorRgb = propRoleColorRgb ?? roleConfig?.roleColorRgb ?? "245,158,11";
  const basePath = propBasePath ?? roleConfig?.basePath ?? `/${activeRoleKey}`;
  const navItems = propNavItems ?? roleConfig?.navItems ?? [];

  const resolvedTab =
    tab ||
    contextTab ||
    navItems.find((n) => {
      const itemHref = n.href ?? `${basePath}/${n.id}`;
      return pathname === itemHref || pathname.startsWith(`${itemHref}/`);
    })?.id ||
    navItems[0]?.id;

  return (
    <aside
      className={className}
      style={{
        width: isCollapsed ? "68px" : "248px",
        flexShrink: 0,
        background: "var(--sidebar-bg)",
        borderRight: "1px solid var(--border)",
        backdropFilter: "blur(24px)",
        WebkitBackdropFilter: "blur(24px)",
        display: "flex",
        flexDirection: "column",
        transition: "width 0.28s cubic-bezier(0.4,0,0.2,1)",
        overflow: "hidden",
        zIndex: 20,
        position: "relative",
        height: "100%",
        ...style,
      }}
    >
      <div
        style={{
          position: "absolute",
          top: 0,
          left: 0,
          right: 0,
          height: "2px",
          background: `linear-gradient(90deg, transparent, ${roleColor}, transparent)`,
          opacity: 0.6,
        }}
      />

      <div
        style={{
          padding: "18px 12px",
          borderBottom: "1px solid var(--border)",
          display: "flex",
          alignItems: "center",
          gap: "10px",
          minHeight: "68px",
        }}
      >
        <Link
          href="/"
          title="Quay lại chọn vai trò"
          style={{
            width: "38px",
            height: "38px",
            borderRadius: "11px",
            background: `linear-gradient(135deg, ${roleColor}28, ${roleColor}0e)`,
            border: `1px solid ${roleColor}35`,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            flexShrink: 0,
            textDecoration: "none",
          }}
        >
          {renderRoleIcon(activeRoleKey, roleColor)}
        </Link>
        {!isCollapsed && (
          <>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div
                style={{
                  fontSize: "10px",
                  color: "var(--text-muted)",
                  fontWeight: 600,
                  textTransform: "uppercase",
                  letterSpacing: "0.1em",
                }}
              >
                RaceDay
              </div>
              <div
                style={{
                  fontSize: "13px",
                  fontWeight: 700,
                  color: "var(--text-primary)",
                  whiteSpace: "nowrap",
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                }}
              >
                {roleName}
              </div>
            </div>
            <button
              onClick={toggleCollapse}
              style={{
                background: "transparent",
                border: "none",
                cursor: "pointer",
                color: "var(--text-muted)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                padding: "4px",
                borderRadius: "6px",
                flexShrink: 0,
              }}
              title="Thu gọn thanh bên"
            >
              <ChevronLeft size={16} strokeWidth={1.75} />
            </button>
          </>
        )}
      </div>

      <nav style={{ flex: 1, padding: "10px 8px", overflowY: "auto", overflowX: "hidden" }}>
        {navItems.map((item) => {
          const itemHref = item.href ?? (basePath ? `${basePath}/${item.id}` : undefined);
          const isActive = item.id === resolvedTab;

          const buttonContent = (
            <>
              {renderNavIcon(item.id, roleColor, isActive)}
              {!isCollapsed && (
                <>
                  <span
                    style={{
                      fontSize: "13px",
                      fontWeight: isActive ? 600 : 400,
                      color: isActive ? roleColor : "var(--text-secondary)",
                      whiteSpace: "nowrap",
                      flex: 1,
                      transition: "color 0.15s",
                    }}
                  >
                    {item.label}
                  </span>
                  {item.badge !== undefined && (
                    <span
                      style={{
                        fontSize: "10px",
                        fontWeight: 700,
                        padding: "1px 6px",
                        borderRadius: "100px",
                        background: `rgba(${roleColorRgb},0.18)`,
                        color: roleColor,
                      }}
                    >
                      {item.badge}
                    </span>
                  )}
                </>
              )}
            </>
          );

          const commonStyles: React.CSSProperties = {
            width: "100%",
            display: "flex",
            alignItems: "center",
            gap: "10px",
            padding: isCollapsed ? "10px 0" : "9px 10px",
            borderRadius: "10px",
            marginBottom: "3px",
            background: isActive ? `rgba(${roleColorRgb},0.12)` : "transparent",
            border: isActive ? `1px solid rgba(${roleColorRgb},0.28)` : "1px solid transparent",
            cursor: "pointer",
            textAlign: "left",
            transition: "all 0.18s",
            justifyContent: isCollapsed ? "center" : "flex-start",
            boxShadow: isActive ? `0 0 16px rgba(${roleColorRgb},0.12)` : "none",
            textDecoration: "none",
            boxSizing: "border-box",
          };

          if (itemHref) {
            return (
              <Link
                key={item.id}
                href={itemHref}
                title={isCollapsed ? item.label : undefined}
                style={commonStyles}
                onClick={() => onSelectTab?.(item.id)}
                onMouseEnter={(e) => {
                  if (!isActive) e.currentTarget.style.background = "var(--surface-hover)";
                }}
                onMouseLeave={(e) => {
                  if (!isActive) e.currentTarget.style.background = "transparent";
                }}
              >
                {buttonContent}
              </Link>
            );
          }

          return (
            <button
              key={item.id}
              onClick={() => onSelectTab?.(item.id)}
              title={isCollapsed ? item.label : undefined}
              style={commonStyles}
              onMouseEnter={(e) => {
                if (!isActive) e.currentTarget.style.background = "var(--surface-hover)";
              }}
              onMouseLeave={(e) => {
                if (!isActive) e.currentTarget.style.background = "transparent";
              }}
            >
              {buttonContent}
            </button>
          );
        })}
      </nav>

      <div style={{ padding: "10px 8px", borderTop: "1px solid var(--border)" }}>
        {isCollapsed ? (
          <button
            onClick={toggleCollapse}
            style={{
              width: "100%",
              height: "36px",
              background: "transparent",
              border: "none",
              borderRadius: "8px",
              cursor: "pointer",
              color: "var(--text-muted)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
            title="Mở rộng thanh bên"
          >
            <ChevronRight size={16} strokeWidth={1.75} />
          </button>
        ) : hideDemoFooter ? (
          <div
            style={{
              padding: "8px 10px",
              borderRadius: "8px",
              fontSize: "11px",
              fontWeight: 600,
              color: "var(--text-muted)",
              textAlign: "center",
            }}
          >
            RaceDay Admin
          </div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: "8px",
                padding: "8px 10px",
                borderRadius: "8px",
                background: "var(--surface)",
                border: "1px solid var(--border)",
              }}
            >
              <div
                style={{
                  width: "7px",
                  height: "7px",
                  borderRadius: "50%",
                  background: "#10B981",
                  boxShadow: "0 0 8px #10B981",
                  flexShrink: 0,
                }}
              />
              <span style={{ fontSize: "11px", color: "var(--text-muted)", flex: 1 }}>Đồng bộ trực tiếp</span>
              <span
                style={{
                  fontSize: "10px",
                  color: roleColor,
                  fontWeight: 700,
                  fontFamily: "monospace",
                }}
              >
                {roleAbbr}
              </span>
            </div>

            <button
              type="button"
              onClick={() => {
                void logout();
              }}
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                gap: "6px",
                padding: "6px",
                borderRadius: "8px",
                fontSize: "11px",
                color: "var(--text-secondary)",
                textDecoration: "none",
                transition: "all 0.15s",
                background: "transparent",
                border: "none",
                cursor: "pointer",
                width: "100%",
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.color = "var(--text-primary)";
                e.currentTarget.style.background = "var(--surface-hover)";
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.color = "var(--text-secondary)";
                e.currentTarget.style.background = "transparent";
              }}
            >
              <span>⇄</span> Đổi vai trò
            </button>
          </div>
        )}
      </div>
    </aside>
  );
}
