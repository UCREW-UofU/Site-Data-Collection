import { lazy, Suspense } from 'react'
import { BrowserRouter, Navigate, Route, Routes, useParams } from 'react-router-dom'
import { ErrorBoundary } from '@/app/ErrorBoundary'
import { SettingsProvider } from '@/app/settings'
import { ToastProvider } from '@/ui/toast'
import { UpdatePrompt } from '@/app/UpdatePrompt'
import { LandingScreen } from '@/screens/LandingScreen'
import { SitesScreen } from '@/screens/SitesScreen'
import { DashboardScreen } from '@/screens/DashboardScreen'
import { SystemsBoardScreen } from '@/screens/SystemsBoardScreen'
import { SystemScreen } from '@/screens/SystemScreen'
import { NewObservationScreen } from '@/screens/NewObservationScreen'
import { ObservationDetailScreen } from '@/screens/ObservationDetailScreen'
import { BrowseScreen } from '@/screens/BrowseScreen'
import { SiteSetupScreen } from '@/screens/SiteSetupScreen'
import { StorageScreen } from '@/screens/StorageScreen'
import { SettingsScreen } from '@/screens/SettingsScreen'
import { SystemSheetScreen } from '@/screens/SystemSheetScreen'

// ZIP + spreadsheet code (jszip, write-excel-file) is only needed here — split it out.
const ExportScreen = lazy(() =>
  import('@/screens/ExportScreen').then((m) => ({ default: m.ExportScreen })),
)
const MergeScreen = lazy(() =>
  import('@/screens/MergeScreen').then((m) => ({ default: m.MergeScreen })),
)

function SiteIndexRedirect({ to = 'dashboard' }: { to?: 'dashboard' | 'board' }) {
  const { siteId } = useParams()
  return <Navigate to={`/sites/${siteId}/${to}`} replace />
}

function Loading() {
  return (
    <div className="flex h-full items-center justify-center p-16 text-[var(--text-3)]">
      Loading…
    </div>
  )
}

export default function App() {
  return (
    <ErrorBoundary>
      <SettingsProvider>
        <ToastProvider>
          <BrowserRouter basename={import.meta.env.BASE_URL}>
            <Suspense fallback={<Loading />}>
              <Routes>
                <Route path="/" element={<LandingScreen />} />
                <Route path="/assessments" element={<SitesScreen />} />
                <Route path="/profile" element={<SettingsScreen />} />
                <Route path="/settings" element={<Navigate to="/profile" replace />} />
                <Route path="/storage" element={<StorageScreen />} />
                <Route path="/merge" element={<MergeScreen />} />
                <Route path="/sites/:siteId" element={<SiteIndexRedirect />} />
                <Route path="/sites/:siteId/dashboard" element={<DashboardScreen />} />
                <Route path="/sites/:siteId/observe" element={<SiteIndexRedirect to="board" />} />
                <Route path="/sites/:siteId/board" element={<SystemsBoardScreen />} />
                <Route path="/sites/:siteId/browse" element={<BrowseScreen />} />
                <Route path="/sites/:siteId/setup" element={<SiteSetupScreen />} />
                <Route path="/sites/:siteId/system-sheet" element={<SystemSheetScreen />} />
                <Route path="/sites/:siteId/export" element={<ExportScreen />} />
                <Route path="/sites/:siteId/systems/:systemId" element={<SystemScreen />} />
                <Route
                  path="/sites/:siteId/systems/:systemId/new"
                  element={<NewObservationScreen />}
                />
                <Route
                  path="/sites/:siteId/observations/:observationId"
                  element={<ObservationDetailScreen />}
                />
                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </Suspense>
          </BrowserRouter>
          <UpdatePrompt />
        </ToastProvider>
      </SettingsProvider>
    </ErrorBoundary>
  )
}
