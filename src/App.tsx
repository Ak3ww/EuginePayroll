import { lazy, Suspense } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "sonner";
import { AuthProvider, useAuth } from "@/context/AuthContext";
import { EmployeeAuthProvider } from "@/context/EmployeeAuthContext";
import { BrandLoader } from "@/components/kit";
import { AdminShell, Forbidden, RequireStaff, RoleGate } from "@/components/shell/AdminShell";
import { RouteErrorBoundary } from "@/components/shell/RouteErrorBoundary";
import { PortalGuard } from "@/components/portal-shell/PortalShell";
import { adminRoutes, homeForRole } from "@/modules/registry";
import {
  PortalAttendancePage,
  PortalCashbonPage,
  PortalExpensesPage,
  PortalHomePage,
  PortalLeavePage,
  PortalPayslipsPage,
} from "@/modules/portal/pages/PortalPages";

const AuthPage = lazy(() => import("./pages/Auth"));
const EmployeeLoginPage = lazy(() => import("./pages/EmployeeLogin"));

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { staleTime: 25_000, retry: 1, refetchOnWindowFocus: false },
    mutations: { retry: 0 },
  },
});

function HomeRedirect() {
  const { user, role, loading } = useAuth();
  if (loading) return <BrandLoader fullScreen />;
  if (!user) return <Navigate to="/auth" replace />;
  return <Navigate to={homeForRole(role)} replace />;
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <AuthProvider>
          <EmployeeAuthProvider>
            <Toaster position="top-right" richColors closeButton />
            <RouteErrorBoundary>
              <Suspense fallback={<BrandLoader fullScreen />}>
                <Routes>
                <Route path="/" element={<HomeRedirect />} />
                <Route path="/auth" element={<AuthPage />} />
                <Route path="/employee-login" element={<EmployeeLoginPage />} />

                <Route
                  element={
                    <RequireStaff>
                      <AdminShell />
                    </RequireStaff>
                  }
                >
                  {adminRoutes.map((r) => (
                    <Route
                      key={r.path}
                      path={r.path}
                      element={
                        <RoleGate roles={r.roles} fallback={<Forbidden />}>
                          {r.element}
                        </RoleGate>
                      }
                    />
                  ))}
                </Route>

                <Route path="/portal" element={<PortalGuard />}>
                  <Route index element={<PortalHomePage />} />
                  <Route path="payslips" element={<PortalPayslipsPage />} />
                  <Route path="attendance" element={<PortalAttendancePage />} />
                  <Route path="leave" element={<PortalLeavePage />} />
                  <Route path="expenses" element={<PortalExpensesPage />} />
                  <Route path="cashbon" element={<PortalCashbonPage />} />
                </Route>

                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
              </Suspense>
            </RouteErrorBoundary>
          </EmployeeAuthProvider>
        </AuthProvider>
      </BrowserRouter>
    </QueryClientProvider>
  );
}
