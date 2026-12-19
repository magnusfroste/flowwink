import { Link } from 'react-router-dom';
import { LogOut, GitCommit, ChevronsUpDown } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { useEmployeeSelf } from '@/hooks/useEmployeeSelf';
import { ROLE_LABELS } from '@/types/cms';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem,
  DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import packageJson from '../../../package.json';
import { PERSON_MENU_LINKS, MY_EMPLOYMENT_LINK } from '@/lib/person-menu';
import { RolePreviewSubmenu } from './RolePreview';

const GIT_COMMIT = typeof __GIT_COMMIT__ !== 'undefined' ? __GIT_COMMIT__ : '';
const CHANGELOG_URL = 'https://github.com/magnusfroste/flowwink/blob/main/CHANGELOG.md';


/**
 * The person menu — one, at the foot of the sidebar (2026-12-18), as in the
 * Claude app: your name is the button, the menu opens above it. It was the
 * avatar top right from 2026-11-01 (before that it existed twice — the avatar
 * and the sidebar's user card — and Profile a third time in the sidebar). The
 * menu is about YOU; it is the place to grow (language, appearance, help).
 */
export function PersonMenu({ collapsed = false }: { collapsed?: boolean }) {
  const { profile, role, signOut } = useAuth();
  const { isEmployee } = useEmployeeSelf();
  const initials = profile?.full_name?.charAt(0)?.toUpperCase() || profile?.email?.charAt(0)?.toUpperCase() || '?';
  const name = profile?.full_name || profile?.email || '';

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label="Your account"
          title={collapsed ? name : undefined}
          className="flex items-center gap-3 w-full p-2 group-data-[collapsible=icon]:p-0 group-data-[collapsible=icon]:justify-center rounded-md text-left hover:bg-sidebar-accent data-[state=open]:bg-sidebar-accent transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring"
        >
          <span className="h-8 w-8 shrink-0 rounded-full bg-sidebar-accent flex items-center justify-center text-sidebar-accent-foreground font-medium text-sm">
            {initials}
          </span>
          {!collapsed && (
            <>
              <span className="flex-1 min-w-0 overflow-hidden">
                <span className="block text-sm font-medium truncate">{name}</span>
                <span className="block text-xs text-sidebar-foreground/60">{role ? ROLE_LABELS[role] : 'Loading...'}</span>
              </span>
              <ChevronsUpDown className="h-4 w-4 shrink-0 text-sidebar-foreground/50" aria-hidden="true" />
            </>
          )}
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        side={collapsed ? 'right' : 'top'}
        align={collapsed ? 'end' : 'start'}
        className="w-[--radix-dropdown-menu-trigger-width] min-w-60"
      >
        <DropdownMenuLabel className="font-normal">
          <div className="flex flex-col space-y-1">
            <p className="text-sm font-medium">{profile?.full_name || 'User'}</p>
            <p className="text-xs text-muted-foreground truncate">{profile?.email}</p>
            {role && <p className="text-xs text-muted-foreground">{ROLE_LABELS[role]}</p>}
          </div>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        {PERSON_MENU_LINKS.map(({ to, label, icon: Icon }) => (
          <DropdownMenuItem key={to} asChild>
            <Link to={to} className="cursor-pointer"><Icon className="mr-2 h-4 w-4" />{label}</Link>
          </DropdownMenuItem>
        ))}
        {isEmployee && (
          <DropdownMenuItem asChild>
            <Link to={MY_EMPLOYMENT_LINK.to} className="cursor-pointer">
              <MY_EMPLOYMENT_LINK.icon className="mr-2 h-4 w-4" />
              <span className="flex-1">{MY_EMPLOYMENT_LINK.label}</span>
              <span className="text-[10px] text-muted-foreground">leave · payslips</span>
            </Link>
          </DropdownMenuItem>
        )}
        {/* Admin only — renders nothing for anyone else. */}
        <RolePreviewSubmenu />
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <a href={CHANGELOG_URL} target="_blank" rel="noopener noreferrer" className="cursor-pointer text-xs text-muted-foreground">
            <GitCommit className="mr-2 h-4 w-4" />
            v{packageJson.version}{GIT_COMMIT && GIT_COMMIT !== 'unknown' ? ` · ${GIT_COMMIT}` : ''}
          </a>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={signOut} className="text-destructive focus:text-destructive cursor-pointer">
          <LogOut className="mr-2 h-4 w-4" />
          Sign out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
