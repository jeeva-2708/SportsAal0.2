import React, { useState, useEffect, Suspense, lazy } from 'react';
import { Routes, Route, Navigate, useLocation } from 'react-router-dom';
import Header from './sections/Header/Header.jsx';
import Footer from './sections/Footer/Footer.jsx';
import HomePage from './pages/Home/HomePage.jsx';
import ServiceDetail from './pages/ServiceDetail/ServiceDetail.jsx';
import AtmosphericMist from './components/common/AtmosphericMist/AtmosphericMist.jsx';
import CinematicIntro from './components/common/CinematicIntro/CinematicIntro.jsx';
import ScrollToTop from './components/common/ScrollToTop/ScrollToTop.jsx';
import { SiteDataProvider } from './context/SiteDataContext.jsx';

const AdminLogin = lazy(() => import('./pages/Admin/AdminLogin.jsx'));
const AdminLayout = lazy(() => import('./pages/Admin/AdminLayout.jsx'));
const AdminDashboard = lazy(() => import('./pages/Admin/AdminDashboard.jsx'));
const AdminServices = lazy(() => import('./pages/Admin/AdminServices.jsx'));
const AdminServiceItems = lazy(() => import('./pages/Admin/AdminServiceItems.jsx'));
const AdminGallery = lazy(() => import('./pages/Admin/AdminGallery.jsx'));
const AdminSections = lazy(() => import('./pages/Admin/AdminSections.jsx'));
const AdminInquiries = lazy(() => import('./pages/Admin/AdminInquiries.jsx'));

const AuctionIndexPage = lazy(() => import('./pages/Auction/AuctionIndexPage.jsx'));
const AuctionOwnerPage = lazy(() => import('./pages/Auction/AuctionOwnerPage.jsx'));
const AuctionOrganizerPage = lazy(() => import('./pages/Auction/AuctionOrganizerPage.jsx'));
const AuctionAdminPage = lazy(() => import('./pages/Auction/AuctionAdminPage.jsx'));
const AuctionScreenPage = lazy(() => import('./pages/Auction/AuctionScreenPage.jsx'));
const AuctionOverlayPage = lazy(() => import('./pages/Auction/AuctionOverlayPage.jsx'));
const AuctionTeamsPage = lazy(() => import('./pages/Auction/AuctionTeamsPage.jsx'));

const ScoreStudioPage = lazy(() => import('./pages/Score/ScoreStudioPage.jsx'));
const ScoreLoginPage = lazy(() => import('./pages/Score/ScoreLoginPage.jsx'));
const ScoreAdminLoginPage = lazy(() => import('./pages/Score/ScoreAdminLoginPage.jsx'));
const ScoreAdminPage = lazy(() => import('./pages/Score/ScoreAdminPage.jsx'));
const ScoreScorerPage = lazy(() => import('./pages/Score/ScoreScorerPage.jsx'));
const ScoreOverlayPage = lazy(() => import('./pages/Score/ScoreOverlayPage.jsx'));
const ScoreFxPreviewPage = lazy(() => import('./pages/Score/ScoreFxPreviewPage.jsx'));
const ScoreManagePage = lazy(() => import('./pages/Score/ScoreManagePage.jsx'));
const ScoreWatchPage = lazy(() => import('./pages/Score/ScoreWatchPage.jsx'));
const ScoreFindPage = lazy(() => import('./pages/Score/ScoreFindPage.jsx'));

