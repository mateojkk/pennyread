import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { KeyWayProvider } from '@ckb-keyway/react';
import { KEYWAY_APP_ID } from './config/keyway';
import { AppProvider, useApp } from './context/AppContext';
import { KeyWayBridge } from './services/KeyWayBridge';
import { keywayApprovalHandlers } from './services/keywayApprovals';
import { KeyWayApprovalOverlay } from './components/overlays/KeyWayApprovalOverlay';
import { Layout } from './components/Layout';
import { LandingPage } from './pages/LandingPage';
import { LoginPage } from './pages/LoginPage';
import { ExplorePage } from './pages/ExplorePage';
import { PiecePage } from './pages/PiecePage';
import { LiveChatPage } from './pages/LiveChatPage';
import { ReceiptsPage } from './pages/ReceiptsPage';
import { ReceiptDetailPage } from './pages/ReceiptDetailPage';
import { PublishPage } from './pages/PublishPage';
import { PublisherDashboardPage } from './pages/PublisherDashboardPage';
import { AuthorChatPage } from './pages/AuthorChatPage';
import { ProfilePage } from './pages/ProfilePage';
import { AuthorProfilePage } from './pages/AuthorProfilePage';
import { SettingsPage } from './pages/SettingsPage';

function AppShellWithKeyWay() {
  const { theme } = useApp();

  return (
    <KeyWayProvider
      appId={KEYWAY_APP_ID}
      appName="Pennyread"
      theme={theme}
      fiberNode="hosted"
      {...keywayApprovalHandlers}
    >
      <KeyWayBridge />
      <KeyWayApprovalOverlay />
      <Layout>
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/explore" element={<ExplorePage />} />
          <Route path="/piece/:id" element={<PiecePage />} />
          <Route path="/chat/:id" element={<LiveChatPage />} />
          <Route path="/receipts" element={<ReceiptsPage />} />
          <Route path="/receipts/:id" element={<ReceiptDetailPage />} />
          <Route path="/publish" element={<PublishPage />} />
          <Route path="/earnings" element={<PublisherDashboardPage />} />
          <Route path="/dashboard" element={<Navigate to="/earnings" replace />} />
          <Route path="/author/chat/:id" element={<AuthorChatPage />} />
          <Route path="/profile" element={<ProfilePage />} />
          <Route path="/author/:name" element={<AuthorProfilePage />} />
          <Route path="/settings" element={<SettingsPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Layout>
    </KeyWayProvider>
  );
}

export function App() {
  return (
    <BrowserRouter>
      <AppProvider>
        <AppShellWithKeyWay />
      </AppProvider>
    </BrowserRouter>
  );
}

export default App;
