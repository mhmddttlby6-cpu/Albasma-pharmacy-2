/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, {Suspense, lazy} from 'react';
import {CustomerLayout} from './components/CustomerLayout';
import {SkeletonCard, ToastContainer} from './components/Shared';
import {PharmacyProvider, usePharmacy} from './context/PharmacyContext';
import {HomePage} from './pages/customer/HomePage';

// Lazy-load secondary customer routes
const CatalogPage = lazy(() =>
  import('./pages/customer/CatalogPage').then((m) => ({default: m.CatalogPage})),
);
const CategoryPage = lazy(() =>
  import('./pages/customer/CategoryPage').then((m) => ({default: m.CategoryPage})),
);
const PromoCollectionPage = lazy(() =>
  import('./pages/customer/PromoCollectionPage').then((m) => ({default: m.PromoCollectionPage})),
);
const BrandsPage = lazy(() =>
  import('./pages/customer/BrandsPage').then((m) => ({default: m.BrandsPage})),
);
const ProductDetailPage = lazy(() =>
  import('./pages/customer/ProductDetailPage').then((m) => ({default: m.ProductDetailPage})),
);
const FavoritesPage = lazy(() =>
  import('./pages/customer/FavoritesPage').then((m) => ({default: m.FavoritesPage})),
);
const MyOrdersPage = lazy(() =>
  import('./pages/customer/MyOrdersPage').then((m) => ({default: m.MyOrdersPage})),
);
const CheckoutPage = lazy(() =>
  import('./pages/customer/CheckoutPage').then((m) => ({default: m.CheckoutPage})),
);
const AccountPage = lazy(() =>
  import('./pages/customer/AccountPage').then((m) => ({default: m.AccountPage})),
);
const RequestMedicinePage = lazy(() =>
  import('./pages/customer/RequestMedicinePage').then((m) => ({default: m.RequestMedicinePage})),
);
const ChatPage = lazy(() =>
  import('./pages/customer/ChatPage').then((m) => ({default: m.ChatPage})),
);
const InfoPage = lazy(() =>
  import('./pages/customer/InfoPage').then((m) => ({default: m.InfoPage})),
);

// Lazy-load the entire Admin console so customers never download admin code initially
const AdminAuthGate = lazy(() =>
  import('./components/AdminAuthGate').then((m) => ({default: m.AdminAuthGate})),
);
const AdminLayout = lazy(() =>
  import('./pages/admin/AdminLayout').then((m) => ({default: m.AdminLayout})),
);
const AdminOverview = lazy(() =>
  import('./pages/admin/AdminOverview').then((m) => ({default: m.AdminOverview})),
);
const AdminStorefront = lazy(() =>
  import('./pages/admin/AdminStorefront').then((m) => ({default: m.AdminStorefront})),
);
const AdminProducts = lazy(() =>
  import('./pages/admin/AdminProducts').then((m) => ({default: m.AdminProducts})),
);
const AdminCategories = lazy(() =>
  import('./pages/admin/AdminCategories').then((m) => ({default: m.AdminCategories})),
);
const AdminBrands = lazy(() =>
  import('./pages/admin/AdminBrands').then((m) => ({default: m.AdminBrands})),
);
const AdminPromotions = lazy(() =>
  import('./pages/admin/AdminPromotions').then((m) => ({default: m.AdminPromotions})),
);
const AdminHomeBuilder = lazy(() =>
  import('./pages/admin/AdminHomeBuilder').then((m) => ({default: m.AdminHomeBuilder})),
);
const AdminGallery = lazy(() =>
  import('./pages/admin/AdminGallery').then((m) => ({default: m.AdminGallery})),
);
const AdminInventory = lazy(() =>
  import('./pages/admin/AdminInventory').then((m) => ({default: m.AdminInventory})),
);
const AdminOrders = lazy(() =>
  import('./pages/admin/AdminOrders').then((m) => ({default: m.AdminOrders})),
);
const AdminInquiries = lazy(() =>
  import('./pages/admin/AdminInquiries').then((m) => ({default: m.AdminInquiries})),
);
const AdminChat = lazy(() =>
  import('./pages/admin/AdminChat').then((m) => ({default: m.AdminChat})),
);
const AdminLoyalty = lazy(() =>
  import('./pages/admin/AdminLoyalty').then((m) => ({default: m.AdminLoyalty})),
);
const AdminReports = lazy(() =>
  import('./pages/admin/AdminReports').then((m) => ({default: m.AdminReports})),
);
const AdminSettings = lazy(() =>
  import('./pages/admin/AdminSettings').then((m) => ({default: m.AdminSettings})),
);

