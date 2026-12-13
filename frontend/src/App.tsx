import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppProvider } from './context/AppContext';
import { Layout } from './components/Layout';
import { LandingPage } from './pages/LandingPage';
import { ExplorePage } from './pages/ExplorePage';
import { PiecePage } from './pages/PiecePage';
import { LiveChatPage } from './pages/LiveChatPage';
import { ReceiptsPage } from './pages/ReceiptsPage';
import { ReceiptDetailPage } from './pages/ReceiptDetailPage';
import { PublishPage } from './pages/PublishPage';
import { PublisherDashboardPage } from './pages/PublisherDashboardPage';
import { AuthorChatPage } from './pages/AuthorChatPage';

export function App() {
  return (
    <BrowserRouter>
      <AppProvider>
        <Layout>
          <Routes>
            <Route path="/" element={<LandingPage />} />
            <Route path="/explore" element={<ExplorePage />} />
            <Route path="/piece/:id" element={<PiecePage />} />
            <Route path="/chat/:id" element={<LiveChatPage />} />
            <Route path="/receipts" element={<ReceiptsPage />} />
            <Route path="/receipts/:id" element={<ReceiptDetailPage />} />
            <Route path="/publish" element={<PublishPage />} />
            <Route path="/dashboard" element={<PublisherDashboardPage />} />
            <Route path="/author/chat/:id" element={<AuthorChatPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Layout>
      </AppProvider>
    </BrowserRouter>
  );
}

export default App;
