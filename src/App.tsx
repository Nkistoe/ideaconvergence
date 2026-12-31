import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";

import { Toaster as Sonner } from "@/components/ui/sonner";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import ActivityPage from "@/pages/Activity";
import Approvals from "@/pages/Approvals";
import Dashboard from "@/pages/Dashboard";
import OmniAI from "@/pages/OmniAI";
import OmniFlow from "@/pages/OmniFlow";
import OmniIDE from "@/pages/OmniIDE";
import Settings from "@/pages/Settings";

const queryClient = new QueryClient();

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<Dashboard />} />
          <Route path="/ide" element={<OmniIDE />} />
          <Route path="/ide/:projectId" element={<OmniIDE />} />
          <Route path="/ai" element={<OmniAI />} />
          <Route path="/flow" element={<OmniFlow />} />
          <Route path="/approvals" element={<Approvals />} />
          <Route path="/activity" element={<ActivityPage />} />
          <Route path="/settings" element={<Settings />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
