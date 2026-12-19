import { lazy, Suspense } from 'react';
import { Route, Routes } from 'react-router-dom';
import { Layout, RequireAuth } from './components/layout/Layout';
import { Spinner } from './components/ui';
import { RequireStaff } from './pages/admin/guard';
import Home from './pages/Home';

// Route-level code splitting keeps the first load fast.
const BuyCars = lazy(() => import('./pages/BuyCars'));
const Brands = lazy(() => import('./pages/Brands'));
const CarDetail = lazy(() => import('./pages/CarDetail'));
const Compare = lazy(() => import('@/pages/Compare'));
const SellCar = lazy(() => import('./pages/SellCar'));
const Auth = lazy(() => import('./pages/Auth'));
const ResetPassword = lazy(() => import('./pages/ResetPassword'));
const ConfirmEmail = lazy(() => import('./pages/ConfirmEmail'));
const Dashboard = lazy(() => import('./pages/Dashboard'));
const Valuation = lazy(() => import('./pages/Valuation'));
const Finance = lazy(() => import('./pages/Finance'));
const Parts = lazy(() => import('./pages/Parts'));
const AdminLayout = lazy(() => import('./pages/admin/AdminLayout'));
const AdminLogin = lazy(() => import('./pages/admin/AdminLogin'));
const AdminDashboard = lazy(() => import('./pages/admin/Dashboard'));
const AdminCars = lazy(() => import('./pages/admin/Cars'));
const AdminCarEditor = lazy(() => import('./pages/admin/CarEditor'));
const AdminApprovals = lazy(() => import('./pages/admin/Approvals'));
const AdminCategories = lazy(() => import('./pages/admin/Categories'));
const AdminCustomers = lazy(() => import('./pages/admin/Customers'));
const AdminEnquiries = lazy(() => import('./pages/admin/Enquiries'));
const AdminCrm = lazy(() => import('./pages/admin/Crm'));
const AdminPlates = lazy(() => import('./pages/admin/Plates'));
const AdminSales = lazy(() => import('./pages/admin/Sales'));
const AdminWebsite = lazy(() => import('./pages/admin/Website'));
const AdminSettings = lazy(() => import('./pages/admin/Settings'));
const AdminParts = lazy(() => import('./pages/admin/PartsReports').then((m) => ({ default: m.PartsPanel })));
const AdminReports = lazy(() => import('./pages/admin/PartsReports').then((m) => ({ default: m.ReportsPanel })));
const Static = lazy(() => import('./pages/Static'));

export default function App() {
  return (
    <Suspense fallback={<Spinner />}>
      <Routes>
        {/* Control Room: separate layout, staff only (enforced again by RLS in the database). */}
        <Route path="admin/login" element={<AdminLogin />} />
        <Route path="admin" element={<AdminLayout />}>
          <Route index element={<AdminDashboard />} />
          <Route path="cars" element={<RequireStaff perm="cars"><AdminCars /></RequireStaff>} />
          <Route path="cars/new" element={<RequireStaff perm="cars"><AdminCarEditor /></RequireStaff>} />
          <Route path="cars/:id" element={<RequireStaff perm="cars"><AdminCarEditor /></RequireStaff>} />
          <Route path="approvals" element={<RequireStaff perm="cars"><AdminApprovals /></RequireStaff>} />
          <Route path="categories" element={<RequireStaff perm="categories"><AdminCategories /></RequireStaff>} />
          <Route path="customers" element={<RequireStaff perm="customers"><AdminCustomers /></RequireStaff>} />
          <Route path="enquiries" element={<RequireStaff perm="enquiries"><AdminEnquiries /></RequireStaff>} />
          <Route path="plates" element={<RequireStaff perm="cars"><AdminPlates /></RequireStaff>} />
          <Route path="crm" element={<RequireStaff perm="enquiries"><AdminCrm /></RequireStaff>} />
          <Route path="sales" element={<RequireStaff perm="enquiries"><AdminSales /></RequireStaff>} />
          <Route path="website" element={<RequireStaff perm="website"><AdminWebsite /></RequireStaff>} />
          <Route path="parts" element={<RequireStaff perm="cars"><AdminParts /></RequireStaff>} />
          <Route path="reports" element={<RequireStaff perm="cars"><AdminReports /></RequireStaff>} />
          <Route path="settings" element={<AdminSettings />} />
          <Route path="*" element={<AdminDashboard />} />
        </Route>
        <Route element={<Layout />}>
          <Route index element={<Home />} />
          <Route path="cars" element={<BuyCars />} />
          <Route path="new-cars" element={<BuyCars condition="new" />} />
          <Route path="cars/:id" element={<CarDetail />} />
          <Route path="compare" element={<Compare />} />
          <Route path="delete-account" element={<Static page="delete-account" />} />
          <Route path="brands" element={<Brands />} />
          <Route path="brands/:make" element={<BuyCars />} />
          <Route path="body/:body" element={<BuyCars />} />
          <Route path="budget/:budget" element={<BuyCars />} />
          <Route path="sell" element={<SellCar />} />
          <Route path="sell/edit/:id" element={<RequireAuth><SellCar /></RequireAuth>} />
          <Route path="login" element={<Auth mode="login" />} />
          <Route path="signup" element={<Auth mode="signup" />} />
          <Route path="forgot-password" element={<Auth mode="forgot" />} />
          <Route path="reset-password" element={<ResetPassword />} />
          <Route path="auth/confirm" element={<ConfirmEmail />} />
          <Route path="dashboard/*" element={<RequireAuth><Dashboard /></RequireAuth>} />
          <Route path="valuation" element={<Valuation />} />
          <Route path="finance" element={<Finance />} />
          <Route path="parts" element={<Parts />} />
          <Route path="parts/enquiry" element={<Parts view="enquiry" />} />
          <Route path="parts/:id" element={<Parts view="detail" />} />
          <Route path="about" element={<Static page="about" />} />
          <Route path="contact" element={<Static page="contact" />} />
          <Route path="faqs" element={<Static page="faqs" />} />
          <Route path="terms" element={<Static page="terms" />} />
          <Route path="privacy" element={<Static page="privacy" />} />
          <Route path="refund-policy" element={<Static page="refund" />} />
          <Route path="*" element={<Static page="404" />} />
        </Route>
      </Routes>
    </Suspense>
  );
}
