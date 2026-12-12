import { lazy, Suspense, useEffect } from 'react'
import { Navigate, Route, Routes, useLocation } from 'react-router'
import { PageTransition } from '@/components/animate-ui/components/page-transition'
import { BootDone } from './app/BrandMark'
import { LibraryLayout } from './app/LibraryLayout'
import { SongPalette } from './app/SongPalette'
import { SongsProvider } from './app/SongsProvider'
import LibraryPage from './library/LibraryPage'

// the camera screen pulls in the vision code, so it is a separate chunk
const loadPractice = () => import('./practice/PracticePage')
const PracticePage = lazy(loadPractice)

export default function App() {
  const { pathname } = useLocation()
  // switching songs keeps the practice screen (and the camera) mounted
  const pageKey = pathname.startsWith('/practice/') ? 'practice' : pathname

  // fetch the chunk while the library is idle, so opening a song never waits
  useEffect(() => {
    const id = setTimeout(() => void loadPractice(), 800)
    return () => clearTimeout(id)
  }, [])

  return (
    <SongsProvider>
      <SongPalette>
        {/* above the transition: a navigation waits for the chunk on the old page */}
        <Suspense fallback={null}>
          <BootDone />
          <PageTransition
            effect="slide"
            pageKey={pageKey}
            className="h-svh overflow-hidden"
          >
            <Routes>
              <Route element={<LibraryLayout />}>
                <Route index element={<LibraryPage />} />
              </Route>
              <Route path="/practice/:songId" element={<PracticePage />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </PageTransition>
        </Suspense>
      </SongPalette>
    </SongsProvider>
  )
}
