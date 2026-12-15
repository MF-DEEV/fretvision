import { type ReactNode, useCallback, useState } from 'react'
import { Link, Outlet, useLocation } from 'react-router'
import { AnimateIcon } from '@animate-ui/react/icons'
import {
  BottomNavigation,
  BottomNavigationItem,
  BottomNavigationLabel,
} from '@animate-ui/react/primitives/bottom-navigation'
import { ChartLine } from '@/components/animate-ui/icons/hugeicons/chart-line'
import { Music3 } from '@/components/animate-ui/icons/hugeicons/music-3'
import { Settings02 } from '@/components/animate-ui/icons/hugeicons/settings-02'
import { LibraryBig } from '@/components/animate-ui/icons/library-big'
import { BrushFrame } from '@/components/sumi/BrushFrame'
import { BrushRule } from '@/components/sumi/BrushRule'
import { InkSwatch } from '@/components/sumi/InkSwatch'
import { Kbd } from '@/components/ui/kbd'
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarRail,
} from '@/components/ui/sidebar'
import { useT } from '../i18n'
import { practicePath } from '../library/songs'
import { SettingsOpenContext } from '../settings/settings-context'
import { SettingsSheet } from '../settings/SettingsSheet'
import { practiceTarget } from './lastSong'
import { BrandMark, Wordmark } from './BrandMark'
import { HeaderRule } from './HeaderRule'
import { songsOf, useSongs } from './songs-context'
import { modKey } from './platform'

// the sidebar remembers its state in the cookie the Animate UI provider writes
function sidebarOpenAtStart(): boolean {
  if (typeof document === 'undefined') return true
  return !/(?:^|;\s*)sidebar_state=false/.test(document.cookie)
}

export function LibraryLayout() {
  const [settingsOpen, setSettingsOpen] = useState(false)
  const openSettings = useCallback(() => setSettingsOpen(true), [])
  return (
    <SettingsOpenContext.Provider value={openSettings}>
      <SidebarProvider defaultOpen={sidebarOpenAtStart()} className="h-svh">
        <AppSidebar onSettings={openSettings} />
        <SidebarInset className="min-h-0 overflow-hidden">
          <Outlet />
        </SidebarInset>
        <MobileNav />
      </SidebarProvider>
      <SettingsSheet open={settingsOpen} onOpenChange={setSettingsOpen} />
    </SettingsOpenContext.Provider>
  )
}

function NavButton({
  children,
  tooltip,
  ...props
}: React.ComponentProps<typeof SidebarMenuButton> & { children: ReactNode }) {
  return (
    <AnimateIcon animateOnHover asChild>
      <SidebarMenuButton tooltip={tooltip} {...props}>
        {children}
      </SidebarMenuButton>
    </AnimateIcon>
  )
}

