'use client';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';

export function useEnterprisePermissions(classId: string) {
  const [state, setState] = useState<{ classId: string; permissions: string[]; ready: boolean }>({
    classId: '',
    permissions: [],
    ready: false
  });
  useEffect(() => {
    let active = true;
    fetch('/api/class/' + encodeURIComponent(classId) + '/permissions', { cache: 'no-store' })
      .then(async r => {
        if (!r.ok) throw Error('permission unavailable');
        const d = await r.json();
        if (!Array.isArray(d.permissions)) throw Error('invalid permissions');
        if (active) setState({ classId, permissions: d.permissions, ready: true });
      })
      .catch(() => {
        if (active) setState({ classId, permissions: [], ready: true });
      });
    return () => {
      active = false;
    };
  }, [classId]);
  return {
    ready: state.classId === classId && state.ready,
    has: (p: string) => state.classId === classId && state.ready && state.permissions.includes(p)
  };
}

const NAV_ITEMS: readonly [string, string, string][] = [
  ['dashboard.read', 'executive', 'Executive Dashboard'],
  ['tenant.read', 'tenant', 'Tenant Management'],
  ['organization.read', 'organization', 'Organization'],
  ['employee.read', 'employees', 'Employees'],
  ['role.read', 'enterprise', 'Roles & Workspace'],
  ['permission.read', 'permission-matrix', 'Permission Matrix'],
  ['program.read', 'programs', 'Programs'],
  ['calendar.read', 'training-calendar', 'Calendar'],
  ['tna.read', 'tna', 'TNA'],
  ['learning.overview.read', 'learning-overview', 'Learning Overview'],
  ['content.read', 'content-builder', 'Content Builder'],
  ['reporting.read', 'enterprise-reporting', 'Enterprise Reporting'],
  ['governance.read', 'enterprise-governance', 'Governance'],
  ['privacy.read', 'privacy', 'Privacy Center'],
  ['privacy.read', 'privacy/retention', 'Retention Register'],
  ['privacy.request.read', 'privacy/requests', 'Subject Requests'],
  ['privacy.read', 'privacy/governance', 'Legal Hold & Incidents'],
  ['operations.read', 'system-operations', 'System Operations']
];

export function EnterpriseNavigation({ classId }: { classId: string }) {
  const { has } = useEnterprisePermissions(classId);
  const pathname = usePathname();
  const base = '/host/' + encodeURIComponent(classId) + '/';
  const visible = NAV_ITEMS.filter(([p]) => has(p));
  if (visible.length === 0) return null;

  return (
    <nav
      aria-label="Enterprise modules"
      className="flex flex-wrap gap-2 rounded-2xl border border-[#dce9ec] bg-white p-3 shadow-sm"
    >
      {visible.map(([, path, label]) => {
        const href = base + path;
        const active = pathname === href;
        return (
          <a
            key={path}
            href={href}
            aria-current={active ? 'page' : undefined}
            className={
              active
                ? 'inline-flex min-h-[40px] items-center rounded-xl bg-[#0b796f] px-3.5 py-2 text-xs font-extrabold text-white no-underline shadow-sm'
                : 'inline-flex min-h-[40px] items-center rounded-xl border border-[#dce9ec] bg-[#f8fbfb] px-3.5 py-2 text-xs font-bold text-[#1a3d50] no-underline transition hover:border-[#9ecfc8] hover:bg-[#eaf8f5]'
            }
          >
            {label}
          </a>
        );
      })}
    </nav>
  );
}
