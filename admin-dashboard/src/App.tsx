import { Toaster as Sonner } from "@/components/ui/sonner";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import AdsManager from "./pages/AdsManager";
import Analytics from "./pages/Analytics";
import CampaignCommander from "./pages/CampaignCommander";
import { api } from "./lib/api";
import Configuration from "./pages/Configuration";
import Dashboard from "./pages/Dashboard";
import DatabaseExplorer from "./pages/DatabaseExplorer";
import DrugMaster from "./pages/DrugMaster";
import FeedbackHub from "./pages/FeedbackHub";
import Index from "./pages/Index";
import Login from "./pages/Login";
import Monetization from "./pages/Monetization";
import NotFound from "./pages/NotFound";
import SubscriptionManagement from "./pages/SubscriptionManagement";
import SubscriptionPlans from "./pages/SubscriptionPlans";
import SystemWatch from "./pages/SystemWatch";
import UserIntelligence from "./pages/UserIntelligence";

const queryClient = new QueryClient();

const App = () => {
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(false);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  useEffect(() => {
    // Validate the stored key against the worker instead of trusting a
    // client-side password baked into the bundle.
    let cancelled = false;
    (async () => {
      const adminKey = localStorage.getItem("admin_key");
      if (adminKey) {
        try {
          await api.verifyKey(adminKey);
          if (!cancelled) setIsAuthenticated(true);
        } catch {
          localStorage.removeItem("admin_key");
        }
      }
      if (!cancelled) setIsLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  if (isLoading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="text-muted-foreground">Loading...</div>
      </div>
    );
  }

  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <Toaster />
        <Sonner />
        <BrowserRouter>
          <Routes>
            <Route
              path="/login"
              element={
                isAuthenticated ? (
                  <Navigate to="/" replace />
                ) : (
                  <Login onLoginSuccess={() => setIsAuthenticated(true)} />
                )
              }
            />
            <Route
              path="/"
              element={
                isAuthenticated ? <Index /> : <Navigate to="/login" replace />
              }
            />
            <Route
              path="/dashboard"
              element={
                isAuthenticated ? <Dashboard /> : <Navigate to="/login" replace />
              }
            />
            <Route
              path="/drugs"
              element={
                isAuthenticated ? <DrugMaster /> : <Navigate to="/login" replace />
              }
            />
            <Route
              path="/analytics"
              element={
                isAuthenticated ? <Analytics /> : <Navigate to="/login" replace />
              }
            />
            <Route
              path="/monetization"
              element={
                isAuthenticated ? <Monetization /> : <Navigate to="/login" replace />
              }
            />
            <Route
              path="/ads"
              element={
                isAuthenticated ? <AdsManager /> : <Navigate to="/login" replace />
              }
            />
            <Route
              path="/configuration"
              element={
                isAuthenticated ? <Configuration /> : <Navigate to="/login" replace />
              }
            />
            <Route
              path="/user-intelligence"
              element={
                isAuthenticated ? <UserIntelligence /> : <Navigate to="/login" replace />
              }
            />
            <Route
              path="/users"
              element={
                isAuthenticated ? <UserIntelligence /> : <Navigate to="/login" replace />
              }
            />
            <Route
              path="/subscriptions"
              element={
                isAuthenticated ? <SubscriptionManagement /> : <Navigate to="/login" replace />
              }
            />
            <Route
              path="/subscription-plans"
              element={
                isAuthenticated ? <SubscriptionPlans /> : <Navigate to="/login" replace />
              }
            />
            <Route
              path="/notifications"
              element={
                isAuthenticated ? <CampaignCommander /> : <Navigate to="/login" replace />
              }
            />
            <Route
              path="/campaigns"
              element={
                isAuthenticated ? <CampaignCommander /> : <Navigate to="/login" replace />
              }
            />
            <Route
              path="/feedback"
              element={
                isAuthenticated ? <FeedbackHub /> : <Navigate to="/login" replace />
              }
            />
            <Route
              path="/system"
              element={
                isAuthenticated ? <SystemWatch /> : <Navigate to="/login" replace />
              }
            />
            <Route
              path="/database"
              element={
                isAuthenticated ? <DatabaseExplorer /> : <Navigate to="/login" replace />
              }
            />
            <Route path="*" element={<NotFound />} />
          </Routes>
        </BrowserRouter>
      </TooltipProvider>
    </QueryClientProvider>
  );
};

export default App;
