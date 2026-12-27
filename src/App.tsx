/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import {CustomerLayout} from './components/CustomerLayout';
import {ToastContainer} from './components/Shared';
import {PharmacyProvider, usePharmacy} from './context/PharmacyContext';
import {AdminBrands} from './pages/admin/AdminBrands';
import {AdminCategories} from './pages/admin/AdminCategories';
import {AdminHomeBuilder} from './pages/admin/AdminHomeBuilder';
import {AdminInquiries} from './pages/admin/AdminInquiries';
import {AdminInventory} from './pages/admin/AdminInventory';
import {AdminLayout} from './pages/admin/AdminLayout';
import {AdminLoyalty} from './pages/admin/AdminLoyalty';
import {AdminOrders} from './pages/admin/AdminOrders';
import {AdminOverview} from './pages/admin/AdminOverview';
import {AdminProducts} from './pages/admin/AdminProducts';
import {AdminPromotions} from './pages/admin/AdminPromotions';
import {AdminReports} from './pages/admin/AdminReports';
import {AdminSettings} from './pages/admin/AdminSettings';
import {AccountPage} from './pages/customer/AccountPage';
import {BrandsPage} from './pages/customer/BrandsPage';
import {CatalogPage} from './pages/customer/CatalogPage';
import {CheckoutPage} from './pages/customer/CheckoutPage';
import {FavoritesPage} from './pages/customer/FavoritesPage';
import {HomePage} from './pages/customer/HomePage';
import {InfoPage} from './pages/customer/InfoPage';
import {MyOrdersPage} from './pages/customer/MyOrdersPage';
import {ProductDetailPage} from './pages/customer/ProductDetailPage';
import {RequestMedicinePage} from './pages/customer/RequestMedicinePage';

function AppShell() {
  const {isAdmin, customerRoute, adminSection, toasts, dismissToast} = usePharmacy();

  if (isAdmin) {
    return (
      <>
        <AdminLayout>
          {adminSection === 'overview' && <AdminOverview />}
          {adminSection === 'products' && <AdminProducts />}
          {adminSection === 'categories' && <AdminCategories />}
          {adminSection === 'brands' && <AdminBrands />}
          {adminSection === 'promotions' && <AdminPromotions />}
          {adminSection === 'home-builder' && <AdminHomeBuilder />}
          {adminSection === 'inventory' && <AdminInventory />}
          {adminSection === 'orders' && <AdminOrders />}
          {adminSection === 'inquiries' && <AdminInquiries />}
          {adminSection === 'loyalty' && <AdminLoyalty />}
          {adminSection === 'reports' && <AdminReports />}
          {adminSection === 'settings' && <AdminSettings />}
        </AdminLayout>
        <ToastContainer toasts={toasts} onDismiss={dismissToast} />
      </>
    );
  }

  return (
    <>
      <CustomerLayout>
        {customerRoute === 'home' && <HomePage />}
        {customerRoute === 'shop' && <CatalogPage />}
        {(customerRoute === 'brands' || customerRoute === 'brand') && <BrandsPage />}
        {customerRoute === 'product' && <ProductDetailPage />}
        {customerRoute === 'favorites' && <FavoritesPage />}
        {customerRoute === 'orders' && <MyOrdersPage />}
        {customerRoute === 'checkout' && <CheckoutPage />}
        {customerRoute === 'account' && <AccountPage />}
        {customerRoute === 'request' && <RequestMedicinePage />}
        {customerRoute === 'info' && <InfoPage />}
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