function AppSidebar({ onSettings }: { onSettings: () => void }) {
  const { state } = useSongs()
  const target = practiceTarget(songsOf(state))
  const { pathname } = useLocation()
  const t = useT()
  const here = (path: string) => (pathname === path ? 'page' : undefined)

  return (
    <Sidebar collapsible="icon" aria-label={t.nav.label}>
      <SidebarHeader className="relative h-16 justify-center px-2">
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton
              asChild
              tooltip="fretvision"
              className="brand-hover gap-3 text-sidebar-foreground hover:bg-transparent active:bg-transparent group-data-[collapsible=icon]:p-2.5!"
            >
              <Link to="/" aria-label={t.nav.home}>
                <BrandMark small className="size-6!" />
                <Wordmark className="h-[15px] w-auto! group-data-[collapsible=icon]:hidden" />
              </Link>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
        <HeaderRule seed="sidebar-header" />
      </SidebarHeader>

      <SidebarContent>
        <SidebarGroup className="px-2 py-3">
          <SidebarMenu className="gap-1">
            <SidebarMenuItem>
              {target ? (
                <NavButton asChild tooltip={t.nav.practice}>
                  <Link to={practicePath(target.id)}>
                    <Music3 />
                    <span>{t.nav.practice}</span>
                  </Link>
                </NavButton>
              ) : (
                <NavButton aria-disabled tooltip={t.nav.addSongFirst}>
                  <Music3 />
                  <span>{t.nav.practice}</span>
                </NavButton>
              )}
            </SidebarMenuItem>
            <SidebarMenuItem>
              <NavButton
                asChild
                isActive={pathname === '/'}
                tooltip={t.nav.library}
              >
                <Link to="/" aria-current={here('/')}>
                  <LibraryBig />
                  <span>{t.nav.library}</span>
                </Link>
              </NavButton>
            </SidebarMenuItem>
            <SidebarMenuItem>
              <NavButton
                asChild
                isActive={pathname === '/progress'}
                tooltip={t.nav.progress}
              >
                <Link to="/progress" aria-current={here('/progress')}>
                  <ChartLine />
                  <span>{t.nav.progress}</span>
                </Link>
              </NavButton>
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarGroup>
      </SidebarContent>

      <SidebarFooter className="relative p-2">
        <HeaderRule seed="sidebar-footer" edge="top" delay={160} />
        <p className="flex items-center gap-1.5 px-2 pt-1 text-xs text-subtle group-data-[collapsible=icon]:hidden">
          <Kbd>{modKey} K</Kbd> {t.nav.search}
          <Kbd className="ml-2">{modKey} B</Kbd> {t.nav.collapse}
        </p>
        <SidebarMenu>
          <SidebarMenuItem>
            <NavButton
              tooltip={t.common.settings}
              onClick={onSettings}
              data-testid="sidebar-settings"
            >
              <Settings02 />
              <span>{t.common.settings}</span>
            </NavButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  )
}

// phones get a bottom bar instead of the sidebar sheet
function MobileNav() {
  const { state } = useSongs()
  const target = practiceTarget(songsOf(state))
  const { pathname } = useLocation()
  const t = useT()
  const items = [
    {
      value: 'library',
      to: '/',
      label: t.nav.library,
      icon: <LibraryBig className="size-5" />,
    },
    ...(target
      ? [
          {
            value: 'practice',
            to: practicePath(target.id),
            label: t.nav.practice,
            icon: <Music3 className="size-5" />,
          },
        ]
      : []),
    {
      value: 'progress',
      to: '/progress',
      label: t.nav.progress,
      icon: <ChartLine className="size-5" />,
    },
  ]

  const active = pathname === '/progress' ? 'progress' : 'library'

  // Sumi: the bar is a grey brush frame over the surface; the current item gets a
  // short white stroke under its icon and label, any item a soft wash on hover
  return (
    <BottomNavigation
      value={active}
      aria-label={t.nav.label}
      className="fixed inset-x-0 bottom-3 z-30 mx-auto flex w-fit md:hidden"
    >
      <div className="relative isolate rounded-sm bg-surface/95 backdrop-blur">
        <BrushFrame seed="mobile-nav" weight={1.6} />
        <ul className="flex p-1">
          {items.map((item) => (
            <li key={item.value}>
              <BottomNavigationItem
                value={item.value}
                asChild
                className="relative isolate flex h-14 w-24 flex-col items-center justify-center gap-0.5 overflow-hidden rounded-md pb-2 text-muted-foreground data-[state=active]:text-foreground"
              >
                <Link to={item.to}>
                  {item.icon}
                  <BottomNavigationLabel className="text-xs">
                    {item.label}
                  </BottomNavigationLabel>
                  <i
                    aria-hidden="true"
                    data-slot="sumi-ink"
                    className="contents"
                  >
                    <InkSwatch
                      seed={`mobile-nav:${item.value}`}
                      variant="wash"
                      overflowX={0}
                      overflowY={0}
                      className="sumi-wash"
                    />
                    {/* the current page: a short stroke under its icon */}
                    <span className="sumi-select pointer-events-none absolute bottom-1 left-1/2 h-2 w-6 -translate-x-1/2">
                      <BrushRule
                        seed={`mobile-nav:${item.value}:mark`}
                        weight={2.4}
                        className="text-foreground"
                      />
                    </span>
                  </i>
                </Link>
              </BottomNavigationItem>
            </li>
          ))}
        </ul>
      </div>
    </BottomNavigation>
  )
}
