import {
  Outlet,
  createRootRouteWithContext,
  createRoute,
  createRouter,
  redirect,
} from "@tanstack/react-router";

import { getStoredToken } from "./api/client";
import type { AuthContextValue } from "./auth/auth-context";
import { AppShell } from "./components/app-shell";
import { AdminPage } from "./pages/admin-page";
import { AuthPage } from "./pages/auth-page";
import { CompanyDetailPage } from "./pages/company-detail-page";
import { ComparisonPage } from "./pages/comparison-page";
import { DashboardPage } from "./pages/dashboard-page";
import { DemoReportPage } from "./pages/demo-report-page";
import {
  type DemoResearchMode,
  DemoResearchPage,
  type DemoResearchSearch,
} from "./pages/demo-research-page";
import { LandingPage } from "./pages/landing-page";
import { ReportsPage } from "./pages/reports-page";
import { ResearchStartPage } from "./pages/research-start-page";
import { SettingsPage } from "./pages/settings-page";
import { TrackedCompaniesPage } from "./pages/tracked-companies-page";
import { WorkspaceDetailPage } from "./pages/workspace-detail-page";
import { WorkspacesPage } from "./pages/workspaces-page";

interface RouterContext {
  auth: AuthContextValue;
}

export interface AuthSearch {
  /** In-app path to return to after signing in or up. */
  next?: string;
}

/** Accept only same-origin, in-app paths so `next` cannot redirect off-site. */
export function safeNextPath(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  return value.startsWith("/") && !/^\/[\/\\]/.test(value) ? value : undefined;
}

const validateAuthSearch = (search: Record<string, unknown>): AuthSearch => ({
  next: safeNextPath(search.next),
});

export interface ResearchSearch {
  workspaceId?: string;
  companyId?: string;
  company?: string;
}

const optionalString = (value: unknown): string | undefined =>
  typeof value === "string" && value.trim() ? value : undefined;

const rootRoute = createRootRouteWithContext<RouterContext>()({
  component: Outlet,
});

const loginRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/login",
  validateSearch: validateAuthSearch,
  component: () => <AuthPage mode="login" />,
});
const signupRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/signup",
  validateSearch: validateAuthSearch,
  component: () => <AuthPage mode="signup" />,
});
const recoveryRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/recover-password",
  component: () => <AuthPage mode="recover" />,
});
const resetRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/reset-password",
  component: () => <AuthPage mode="reset" />,
});

const protectedRoute = createRoute({
  getParentRoute: () => rootRoute,
  id: "protected",
  beforeLoad: ({ context, location }) => {
    if (!context.auth.currentUser && !getStoredToken()) {
      throw redirect({
        to: "/login",
        search: { next: safeNextPath(location.href) },
      });
    }
  },
  component: AppShell,
});

const homeRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/",
  component: LandingPage,
});
const demoReportRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/demo-report",
  component: DemoReportPage,
});

/** Public demo surfaces rendered inside the app shell, without an API. */
const demoShellRoute = createRoute({
  getParentRoute: () => rootRoute,
  id: "demo-shell",
  component: AppShell,
});
const demoResearchModes: DemoResearchMode[] = [
  "idle",
  "running",
  "completed",
  "live",
];
const demoResearchRoute = createRoute({
  getParentRoute: () => demoShellRoute,
  path: "/demo/research",
  validateSearch: (search: Record<string, unknown>): DemoResearchSearch => ({
    state: demoResearchModes.includes(search.state as DemoResearchMode)
      ? (search.state as DemoResearchMode)
      : undefined,
    chrome:
      search.chrome === false ||
      search.chrome === "false" ||
      search.chrome === 0
        ? false
        : undefined,
  }),
  component: DemoResearchPage,
});

const researchRoute = createRoute({
  getParentRoute: () => protectedRoute,
  path: "/research",
  validateSearch: (search: Record<string, unknown>): ResearchSearch => ({
    workspaceId: optionalString(search.workspaceId),
    companyId: optionalString(search.companyId),
    company: optionalString(search.company),
  }),
  component: ResearchStartPage,
});
const workspacesRoute = createRoute({
  getParentRoute: () => protectedRoute,
  path: "/workspaces",
  component: WorkspacesPage,
});
const workspaceDetailRoute = createRoute({
  getParentRoute: () => protectedRoute,
  path: "/workspaces/$workspaceId",
  component: WorkspaceDetailPage,
});
const companyDetailRoute = createRoute({
  getParentRoute: () => protectedRoute,
  path: "/companies/$companyId",
  component: CompanyDetailPage,
});
const reportsRoute = createRoute({
  getParentRoute: () => protectedRoute,
  path: "/reports",
  component: ReportsPage,
});
const trackedCompaniesRoute = createRoute({
  getParentRoute: () => protectedRoute,
  path: "/tracked-companies",
  component: TrackedCompaniesPage,
});
const comparisonRoute = createRoute({
  getParentRoute: () => protectedRoute,
  path: "/comparisons/$comparisonId",
  component: ComparisonPage,
});
const dashboardRoute = createRoute({
  getParentRoute: () => protectedRoute,
  path: "/dashboard",
  component: DashboardPage,
});
const settingsRoute = createRoute({
  getParentRoute: () => protectedRoute,
  path: "/settings",
  component: SettingsPage,
});
const adminRoute = createRoute({
  getParentRoute: () => protectedRoute,
  path: "/admin",
  beforeLoad: ({ context }) => {
    if (!context.auth.currentUser?.is_superuser)
      throw redirect({ to: "/dashboard" });
  },
  component: AdminPage,
});

const routeTree = rootRoute.addChildren([
  homeRoute,
  demoReportRoute,
  demoShellRoute.addChildren([demoResearchRoute]),
  loginRoute,
  signupRoute,
  recoveryRoute,
  resetRoute,
  protectedRoute.addChildren([
    dashboardRoute,
    researchRoute,
    workspacesRoute,
    workspaceDetailRoute,
    companyDetailRoute,
    reportsRoute,
    trackedCompaniesRoute,
    comparisonRoute,
    settingsRoute,
    adminRoute,
  ]),
]);

export const router = createRouter({
  routeTree,
  context: { auth: null as unknown as AuthContextValue },
});

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}
