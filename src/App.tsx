import { Navigate, Outlet, RouterProvider, createBrowserRouter, useLocation } from "react-router-dom";
import { AppLayout } from "./layout/AppLayout";
import { LoginPage } from "./pages/LoginPage";
import { isAuthed } from "./lib/auth";
import { WorkbenchGeneratePage } from "./pages/workbench/GeneratePage";
import { WorkbenchBacktestPage } from "./pages/workbench/BacktestPage";
import { WorkbenchLivePage } from "./pages/workbench/LivePage";
import { WorkbenchReviewPage } from "./pages/workbench/ReviewPage";
import { WorkbenchSystemPage } from "./pages/workbench/SystemPage";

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
            { index: true, element: <Navigate to="generate" replace /> },
            { path: "generate", element: <WorkbenchGeneratePage /> },
            { path: "backtest", element: <WorkbenchBacktestPage /> },
            { path: "live", element: <WorkbenchLivePage /> },
            { path: "review", element: <WorkbenchReviewPage /> },
            { path: "system", element: <WorkbenchSystemPage /> },
            { path: "dashboard", element: <Navigate to="/system" replace /> },
            { path: "selection", element: <Navigate to="/live" replace /> },
            { path: "strategy-generate", element: <Navigate to="/generate" replace /> },
          ],
        },
      ],
    },
  ],
  { basename },
);

export default function App() {
  return <RouterProvider router={router} />;
}
