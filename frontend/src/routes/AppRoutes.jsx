import { Route, Routes } from 'react-router-dom';
import { ProtectedRoute } from '../components/common/ProtectedRoute.jsx';
import { AppLayout } from '../layouts/AppLayout.jsx';
import { Login } from '../pages/Login.jsx';
import { Landing } from '../pages/Landing.jsx';
import { Inbox } from '../pages/Inbox.jsx';
import { MyWork } from '../pages/MyWork.jsx';
import { CustomerPortal } from '../pages/CustomerPortal.jsx';
import { CustomerStatus } from '../pages/CustomerStatus.jsx';
import { Dashboard } from '../pages/Dashboard.jsx';
import { Complaints } from '../pages/Complaints.jsx';
import { ComplaintIntake } from '../pages/ComplaintIntake.jsx';
import { CaseDetails } from '../pages/CaseDetails.jsx';
import { Investigation } from '../pages/Investigation.jsx';
import { EvidenceVault } from '../pages/EvidenceVault.jsx';
import { RootCause } from '../pages/RootCause.jsx';
import { CorrectiveActions } from '../pages/CorrectiveActions.jsx';
import { Approvals } from '../pages/Approvals.jsx';
import { Reports } from '../pages/Reports.jsx';
import { AgentActivity } from '../pages/AgentActivity.jsx';
import { UserManagement } from '../pages/UserManagement.jsx';
import { Organization } from '../pages/Organization.jsx';
import { Billing } from '../pages/Billing.jsx';
import { Settings } from '../pages/Settings.jsx';
import { NotFound } from '../pages/NotFound.jsx';

export function AppRoutes() {
  return (
    <Routes>
      <Route path="/" element={<Landing />} />
      <Route path="/login" element={<Login />} />
      <Route path="/portal/:orgSlug" element={<CustomerPortal />} />
      <Route path="/portal/status/:token" element={<CustomerStatus />} />

      <Route
        element={
          <ProtectedRoute>
            <AppLayout />
          </ProtectedRoute>
        }
      >
        <Route path="/inbox" element={<Inbox />} />
        <Route path="/my-work" element={<MyWork />} />
        <Route
          path="/dashboard"
          element={
            <ProtectedRoute requiredPermission="dashboard.view">
              <Dashboard />
            </ProtectedRoute>
          }
        />
        <Route
          path="/complaints"
          element={
            <ProtectedRoute requiredPermission="cases.view">
              <Complaints />
            </ProtectedRoute>
          }
        />
        <Route
          path="/complaints/new"
          element={
            <ProtectedRoute requiredPermission="cases.create">
              <ComplaintIntake />
            </ProtectedRoute>
          }
        />
        <Route
          path="/cases/:id"
          element={
            <ProtectedRoute requiredPermission="cases.view">
              <CaseDetails />
            </ProtectedRoute>
          }
        />
        <Route
          path="/evidence"
          element={
            <ProtectedRoute requiredPermission="evidence.view">
              <EvidenceVault />
            </ProtectedRoute>
          }
        />
        <Route
          path="/investigations"
          element={
            <ProtectedRoute requiredPermission="cases.view">
              <Investigation />
            </ProtectedRoute>
          }
        />
        <Route
          path="/investigations/:caseId"
          element={
            <ProtectedRoute requiredPermission="cases.view">
              <Investigation />
            </ProtectedRoute>
          }
        />
        <Route
          path="/root-cause"
          element={
            <ProtectedRoute requiredPermission="rca.view">
              <RootCause />
            </ProtectedRoute>
          }
        />
        <Route
          path="/root-cause/:caseId"
          element={
            <ProtectedRoute requiredPermission="rca.view">
              <RootCause />
            </ProtectedRoute>
          }
        />
        <Route
          path="/actions"
          element={
            <ProtectedRoute requiredPermission="actions.view">
              <CorrectiveActions />
            </ProtectedRoute>
          }
        />
        <Route
          path="/actions/:caseId"
          element={
            <ProtectedRoute requiredPermission="actions.view">
              <CorrectiveActions />
            </ProtectedRoute>
          }
        />
        <Route
          path="/approvals"
          element={
            <ProtectedRoute requiredPermission="actions.approve">
              <Approvals />
            </ProtectedRoute>
          }
        />
        <Route
          path="/reports"
          element={
            <ProtectedRoute requiredPermission="reports.view">
              <Reports />
            </ProtectedRoute>
          }
        />
        <Route
          path="/reports/:caseId"
          element={
            <ProtectedRoute requiredPermission="reports.view">
              <Reports />
            </ProtectedRoute>
          }
        />
        <Route
          path="/agent-activity"
          element={
            <ProtectedRoute requiredPermission="cases.view">
              <AgentActivity />
            </ProtectedRoute>
          }
        />
        <Route
          path="/users"
          element={
            <ProtectedRoute requiredPermission="users.view">
              <UserManagement />
            </ProtectedRoute>
          }
        />
        <Route path="/organization" element={<Organization />} />
        <Route path="/billing" element={<Billing />} />
        <Route path="/settings" element={<Settings />} />
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  );
}
