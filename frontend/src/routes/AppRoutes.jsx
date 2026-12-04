import { Route, Routes } from 'react-router-dom';
import { AppShell } from '../layouts/AppShell.jsx';
import { HomePage } from '../pages/HomePage.jsx';
import { NotFoundPage } from '../pages/NotFoundPage.jsx';
import { PageContainer } from '../components/PageContainer.jsx';
import { EmptyState } from '../components/EmptyState.jsx';

function PlannedModulePage({ title, description }) {
  return (
    <PageContainer title={title}>
      <EmptyState title="Planned for Later Phase" description={description} />
    </PageContainer>
  );
}

export function AppRoutes() {
  return (
    <Routes>
      <Route element={<AppShell />}>
        <Route path="/" element={<HomePage />} />
        <Route
          path="/cases"
          element={
            <PlannedModulePage
              title="Supplier Quality Cases"
              description="Case list, complaint intake, and investigation workspace will be built in Phase 1B+."
            />
          }
        />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  );
}
