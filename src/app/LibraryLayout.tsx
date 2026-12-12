import type { ReactNode } from 'react'
import { Link, Outlet } from 'react-router'
import { AnimateIcon } from '@animate-ui/react/icons'
import {
  BottomNavigation,
  BottomNavigationHighlight,
  BottomNavigationHighlightItem,
  BottomNavigationItem,
  BottomNavigationLabel,
} from '@animate-ui/react/primitives/bottom-navigation'
import { ChartLine } from '@/components/animate-ui/icons/hugeicons/chart-line'
import { Music3 } from '@/components/animate-ui/icons/hugeicons/music-3'
import { Settings02 } from '@/components/animate-ui/icons/hugeicons/settings-02'
import { LibraryBig } from '@/components/animate-ui/icons/library-big'
import { Kbd } from '@/components/ui/kbd'
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarRail,
} from '@/components/ui/sidebar'
import { practicePath } from '../library/songs'
import { practiceTarget } from './lastSong'
import { BrandMark, Wordmark } from './BrandMark'
import { songsOf, useSongs } from './songs-context'
import { modKey } from './platform'

// the sidebar remembers its state in the cookie the Animate UI provider writes
function sidebarOpenAtStart(): boolean {
  if (typeof document === 'undefined') return true
  return !/(?:^|;\s*)sidebar_state=false/.test(document.cookie)
}

export function LibraryLayout() {
  return (
    <SidebarProvider defaultOpen={sidebarOpenAtStart()} className="h-svh">
      <AppSidebar />
      <SidebarInset className="min-h-0 overflow-hidden">
        <Outlet />
      </SidebarInset>
      <MobileNav />
    </SidebarProvider>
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

function AppSidebar() {
  const { state } = useSongs()
  const target = practiceTarget(songsOf(state))

  return (
    <Sidebar
      collapsible="icon"
      aria-label="Nawigacja"
      className="[--brand-ink:var(--sidebar)]"
    >
      <SidebarHeader className="h-16 justify-center border-b border-sidebar-border px-2">
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton
              asChild
              tooltip="fretvision"
              className="brand-hover gap-3 text-sidebar-foreground hover:bg-transparent active:bg-transparent group-data-[collapsible=icon]:p-2.5!"
            >
              <Link to="/" aria-label="fretvision, biblioteka">
                <BrandMark small className="size-6!" />
                <Wordmark className="h-[15px] w-auto! group-data-[collapsible=icon]:hidden" />
              </Link>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>

      <SidebarContent>
        <SidebarGroup className="px-2 py-3">
          <SidebarMenu className="gap-1">
            <SidebarMenuItem>
              {target ? (
                <NavButton asChild tooltip="Ćwicz">
                  <Link to={practicePath(target.id)}>
                    <Music3 />
                    <span>Ćwicz</span>
                  </Link>
                </NavButton>
              ) : (
                <NavButton aria-disabled tooltip="Najpierw dodaj piosenkę">
                  <Music3 />
                  <span>Ćwicz</span>
                </NavButton>
              )}
            </SidebarMenuItem>
            <SidebarMenuItem>
              <NavButton asChild isActive tooltip="Biblioteka">
                <Link to="/" aria-current="page">
                  <LibraryBig />
                  <span>Biblioteka</span>
                </Link>
              </NavButton>
            </SidebarMenuItem>
            <SidebarMenuItem>
              <NavButton aria-disabled tooltip="Postępy pojawią się później">
                <ChartLine />
                <span>Postępy</span>
              </NavButton>
              <SidebarMenuBadge className="font-normal text-subtle">
                wkrótce
              </SidebarMenuBadge>
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarGroup>
      </SidebarContent>

      <SidebarFooter className="border-t border-sidebar-border p-2">
        <p className="flex items-center gap-1.5 px-2 pt-1 text-xs text-subtle group-data-[collapsible=icon]:hidden">
          <Kbd>{modKey} K</Kbd> szukaj
          <Kbd className="ml-2">{modKey} B</Kbd> zwiń
        </p>
        <SidebarMenu>
          <SidebarMenuItem>
            <NavButton aria-disabled tooltip="Ustawienia pojawią się później">
              <Settings02 />
              <span>Ustawienia</span>
            </NavButton>
            <SidebarMenuBadge className="font-normal text-subtle">
              wkrótce
            </SidebarMenuBadge>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  )
}

// phones get a bottom bar instead of the sidebar sheet (DESIGN.md: BottomNavigation)
function MobileNav() {
  const { state } = useSongs()
  const target = practiceTarget(songsOf(state))
  const items = [
    {
      value: 'library',
      to: '/',
      label: 'Biblioteka',
      icon: <LibraryBig className="size-5" />,
    },
    ...(target
      ? [
          {
            value: 'practice',
            to: practicePath(target.id),
            label: 'Ćwicz',
            icon: <Music3 className="size-5" />,
          },
        ]
      : []),
  ]

  return (
    <BottomNavigation
      value="library"
      aria-label="Nawigacja"
      className="fixed inset-x-0 bottom-3 z-30 mx-auto flex w-fit md:hidden"
    >
      <BottomNavigationHighlight className="absolute inset-1 rounded-xl bg-raised">
        <ul className="flex rounded-2xl border border-line-strong bg-surface/95 p-1 backdrop-blur">
          {items.map((item) => (
            <li key={item.value}>
              <BottomNavigationHighlightItem value={item.value}>
                <BottomNavigationItem
                  value={item.value}
                  asChild
                  className="flex h-14 w-24 flex-col items-center justify-center gap-0.5 rounded-xl text-muted-foreground data-[state=active]:text-foreground"
                >
                  <Link to={item.to}>
                    {item.icon}
                    <BottomNavigationLabel className="text-xs">
                      {item.label}
                    </BottomNavigationLabel>
                  </Link>
                </BottomNavigationItem>
              </BottomNavigationHighlightItem>
            </li>
          ))}
        </ul>
      </BottomNavigationHighlight>
    </BottomNavigation>
  )
}
