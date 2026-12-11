import { useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { Toaster } from 'sonner';
import { ShowroomProvider } from './store/ShowroomContext';
import { CustomerLayout } from './layouts/CustomerLayout';
import { AdminLayout } from './layouts/AdminLayout';
import { HomeCatalogPage } from './pages/customer/HomeCatalogPage';
import { VehicleDetailPage } from './pages/customer/VehicleDetailPage';
import { SoldGalleryPage } from './pages/customer/SoldGalleryPage';
import { AdminDashboardPage } from './pages/admin/AdminDashboardPage';
import { AdminInventoryPage } from './pages/admin/AdminInventoryPage';
import { AdminVehicleDetailPage } from './pages/admin/AdminVehicleDetailPage';
import { AdminLeadsPage } from './pages/admin/AdminLeadsPage';
import { AdminAnalyticsPage } from './pages/admin/AdminAnalyticsPage';
import { AdminSettingsPage } from './pages/admin/AdminSettingsPage';

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, [pathname]);
  return null;
}

function AppRoutes() {
  return (
    <>
      <ScrollToTop />
      <Routes>
        {/* Customer Digital Showroom */}
        <Route element={<CustomerLayout />}>
          <Route path="/" element={<HomeCatalogPage />} />
          <Route path="/mobil/:slug" element={<VehicleDetailPage />} />
          <Route path="/terjual" element={<SoldGalleryPage />} />
        </Route>

        {/* Admin Showroom Panel (5 Core Routes) */}
        <Route path="/admin" element={<AdminLayout />}>
          <Route index element={<AdminDashboardPage />} />
          <Route path="inventory" element={<AdminInventoryPage />} />
          <Route path="inventory/:id" element={<AdminVehicleDetailPage />} />
          <Route path="leads" element={<AdminLeadsPage />} />
          <Route path="analitik" element={<AdminAnalyticsPage />} />
          <Route path="settings" element={<AdminSettingsPage />} />
          <Route path="*" element={<Navigate to="/admin" replace />} />
        </Route>

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </>
  );
}

export default function App() {
  return (
    <ShowroomProvider>
      <BrowserRouter>
        <AppRoutes />
        <Toaster
          position="top-center"
          offset={{ top: 72 }}
          mobileOffset={{ top: 'calc(4.5rem + env(safe-area-inset-top))' }}
          richColors
          closeButton
        />
      </BrowserRouter>
    </ShowroomProvider>
  );
}
