import type { ComponentType, ReactNode } from "react";

export type Role = "owner" | "hr" | "finance";
export type NavGroup = "Overview" | "People" | "Pay" | "Governance";

export const NAV_GROUP_ORDER: NavGroup[] = ["Overview", "People", "Pay", "Governance"];

export interface ModuleRoute {
  path: string;
  element: ReactNode;
  roles: Role[];
}

export interface ModuleNavItem {
  key: string;
  label: string;
  href: string;
  icon: ComponentType<{ className?: string }>;
  group: NavGroup;
  roles: Role[];
  order?: number;
}

export interface PortalRoute {
  path: string;
  element: ReactNode;
}

export interface PortalNavItem {
  key: string;
  label: string;
  href: string;
  icon: ComponentType<{ className?: string }>;
  order?: number;
}

export interface SearchCommand {
  id: string;
  label: string;
  href: string;
  icon: ComponentType<{ className?: string }>;
  roles: Role[];
  keywords: string[];
  group: NavGroup;
}

export interface ModuleManifest {
  id: string;
  routes: ModuleRoute[];
  nav: ModuleNavItem[];
  portalRoutes?: PortalRoute[];
  portalNav?: PortalNavItem[];
  commands?: SearchCommand[];
}
