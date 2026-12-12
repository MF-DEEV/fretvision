import { lazy, Suspense } from 'react'
import { Navigate, Route, Routes, useLocation } from 'react-router'
import { PageTransition } from '@/components/animate-ui/components/page-transition'
import { LibraryLayout } from './app/LibraryLayout'
import { SongPalette } from './app/SongPalette'
import { SongsProvider } from './app/SongsProvider'
import LibraryPage from './library/LibraryPage'

// the camera screen pulls in the vision code, so it loads on first visit
const PracticePage = lazy(() => import('./practice/PracticePage'))

export default function App() {
  const { pathname } = useLocation()
  // switching songs keeps the practice screen (and the camera) mounted
  const pageKey = pathname.startsWith('/practice/') ? 'practice' : pathname

  return (
    <SongsProvider>
      <SongPalette>
        <PageTransition
          effect="slide"
          pageKey={pageKey}
          className="h-svh overflow-hidden"
        >
          <Routes>
            <Route element={<LibraryLayout />}>
              <Route index element={<LibraryPage />} />
            </Route>
            <Route
              path="/practice/:songId"
              element={
                <Suspense fallback={null}>
                  <PracticePage />
                </Suspense>
              }
            />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </PageTransition>
      </SongPalette>
    </SongsProvider>
  )
}