function RouteLoadingFallback() {
  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 space-y-6" aria-busy="true">
      <div className="h-7 w-48 rounded-lg skeleton-shimmer" />
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
        <SkeletonCard />
        <SkeletonCard />
        <SkeletonCard />
        <SkeletonCard />
      </div>
    </div>
  );
}

function AdminLoadingFallback() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-[#F7FAFC] text-[#1D6F8A] p-6">
      <div className="flex flex-col items-center gap-3">
        <div className="w-8 h-8 rounded-full border-2 border-[#C3D5E0] border-t-[#1D6F8A] animate-spin" />
        <span className="text-sm font-medium text-[#536878]">جاري تحميل لوحة الإدارة...</span>
      </div>
    </div>
  );
}

function AppShell() {
  const {isAdmin, customerRoute, adminSection, toasts, dismissToast} = usePharmacy();

  if (isAdmin) {
    return (
      <>
        <Suspense fallback={<AdminLoadingFallback />}>
          <AdminAuthGate>
            <AdminLayout>
              <Suspense fallback={<RouteLoadingFallback />}>
                {adminSection === 'overview' && <AdminOverview />}
                {adminSection === 'storefront' && <AdminStorefront />}
                {adminSection === 'products' && <AdminProducts />}
                {adminSection === 'categories' && <AdminCategories />}
                {adminSection === 'brands' && <AdminBrands />}
                {adminSection === 'promotions' && <AdminPromotions />}
                {adminSection === 'home-builder' && <AdminHomeBuilder />}
                {adminSection === 'gallery' && <AdminGallery />}
                {adminSection === 'inventory' && <AdminInventory />}
                {adminSection === 'orders' && <AdminOrders />}
                {adminSection === 'chat' && <AdminChat />}
                {adminSection === 'inquiries' && <AdminInquiries />}
                {adminSection === 'loyalty' && <AdminLoyalty />}
                {adminSection === 'reports' && <AdminReports />}
                {adminSection === 'settings' && <AdminSettings />}
              </Suspense>
            </AdminLayout>
          </AdminAuthGate>
        </Suspense>
        <ToastContainer toasts={toasts} onDismiss={dismissToast} />
      </>
    );
  }

  return (
    <>
      <CustomerLayout>
        <Suspense fallback={<RouteLoadingFallback />}>
          {customerRoute === 'home' && <HomePage />}
          {customerRoute === 'shop' && <CatalogPage />}
          {customerRoute === 'category' && <CategoryPage />}
          {(customerRoute === 'offers' ||
            customerRoute === 'discounts' ||
            customerRoute === 'bundles' ||
            customerRoute === 'events') && (
            <PromoCollectionPage section={customerRoute} />
          )}
          {(customerRoute === 'brands' || customerRoute === 'brand') && <BrandsPage />}
          {customerRoute === 'product' && <ProductDetailPage />}
          {customerRoute === 'favorites' && <FavoritesPage />}
          {customerRoute === 'orders' && <MyOrdersPage />}
          {customerRoute === 'checkout' && <CheckoutPage />}
          {customerRoute === 'account' && <AccountPage />}
          {customerRoute === 'request' && <RequestMedicinePage />}
          {customerRoute === 'chat' && <ChatPage />}
          {customerRoute === 'info' && <InfoPage />}
        </Suspense>
      </CustomerLayout>
      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </>
  );
}

export default function App() {
  return (
    <PharmacyProvider>
      <AppShell />
    </PharmacyProvider>
  );
}
