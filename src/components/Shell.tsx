// ============================================================
// Kerangka halaman: sidebar administrator & navigasi musyrif
// (mobile-first, bottom nav di HP, sidebar di layar besar)
// ============================================================

'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { Icon } from './Icon';
import { ADMIN_NAV, MUSYRIF_NAV, MUSYRIF_BOTTOM_NAV } from '@/lib/constants';
import { useAuth } from '@/context/AuthContext';
import { useTheme } from '@/context/ThemeContext';

function ThemeToggle() {
  const { resolved, mode, setMode } = useTheme();
  return (
    <button
      type="button"
      className="icon-btn"
      onClick={() => setMode(resolved === 'dark' ? 'light' : 'dark')}
      title={mode === 'system' ? 'Tema mengikuti sistem — klik untuk mengganti' : 'Ganti tema terang/gelap'}
      aria-label="Ganti tema"
    >
      <Icon name={resolved === 'dark' ? 'sun' : 'moon'} />
    </button>
  );
}

function SidebarContent({ nav, pathname, appName, onNavigate }: {
  nav: { href: string; label: string; icon: string }[];
  pathname: string;
  appName: string;
  onNavigate?: () => void;
}) {
  return (
    <>
      <div className="sidebar-brand">
        <div className="brand-mark">
          <Icon name="clipboard" size={20} />
        </div>
        <div>
          <span className="brand-name">{appName}</span>
          <span className="brand-sub">Panel Administrator</span>
        </div>
      </div>
      <nav className="sidebar-nav">
        {nav.map((item) => {
          const active = item.href === '/admin' ? pathname === '/admin' : pathname.startsWith(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={onNavigate}
              className={`nav-item${active ? ' nav-item-active' : ''}`}
            >
              <Icon name={item.icon} size={19} />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </nav>
      <AdminSignOut />
    </>
  );
}

function AdminSignOut() {
  const { appUser, logout } = useAuth();
  const router = useRouter();
  return (
    <div className="sidebar-foot">
      <div className="sidebar-user">
        <span className="avatar">{(appUser?.displayName || 'A').charAt(0).toUpperCase()}</span>
        <div className="sidebar-user-info">
          <span className="sidebar-user-name">{appUser?.displayName || 'Administrator'}</span>
          <span className="sidebar-user-role">Administrator</span>
        </div>
      </div>
      <button
        type="button"
        className="nav-item nav-item-danger"
        onClick={async () => {
          await logout();
          router.replace('/login');
        }}
      >
        <Icon name="logout" size={19} />
        <span>Keluar</span>
      </button>
    </div>
  );
}

function MusyrifSignOut() {
  const { appUser, logout } = useAuth();
  const router = useRouter();
  return (
    <button
      type="button"
      className="nav-item nav-item-danger"
      onClick={async () => {
        await logout();
        router.replace('/login');
      }}
    >
      <Icon name="logout" size={19} />
      <span>Keluar</span>
      {appUser?.displayName ? <span className="nav-user-hint">{appUser.displayName}</span> : null}
    </button>
  );
}

export function AdminShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { appName } = useAuth();
  const [open, setOpen] = useState(false);

  return (
    <div className="shell shell-admin">
      <aside className="sidebar">
        <SidebarContent nav={ADMIN_NAV} pathname={pathname} appName={appName} />
      </aside>
      {open ? (
        <div className="drawer-overlay" onMouseDown={() => setOpen(false)}>
          <aside className="sidebar sidebar-drawer" onMouseDown={(e) => e.stopPropagation()}>
            <SidebarContent nav={ADMIN_NAV} pathname={pathname} appName={appName} onNavigate={() => setOpen(false)} />
          </aside>
        </div>
      ) : null}
      <div className="main-area">
        <header className="topbar">
          <button type="button" className="icon-btn only-mobile" onClick={() => setOpen(true)} aria-label="Buka menu">
            <Icon name="menu" />
          </button>
          <span className="topbar-title only-mobile">{appName}</span>
          <span className="topbar-spacer" />
          <ThemeToggle />
        </header>
        <main className="content">{children}</main>
      </div>
    </div>
  );
}

export function MusyrifShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { appName, appUser } = useAuth();
  const [open, setOpen] = useState(false);

  return (
    <div className="shell shell-musyrif">
      <header className="topbar topbar-musyrif">
        <div className="topbar-brand">
          <div className="brand-mark small">
            <Icon name="clipboard" size={16} />
          </div>
          <span className="topbar-title">{appName}</span>
        </div>
        <div className="topbar-right">
          <span className="topbar-user only-desktop">{appUser?.displayName || ''}</span>
          <button type="button" className="icon-btn" onClick={() => setOpen(true)} aria-label="Menu">
            <Icon name="menu" />
          </button>
          <ThemeToggle />
        </div>
      </header>
      {open ? (
        <div className="drawer-overlay" onMouseDown={() => setOpen(false)}>
          <aside className="sidebar sidebar-drawer sidebar-right" onMouseDown={(e) => e.stopPropagation()}>
            <div className="sidebar-brand">
              <div className="brand-mark">
                <Icon name="user" size={20} />
              </div>
              <div>
                <span className="brand-name">{appUser?.displayName || 'Musyrif'}</span>
                <span className="brand-sub">Menu Musyrif</span>
              </div>
            </div>
            <nav className="sidebar-nav">
              {MUSYRIF_NAV.map((item) => {
                const active = item.href === '/musyrif' ? pathname === '/musyrif' : pathname.startsWith(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setOpen(false)}
                    className={`nav-item${active ? ' nav-item-active' : ''}`}
                  >
                    <Icon name={item.icon} size={19} />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </nav>
            <MusyrifSignOut />
          </aside>
        </div>
      ) : null}
      <main className="content content-musyrif">{children}</main>
      <nav className="bottomnav" aria-label="Navigasi utama">
        {MUSYRIF_BOTTOM_NAV.map((item) => {
          const active = item.href === '/musyrif' ? pathname === '/musyrif' : pathname.startsWith(item.href);
          return (
            <Link key={item.href} href={item.href} className={`bottomnav-item${active ? ' bottomnav-active' : ''}`}>
              <Icon name={item.icon} size={21} />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