function AppRoutes() {
  const location = useLocation();
  const isAdminRoute =
    location.pathname.startsWith('/admin-login') ||
    location.pathname.startsWith('/admin-portal');
  const isAuctionRoute = location.pathname.startsWith('/auction');
  const isScoreRoute = location.pathname.startsWith('/score');
  const skipIntroForDeepLink =
    isAdminRoute ||
    isAuctionRoute ||
    isScoreRoute ||
    location.pathname.startsWith('/services/') ||
    location.pathname.startsWith('/venues') ||
    location.pathname.startsWith('/venue-booking') ||
    (location.hash && location.hash !== '#hero');

  const [introComplete, setIntroComplete] = useState(skipIntroForDeepLink);

  useEffect(() => {
    if (skipIntroForDeepLink && !introComplete) {
      setIntroComplete(true);
      document.body.classList.remove('intro-scroll-lock');
    }
  }, [skipIntroForDeepLink, introComplete]);

  if (isAdminRoute) {
    return (
      <Suspense fallback={<div style={{ minHeight: '100vh', background: '#050505', color: '#fff', display: 'grid', placeItems: 'center' }}>loading....</div>}>
        <Routes>
          <Route path="/admin-login" element={<AdminLogin />} />
          <Route path="/admin-login/*" element={<Navigate to="/admin-portal/dashboard" replace />} />
          <Route path="/admin-portal" element={<AdminLayout />}>
            <Route index element={<Navigate to="/admin-portal/dashboard" replace />} />
            <Route path="dashboard" element={<AdminDashboard />} />
            <Route path="services" element={<AdminServices />} />
            <Route path="service-items" element={<AdminServiceItems />} />
            <Route path="gallery" element={<AdminGallery />} />
            <Route path="sections/:sectionKey" element={<AdminSections />} />
            <Route path="inquiries" element={<AdminInquiries />} />
            <Route path="security" element={<Navigate to="/admin-portal/dashboard" replace />} />
            <Route path="*" element={<Navigate to="/admin-portal/dashboard" replace />} />
          </Route>
        </Routes>
      </Suspense>
    );
  }

  if (isAuctionRoute) {
    return (
      <Suspense fallback={null}>
        <Routes>
          <Route path="/auction" element={<AuctionIndexPage />} />
          <Route path="/auction/owner" element={<AuctionOwnerPage />} />
          <Route path="/auction/:leagueSlug/organizer/:key" element={<AuctionOrganizerPage />} />
          <Route path="/auction/:leagueSlug/admin/:key" element={<AuctionAdminPage />} />
          <Route path="/auction/:leagueSlug/teams" element={<AuctionTeamsPage />} />
          <Route path="/auction/:leagueSlug/screen" element={<AuctionScreenPage />} />
          <Route path="/auction/:leagueSlug/overlay" element={<AuctionOverlayPage />} />
          <Route path="/auction/organizer" element={<AuctionOrganizerPage />} />
          <Route path="/auction/admin" element={<AuctionAdminPage />} />
          <Route path="/auction/teams" element={<AuctionTeamsPage />} />
          <Route path="/auction/screen" element={<AuctionScreenPage />} />
          <Route path="/auction/overlay" element={<AuctionOverlayPage />} />
          <Route path="/auction/*" element={<Navigate to="/auction" replace />} />
        </Routes>
      </Suspense>
    );
  }

  if (isScoreRoute) {
    return (
      <Suspense fallback={null}>
        <Routes>
          <Route path="/score" element={<ScoreStudioPage />} />
          <Route path="/score/login" element={<ScoreLoginPage />} />
          <Route path="/score/admin-login" element={<ScoreAdminLoginPage />} />
          <Route path="/score/admin" element={<ScoreAdminPage />} />
          <Route path="/score/scorer" element={<ScoreScorerPage />} />
          <Route path="/score/overlay" element={<ScoreOverlayPage />} />
          <Route path="/score/overlay/:streamKey" element={<ScoreOverlayPage />} />
          <Route path="/score/fx-preview" element={<ScoreFxPreviewPage />} />
          <Route path="/score/manage" element={<ScoreManagePage />} />
          <Route path="/score/watch" element={<ScoreWatchPage />} />
          <Route path="/score/find" element={<ScoreFindPage />} />
          <Route path="/score/*" element={<Navigate to="/score" replace />} />
        </Routes>
      </Suspense>
    );
  }

  return (
    <div className="app-root">
      {!introComplete && (
        <CinematicIntro onComplete={() => setIntroComplete(true)} />
      )}
      <AtmosphericMist />
      <ScrollToTop />
      <Header />
      <Routes>
        <Route path="/" element={<HomePage introComplete={introComplete} />} />
        <Route
          path="/services/venue-management"
          element={<ServiceDetail forcedSlug="venue-management" />}
        />
        <Route
          path="/venues"
          element={<ServiceDetail forcedSlug="venue-management" />}
        />
        <Route
          path="/venue-booking"
          element={<ServiceDetail forcedSlug="venue-management" />}
        />
        <Route path="/services/:slug" element={<ServiceDetail />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      <Footer />
    </div>
  );
}

export default function App() {
  return (
    <SiteDataProvider>
      <AppRoutes />
    </SiteDataProvider>
  );
}
