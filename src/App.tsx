import { ConvexProvider, ConvexReactClient } from "convex/react";
import { BrowserRouter, Navigate, Route, Routes, useParams } from "react-router-dom";
import HostLaunchPage from "./pages/HostLaunchPage";
import GuestRoomPage from "./pages/GuestRoomPage";
import MatchesChatPage from "./pages/MatchesChatPage";
import HostDashboardPage from "./pages/HostDashboardPage";

const convexUrl = import.meta.env.VITE_CONVEX_URL as string;
const convex = new ConvexReactClient(convexUrl);

function MissingSlugFallback() {
  const { eventSlug } = useParams();
  return <Navigate to={eventSlug ? `/e/${eventSlug}` : "/"} replace />;
}

export default function App() {
  return (
    <ConvexProvider client={convex}>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<HostLaunchPage />} />
          <Route path="/e/:eventSlug" element={<GuestRoomPage />} />
          <Route path="/e/:eventSlug/matches" element={<MatchesChatPage />} />
          <Route path="/e/:eventSlug/host" element={<HostDashboardPage />} />
          <Route path="*" element={<MissingSlugFallback />} />
        </Routes>
      </BrowserRouter>
    </ConvexProvider>
  );
}