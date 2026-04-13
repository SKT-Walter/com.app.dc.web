import { Navigate, Outlet, RouterProvider, createBrowserRouter, useLocation } from "react-router-dom";
import { I18nProvider } from "./lib/i18n";
import { AppLayout } from "./layout/AppLayout";
import { DashboardPage } from "./pages/DashboardPage";
import { SelectionPage } from "./pages/SelectionPage";
import { BacktestPage } from "./pages/BacktestPage";
import { BacktestDetailPage } from "./pages/BacktestDetailPage";
import { ReviewPage } from "./pages/ReviewPage";
import { ReviewDetailPage } from "./pages/ReviewDetailPage";
import { StrategyGeneratePage } from "./pages/StrategyGeneratePage";
import { LoginPage } from "./pages/LoginPage";
import { isAuthed } from "./lib/auth";

const basename = import.meta.env.VITE_APP_BASE || "/web";

function AuthGate() {
  const location = useLocation();
  if (!isAuthed()) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }
  return <Outlet />;
}

const router = createBrowserRouter(
  [
    { path: "/login", element: <LoginPage /> },
    {
      element: <AuthGate />,
      children: [
        {
          path: "/",
          element: <AppLayout />,
          children: [
            { index: true, element: <Navigate to="dashboard" replace /> },
            { path: "dashboard", element: <DashboardPage /> },
            { path: "selection", element: <SelectionPage /> },
            { path: "backtest", element: <BacktestPage /> },
            { path: "backtest/:taskId", element: <BacktestDetailPage /> },
            { path: "review", element: <ReviewPage /> },
            { path: "review/:date", element: <ReviewDetailPage /> },
            { path: "strategy-generate", element: <StrategyGeneratePage /> },
          ],
        },
      ],
    },
  ],
  { basename },
);

export default function App() {
  return (
    <I18nProvider>
      <RouterProvider router={router} />
    </I18nProvider>
  );
}
