'use client';
import { useLiveRefresh } from '@/hooks/useLiveRefresh';

import { useState, useEffect, useCallback, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { ShieldAlert, Users, Search, UserCheck, UserX, Shield, Filter, RefreshCw, Activity } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { ErrorNotice } from '@/components/ui/ErrorNotice';
import { Button } from '@/components/ui/Button';
import { User, Role } from '@/types';
import { getAllUsers, updateUserRole, toggleUserStatus, getAdminOverview } from '@/lib/admin';

export default function AdminPage() {
  const router = useRouter();
  const { user: currentUser, isLoading: isAuthLoading } = useAuth();

  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [roleFilter, setRoleFilter] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState<string>('');

  const [systemStats, setSystemStats] = useState<{
    users: { total: number; citizens: number; authorities: number; admins: number; volunteers: number; inactive: number };
    counts: { incidents: number; shelters: number; resources: number };
  } | null>(null);

  const actionLock = useRef(false);
  const [overviewError, setOverviewError] = useState('');
  const [actionLoading, setActionLoading] = useState<string | null>(null);

  useEffect(() => {
    if (isAuthLoading) return;
    if (!currentUser || currentUser.role !== 'admin') {
      router.replace('/dashboard');
    }
  }, [currentUser, isAuthLoading, router]);

  const fetchUsers = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const data = await getAllUsers({
        role: roleFilter || undefined,
        isActive: statusFilter || undefined,
        search: searchQuery || undefined,
      });
      setUsers(data.users || []);
      setLoadError('');
    } catch (err) {
      setLoadError('Unable to load this page. Check your connection and retry.');
    } finally {
      setLoading(false);
    }
  }, [roleFilter, statusFilter, searchQuery]);

  const fetchOverview = useCallback(async () => {
    try {
      const data = await getAdminOverview();
      setSystemStats(data.systemStats); setOverviewError('');
    } catch (err) {
      setOverviewError('Unable to load system overview. Refresh to retry.');
    }
  }, []);

  useLiveRefresh(async () => { await Promise.all([fetchUsers(true), fetchOverview()]); }, currentUser?.role === 'admin');

  useEffect(() => {
    if (currentUser?.role === 'admin') {
      fetchUsers();
      fetchOverview();
    }
  }, [currentUser, fetchUsers, fetchOverview]);

  const handleRoleChange = async (userId: string, newRole: Role) => {
    if (actionLock.current || !confirm(`Are you sure you want to change this user's role to ${newRole}?`)) return;
    actionLock.current = true; setActionLoading(userId);
    try {
      await updateUserRole(userId, newRole);
      await fetchUsers();
      await fetchOverview();
    } catch (err: any) {
      setLoadError(err.response?.data?.message || 'Failed to update role');
    } finally {
      actionLock.current = false; setActionLoading(null);
    }
  };

  const handleStatusToggle = async (userId: string, currentStatus: boolean) => {
    const action = currentStatus ? 'deactivate' : 'activate';
    if (!confirm(`Are you sure you want to ${action} this user's account?`)) return;
    setActionLoading(userId);
    try {
      await toggleUserStatus(userId, !currentStatus);
      await fetchUsers();
      await fetchOverview();
    } catch (err: any) {
      setLoadError(err.response?.data?.message || `Failed to ${action} user`);
    } finally {
      setActionLoading(null);
    }
  };

  if (isAuthLoading || !currentUser || currentUser.role !== 'admin') {
    return (
      <div className="flex items-center justify-center py-20">
        <p className="text-slate-600 text-sm">Loading admin dashboard…</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {overviewError && <ErrorNotice message={overviewError} onRetry={() => void fetchOverview()} />}
      {loadError && <ErrorNotice message={loadError} onRetry={() => void fetchUsers()} />}
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-950 flex items-center gap-2.5">
            <ShieldAlert className="text-orange-800" size={26} />
            User administration
          </h1>
          <p className="text-slate-600 text-sm mt-1">
            Manage user roles and account access.
          </p>
        </div>
      </div>

      {/* Overview Cards */}
      {systemStats && (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          <Card className="bg-white border-slate-200 p-3.5 text-center">
            <p className="text-xs font-semibold text-slate-600 uppercase tracking-wider">Total Users</p>
            <p className="text-2xl font-bold text-slate-950 mt-1">{systemStats.users.total}</p>
          </Card>
          <Card className="bg-white border-slate-200 p-3.5 text-center">
            <p className="text-xs font-semibold text-slate-600 uppercase tracking-wider">Citizens</p>
            <p className="text-2xl font-bold text-orange-700 mt-1">{systemStats.users.citizens}</p>
          </Card>
          <Card className="bg-white border-slate-200 p-3.5 text-center">
            <p className="text-xs font-semibold text-slate-600 uppercase tracking-wider">Volunteers</p>
            <p className="text-2xl font-bold text-emerald-700 mt-1">{systemStats.users.volunteers}</p>
          </Card>
          <Card className="bg-white border-slate-200 p-3.5 text-center">
            <p className="text-xs font-semibold text-slate-600 uppercase tracking-wider">Authorities</p>
            <p className="text-2xl font-bold text-orange-800 mt-1">{systemStats.users.authorities}</p>
          </Card>
          <Card className="bg-white border-slate-200 p-3.5 text-center">
            <p className="text-xs font-semibold text-slate-600 uppercase tracking-wider">Admins</p>
            <p className="text-2xl font-bold text-orange-800 mt-1">{systemStats.users.admins}</p>
          </Card>
          <Card className="bg-white border-slate-200 p-3.5 text-center">
            <p className="text-xs font-semibold text-slate-600 uppercase tracking-wider">Deactivated</p>
            <p className="text-2xl font-bold text-rose-700 mt-1">{systemStats.users.inactive}</p>
          </Card>
        </div>
      )}

      {/* Controls */}
      <Card className="p-4 bg-white/80 border-slate-200 flex flex-wrap gap-3 items-center justify-between">
        <div className="flex flex-wrap items-center gap-3 flex-1">
          <div className="relative min-w-0 w-full sm:w-auto sm:min-w-[200px] flex-1">
            <Search className="absolute left-3 top-2.5 text-slate-600" size={16} />
            <input
              type="text"
              placeholder="Search user by name or email…"
              aria-label="Search users" value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full bg-slate-100 border border-slate-300 text-sm text-slate-950 pl-9 pr-3 py-1.5 rounded-lg focus:outline-none focus:border-orange-500"
            />
          </div>

          <select
            aria-label="Filter users by role" value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value)}
            className="bg-slate-100 text-slate-800 text-sm rounded-lg px-3 py-1.5 border border-slate-300 focus:outline-none focus:border-orange-500"
          >
            <option value="">All Roles</option>
            <option value="citizen">Citizen</option>
            <option value="volunteer">Volunteer</option>
            <option value="authority">Authority</option>
            <option value="admin">Admin</option>
          </select>

          <select
            aria-label="Filter users by account status" value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="bg-slate-100 text-slate-800 text-sm rounded-lg px-3 py-1.5 border border-slate-300 focus:outline-none focus:border-orange-500"
          >
            <option value="">All Statuses</option>
            <option value="true">Active Accounts</option>
            <option value="false">Deactivated Accounts</option>
          </select>
        </div>

        <Button variant="ghost" size="sm" onClick={() => { fetchUsers(); fetchOverview(); }} className="text-slate-600 hover:text-slate-950">
          <RefreshCw size={14} className="mr-1" /> Refresh
        </Button>
      </Card>

      {/* Users Table */}
      <Card className="bg-white border-slate-200 overflow-hidden">
        {loading ? (
          <div className="py-20 text-center text-slate-600">Loading system accounts…</div>
        ) : loadError && users.length === 0 ? null : users.length === 0 ? (
          <div className="py-16 text-center text-slate-600">No accounts match the specified criteria.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="record-table w-full text-left text-sm">
              <thead className="bg-slate-50 text-slate-600 text-xs uppercase tracking-wider border-b border-slate-200">
                <tr>
                  <th scope="col" className="p-4">User</th>
                  <th scope="col" className="p-4">Current Role</th>
                  <th scope="col" className="p-4">Account Status</th>
                  <th scope="col" className="p-4">Registered Date</th>
                  <th scope="col" className="p-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/60">
                {users.map((u) => {
                  const isSelf = u.id === currentUser.id;
                  const regDate = new Date(u.createdAt).toLocaleDateString();

                  return (
                    <tr key={u.id} className="hover:bg-slate-100/40 transition-colors">
                      <td data-label="" className="p-4">
                        <div className="font-semibold text-slate-950 record-name">{u.name}</div>
                        <div className="text-xs text-slate-600 tabular-nums">{u.email}</div>
                      </td>

                      <td data-label="Role" className="p-4">
                        {isSelf ? (
                          <Badge variant="info">
                            Admin (you)
                          </Badge>
                        ) : (
                          <select
                            aria-label={`Role for ${u.name}`} value={u.role}
                            disabled={actionLoading !== null}
                            onChange={(e) => handleRoleChange(u.id, e.target.value as Role)}
                            className="bg-slate-100 text-xs font-semibold text-orange-800 border border-slate-300 rounded px-2 py-1 focus:outline-none focus:border-orange-500"
                          >
                            <option value="citizen">Citizen</option>
                            <option value="volunteer">Volunteer</option>
                            <option value="authority">Authority</option>
                            <option value="admin">Admin</option>
                          </select>
                        )}
                      </td>

                      <td data-label="Status" className="p-4">
                        {u.isActive ? (
                          <Badge variant="success" className="flex items-center gap-1 w-fit">
                            <UserCheck size={12} /> Active
                          </Badge>
                        ) : (
                          <Badge variant="danger" className="flex items-center gap-1 w-fit">
                            <UserX size={12} /> Deactivated
                          </Badge>
                        )}
                      </td>

                      <td data-label="Registered" className="p-4 text-slate-600 text-xs tabular-nums">{regDate}</td>

                      <td data-label="Actions" className="p-4 text-right">
                        {!isSelf && (
                          <Button
                            size="sm"
                            variant={u.isActive ? 'ghost' : 'outline'}
                            disabled={actionLoading === u.id}
                            onClick={() => handleStatusToggle(u.id, u.isActive)}
                            className={`text-xs ${
                              u.isActive
                                ? 'text-rose-700 hover:text-rose-700 hover:bg-rose-100/40'
                                : 'text-emerald-700 hover:text-emerald-700 border-emerald-500/30'
                            }`}
                          >
                            {u.isActive ? 'Deactivate' : 'Activate Account'}
                          </Button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
