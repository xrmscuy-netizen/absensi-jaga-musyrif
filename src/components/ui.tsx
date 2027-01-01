// ============================================================
// Komponen UI bersama: badge, modal, kartu statistik, dsb.
// ============================================================

'use client';

import React from 'react';
import { Icon } from './Icon';
import { STATUS_LABEL, STATUS_VARIANT } from '@/lib/constants';

export function Badge({ status, text }: { status?: string; text?: string }) {
  const variant = STATUS_VARIANT[status || ''] || 'gray';
  const label = text ?? STATUS_LABEL[status || ''] ?? status ?? '-';
  return <span className={`badge badge-${variant}`}>{label}</span>;
}

export function Spinner({ size = 28 }: { size?: number }) {
  return <span className="spinner" style={{ width: size, height: size }} aria-label="Memuat" />;
}

export function LoadingPage({ label = 'Memuat data...' }: { label?: string }) {
  return (
    <div className="loading-page">
      <Spinner />
      <p>{label}</p>
    </div>
  );
}

export function Empty({ title = 'Belum ada data', desc, icon = 'clipboard' }: { title?: string; desc?: string; icon?: string }) {
  return (
    <div className="empty">
      <div className="empty-icon">
        <Icon name={icon} size={30} />
      </div>
      <p className="empty-title">{title}</p>
      {desc ? <p className="empty-desc">{desc}</p> : null}
    </div>
  );
}

export function PageHeader({ title, desc, actions }: { title: string; desc?: string; actions?: React.ReactNode }) {
  return (
    <div className="page-header">
      <div>
        <h1>{title}</h1>
        {desc ? <p className="page-desc">{desc}</p> : null}
      </div>
      {actions ? <div className="page-actions">{actions}</div> : null}
    </div>
  );
}

export function Modal({
  open,
  title,
  onClose,
  children,
  wide
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  children: React.ReactNode;
  wide?: boolean;
}) {
  if (!open) return null;
  return (
    <div className="modal-overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`modal${wide ? ' modal-wide' : ''}`} role="dialog" aria-modal="true" aria-label={title}>
        <div className="modal-head">
          <h3>{title}</h3>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Tutup">
            <Icon name="close" />
          </button>
        </div>
        <div className="modal-body">{children}</div>
      </div>
    </div>
  );
}

export function Confirm({
  open,
  title,
  message,
  confirmLabel = 'Ya, Lanjutkan',
  danger,
  onConfirm,
  onCancel,
  busy
}: {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  danger?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
  busy?: boolean;
}) {
  return (
    <Modal open={open} title={title} onClose={onCancel}>
      <p className="confirm-message">{message}</p>
      <div className="modal-foot">
        <button type="button" className="btn btn-ghost" onClick={onCancel} disabled={busy}>
          Batal
        </button>
        <button type="button" className={`btn ${danger ? 'btn-danger' : 'btn-primary'}`} onClick={onConfirm} disabled={busy}>
          {busy ? 'Memproses...' : confirmLabel}
        </button>
      </div>
    </Modal>
  );
}

export function StatCard({ label, value, hint, tone }: { label: string; value: React.ReactNode; hint?: string; tone?: 'green' | 'red' | 'orange' | 'blue' }) {
  return (
    <div className={`stat-card${tone ? ` stat-${tone}` : ''}`}>
      <span className="stat-value">{value}</span>
      <span className="stat-label">{label}</span>
      {hint ? <span className="stat-hint">{hint}</span> : null}
    </div>
  );
}

export function Field({
  label,
  children,
  required,
  hint,
  className
}: {
  label: string;
  children: React.ReactNode;
  required?: boolean;
  hint?: string;
  className?: string;
}) {
  return (
    <label className={`field${className ? ` ${className}` : ''}`}>
      <span className="field-label">
        {label}
        {required ? <span className="req">*</span> : null}
      </span>
      {children}
      {hint ? <span className="field-hint">{hint}</span> : null}
    </label>
  );
}

export function Alert({ tone = 'info', title, children }: { tone?: 'info' | 'warn' | 'error' | 'success'; title?: string; children?: React.ReactNode }) {
  return (
    <div className={`alert alert-${tone}`}>
      <Icon name={tone === 'error' ? 'alert' : tone === 'success' ? 'check' : 'alert'} size={18} />
      <div>
        {title ? <strong>{title}</strong> : null}
        {children ? <div>{children}</div> : null}
      </div>
    </div>
  );
}

export function Tabs({ tabs, active, onChange }: { tabs: { id: string; label: string; count?: number }[]; active: string; onChange: (id: string) => void }) {
  return (
    <div className="tabs" role="tablist">
      {tabs.map((t) => (
        <button
          key={t.id}
          type="button"
          role="tab"
          aria-selected={active === t.id}
          className={`tab${active === t.id ? ' tab-active' : ''}`}
          onClick={() => onChange(t.id)}
        >
          {t.label}
          {typeof t.count === 'number' ? <span className="tab-count">{t.count}</span> : null}
        </button>
      ))}
    </div>
  );
}

export function KeyVal({ items }: { items: { label: string; value: React.ReactNode }[] }) {
  return (
    <dl className="keyval">
      {items.map((it, i) => (
        <div className="keyval-row" key={i}>
          <dt>{it.label}</dt>
          <dd>{it.value ?? '-'}</dd>
        </div>
      ))}
    </dl>
  );
}
