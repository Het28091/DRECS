'use client';
import { StorageManager } from '@/components/StorageManager';
import { getLogistics, Storage } from '@/lib/logistics';
import { useLiveRefresh } from '@/hooks/useLiveRefresh';

import { useState, useEffect, useCallback } from 'react';
import { Package, Plus, Filter, AlertTriangle, CheckCircle2, ShieldAlert, Wrench, Send, RefreshCw, Trash2, Edit } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { Modal } from '@/components/ui/Modal';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { ErrorNotice } from '@/components/ui/ErrorNotice';
import { Button } from '@/components/ui/Button';
import { Resource } from '@/types';
import { getAllResources, createResource, updateResource, deleteResource, allocateResource, releaseResource } from '@/lib/resources';
import { getAllIncidents } from '@/lib/incidents';
import { RESOURCE_CATEGORIES, RESOURCE_STATUSES } from '@/lib/constants';

export default function ResourcesPage() {
  const { user } = useAuth();
  const isAuthorityOrAdmin = user?.role === 'authority' || user?.role === 'admin';

  const [storage, setStorage] = useState<Storage[]>([]);
  const [selectedStorage, setSelectedStorage] = useState('');
  const [resources, setResources] = useState<Resource[]>([]);
  const [incidents, setIncidents] = useState<{ id: string; title: string }[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('');
  const [selectedStatus, setSelectedStatus] = useState<string>('');

  // Modal states
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showAllocateModal, setShowAllocateModal] = useState<Resource | null>(null);
  const [showEditModal, setShowEditModal] = useState<Resource | null>(null);

  // Form states
  const [formData, setFormData] = useState({
    name: '',
    category: RESOURCE_CATEGORIES[0],
    quantity: 100,
    unit: 'units',
    locationAddress: '',
  });

  const [allocateData, setAllocateData] = useState({
    incidentId: '',
    quantity: 10,
    notes: '',
  });

  const [editData, setEditData] = useState({
    name: '',
    category: '',
    quantity: 0,
    reason: '',
    unit: '',
    status: 'AVAILABLE',
  });

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [actionError, setActionError] = useState('');

  const fetchResources = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const data = await getAllResources({
        category: selectedCategory || undefined,
        status: selectedStatus || undefined,
      });
      setResources(data.resources || []);
      setLoadError('');
      if (isAuthorityOrAdmin) {
        const logistics = await getLogistics(); setStorage(logistics.storage);
        const data = await getAllIncidents();
        setIncidents(data.incidents.filter(i => i.approvalStatus !== 'REJECTED' && ['REPORTED','UNDER_REVIEW', 'ASSIGNED', 'IN_PROGRESS'].includes(i.status)).map(i => ({ id: i.id, title: i.title })));
      }
    } catch (err) {
      setLoadError('Unable to load this page. Check your connection and retry.');
    } finally {
      setLoading(false);
    }
  }, [selectedCategory, selectedStatus, isAuthorityOrAdmin]);

  useLiveRefresh(() => fetchResources(true), Boolean(user));

  useEffect(() => {
    fetchResources();
  }, [fetchResources]);


  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    setErrorMsg('');
    try {
      if (!selectedStorage) throw new Error('Choose a storage location. Create one in Storage locations first.');
      await createResource({
        storageId: selectedStorage,
        name: formData.name,
        category: formData.category,
        quantity: Number(formData.quantity),
        unit: formData.unit,

      });
      setShowCreateModal(false);
      setFormData({ name: '', category: RESOURCE_CATEGORIES[0], quantity: 100, unit: 'units', locationAddress: '' });
      await fetchResources();
    } catch (err: any) {
      setErrorMsg(Object.values(err.response?.data?.errors || {}).flat().join(' ') || err.response?.data?.message || err.message || 'Failed to create resource');
    } finally {
      setSubmitting(false);
    }
  };

  const handleAllocateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!showAllocateModal) return;
    setSubmitting(true);
    setErrorMsg('');
    try {
      await allocateResource(showAllocateModal.id, {
        incidentId: allocateData.incidentId,
        quantity: Number(allocateData.quantity),
        notes: allocateData.notes,
      });
      setShowAllocateModal(null);
      setAllocateData({ incidentId: '', quantity: 10, notes: '' });
      await fetchResources();
    } catch (err: any) {
      setErrorMsg(Object.values(err.response?.data?.errors || {}).flat().join(' ') || err.response?.data?.message || 'Failed to allocate resource');
    } finally {
      setSubmitting(false);
    }
  };

  const handleEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!showEditModal) return;
    setSubmitting(true);
    setErrorMsg('');
    try {
      await updateResource(showEditModal.id, {
        name: editData.name,
        category: editData.category,
        quantity: Number(editData.quantity),
        reason: editData.quantity !== showEditModal.quantity ? editData.reason.trim() : undefined,
        unit: editData.unit,
        status: editData.status as any,
      });
      setShowEditModal(null);
      await fetchResources();
    } catch (err: any) {
      setErrorMsg(Object.values(err.response?.data?.errors || {}).flat().join(' ') || err.response?.data?.message || 'Failed to update resource');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRelease = async (resourceId: string, incidentId: string) => {
    if (submitting) return;
    setActionError('');
    if (!confirm('Are you sure you want to release this resource reservation?')) return;
    try {
      setSubmitting(true);
      await releaseResource(resourceId, { incidentId });
      await fetchResources();
    } catch (err) {
      setActionError('Unable to release this allocation. Please retry.');
    } finally { setSubmitting(false); }
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Are you sure you want to delete this resource?')) return;
    try {
      setSubmitting(true);
      await deleteResource(id);
      await fetchResources();
    } catch (err) {
      setActionError('Unable to delete this resource. Please retry.');
    } finally { setSubmitting(false); }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'AVAILABLE':
        return <Badge variant="success" className="flex items-center gap-1"><CheckCircle2 size={12} /> Available</Badge>;
      case 'LOW_STOCK':
        return <Badge variant="warning" className="flex items-center gap-1"><AlertTriangle size={12} /> Low Stock</Badge>;
      case 'DEPLETED':
        return <Badge variant="danger" className="flex items-center gap-1"><ShieldAlert size={12} /> Depleted</Badge>;
      case 'MAINTENANCE':
        return <Badge className="bg-slate-200 text-slate-700 flex items-center gap-1"><Wrench size={12} /> Maintenance</Badge>;
      default:
        return <Badge>{status}</Badge>;
    }
  };

  return (
    <div className="space-y-6">
      {loadError && <ErrorNotice message={loadError} onRetry={() => void fetchResources()} />}
      {actionError && <ErrorNotice message={actionError} />}
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-950 flex items-center gap-2.5">
            <Package className="text-orange-800" size={26} />
            Resource inventory
          </h1>
          <p className="text-slate-600 text-sm mt-1">
            Track disaster supplies, emergency equipment, and incident reservations.
          </p>
        </div>

        {isAuthorityOrAdmin && (
          <Button onClick={() => { setErrorMsg(''); setShowCreateModal(true); }} className="flex items-center gap-2 bg-orange-700 hover:bg-orange-800">
            <Plus size={16} /> Add Resource
          </Button>
        )}
      </div>

      {/* Filters */}
      <Card className="p-4 bg-white/80 border-slate-200 flex flex-wrap gap-4 items-center">
        <div className="flex items-center gap-2 text-slate-600 text-sm">
          <Filter size={16} />
          <span>Filter by:</span>
        </div>

        <select
          aria-label="Filter resources by category" value={selectedCategory}
          onChange={(e) => setSelectedCategory(e.target.value)}
          className="bg-slate-100 text-slate-800 text-sm rounded-lg px-3 py-1.5 border border-slate-300 focus:outline-none focus:border-orange-500"
        >
          <option value="">All Categories</option>
          {RESOURCE_CATEGORIES.map((cat) => (
            <option key={cat} value={cat}>{cat}</option>
          ))}
        </select>

        <select
          aria-label="Filter resources by status" value={selectedStatus}
          onChange={(e) => setSelectedStatus(e.target.value)}
          className="bg-slate-100 text-slate-800 text-sm rounded-lg px-3 py-1.5 border border-slate-300 focus:outline-none focus:border-orange-500"
        >
          <option value="">All Statuses</option>
          {RESOURCE_STATUSES.map((st) => (
            <option key={st} value={st}>{st.replace('_', ' ')}</option>
          ))}
        </select>

        <Button variant="ghost" size="sm" onClick={() => fetchResources()} className="ml-auto text-slate-600 hover:text-slate-950">
          <RefreshCw size={14} className="mr-1" /> Refresh
        </Button>
      </Card>

      {/* Resource Grid */}
      {loading ? (
        <div className="py-20 text-center text-slate-600">Loading resources inventory…</div>
      ) : loadError && resources.length === 0 ? null : resources.length === 0 ? (
        <Card className="text-center py-16 text-slate-600 bg-white/50">
          <Package className="mx-auto text-slate-600 mb-3" size={36} />
          <p className="text-sm font-medium">No resources found matching filters.</p>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {resources.map((item) => {
            const isAvailable = item.status === 'AVAILABLE' || item.status === 'LOW_STOCK';
            return (
              <Card key={item.id} className="bg-white border-slate-200 flex flex-col justify-between hover:border-slate-300 transition-colors">
                <div>
                  <div className="flex items-start justify-between gap-3 mb-3">
                    <div>
                      <span className="text-xs text-orange-800 font-semibold uppercase tracking-wider block mb-0.5">
                        {item.category}
                      </span>
                      <h3 className="text-lg font-bold text-slate-950 record-name">{item.name}</h3><p className="text-xs text-slate-600">{item.location?.address || 'No source location'} · Reserved for shelters: {item.shelterReserved || 0} {item.unit}</p>
                    </div>
                    {getStatusBadge(item.status)}
                  </div>

                  {/* Stock bar */}
                  <div className="my-4 space-y-1.5">
                    <div className="flex justify-between text-xs font-medium">
                      <span className="text-slate-600">Available / Total</span>
                      <span className="text-slate-950 font-mono">
                        {item.availableQuantity} / {item.quantity} {item.unit}
                      </span>
                    </div>
                    <div className="w-full bg-slate-100 rounded-full h-2 overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${
                          item.status === 'AVAILABLE'
                            ? 'bg-emerald-500'
                            : item.status === 'LOW_STOCK'
                            ? 'bg-orange-700'
                            : 'bg-rose-500'
                        }`}
                        style={{
                          width: `${Math.min(100, Math.max(0, item.quantity > 0 ? (item.availableQuantity / item.quantity) * 100 : 0))}%`,
                        }}
                      />
                    </div>
                  </div>

                  {item.location?.address && (
                    <p className="text-xs text-slate-600 mb-3">
                      📍 <span className="text-slate-700">{item.location.address}</span>
                    </p>
                  )}

                  {/* Allocations list */}
                  {item.allocations && item.allocations.length > 0 && (
                    <div className="mt-4 pt-3 border-t border-slate-200/80 space-y-2">
                      <p className="text-xs text-slate-600 font-semibold">Reserved for incidents:</p>
                      {item.allocations.map((alloc, idx) => (
                        <div key={idx} className="flex items-center justify-between text-xs bg-slate-100/60 p-2 rounded border border-slate-200">
                          <div>
                            <p className="text-slate-800 font-medium truncate max-w-[170px]">
                              {alloc.incidentTitle || `Incident #${alloc.incidentId.slice(-6)}`}
                            </p>
                            <p className="text-xs text-slate-600 font-mono">
                              Qty: {alloc.quantity} {item.unit}
                            </p>
                          </div>
                          {isAuthorityOrAdmin && (
                            <button
                              disabled={submitting} onClick={() => handleRelease(item.id, alloc.incidentId)}
                              className="text-slate-600 hover:text-orange-800 text-xs underline ml-2"
                              title="Release allocation"
                            >
                              Release
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Actions */}
                {isAuthorityOrAdmin && (
                  <div className="mt-5 pt-3 border-t border-slate-200/80 flex items-center justify-between gap-2">
                    <Button
                      size="sm"
                      disabled={submitting || !incidents.length || !isAvailable || item.availableQuantity <= 0} title={!incidents.length ? 'No active incidents available' : 'Reserve for an incident'}
                      onClick={() => {
                        setErrorMsg(''); setShowAllocateModal(item);
                        setAllocateData({ incidentId: incidents[0]?.id || '', quantity: Math.min(10, item.availableQuantity), notes: '' });
                      }}
                      className="flex-1 bg-orange-500/20 text-orange-800 hover:bg-orange-500/30 border border-orange-500/30 text-xs"
                    >
                      <Send size={12} className="mr-1.5" /> Allocate
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        setErrorMsg(''); setShowEditModal(item);
                        setEditData({
                          name: item.name,
                          category: item.category,
                          quantity: item.quantity,
                          reason: '',
                          unit: item.unit,
                          status: item.status === 'MAINTENANCE' ? 'MAINTENANCE' : 'AVAILABLE',
                        });
                      }}
                      className="text-slate-600 hover:text-slate-950"
                    >
                      <span className="sr-only">Edit {item.name}</span><Edit size={14} />
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={submitting} onClick={() => handleDelete(item.id)}
                      className="text-slate-600 hover:text-rose-700"
                    >
                      <span className="sr-only">Delete {item.name}</span><Trash2 size={14} />
                    </Button>
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      )}

      {isAuthorityOrAdmin && <StorageManager resources={resources} onChange={() => void fetchResources(true)}/>}
      {/* Modal: Create Resource */}
      {showCreateModal && (
        <Modal isOpen={Boolean(showCreateModal)} onClose={() => setShowCreateModal(false)} title="Add emergency resource" busy={submitting}>

            {errorMsg && <p role="alert" className="text-xs text-rose-700 bg-rose-100/50 p-2 rounded border border-rose-300">{errorMsg}</p>}

            <form onSubmit={handleCreateSubmit} className="space-y-3"><label className="block text-sm">Storage location<select required className="w-full rounded-lg bg-slate-100 p-2 mt-1" value={selectedStorage} onChange={e => setSelectedStorage(e.target.value)}><option value="">Select source location</option>{storage.map(s => <option key={s._id} value={s._id}>{s.name} · {s.address}</option>)}</select></label>{!storage.length && <p className="text-orange-800 text-sm">Close this form and add a location under Storage locations first.</p>}
              <div>
                <label htmlFor="resource-field-1" className="block text-xs font-semibold text-slate-700 mb-1">Resource Item Name</label>
                <input id="resource-field-1"
                  type="text"
                  required
                  minLength={2} maxLength={120}
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  placeholder="e.g. High-Capacity Water Pumps"
                  className="w-full bg-slate-100 border border-slate-300 rounded-lg p-2.5 text-sm text-slate-950 focus:outline-none focus:border-orange-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="resource-field-2" className="block text-xs font-semibold text-slate-700 mb-1">Category</label>
                  <select id="resource-field-2"
                    value={formData.category}
                    onChange={(e) => setFormData({ ...formData, category: e.target.value as any })}
                    className="w-full bg-slate-100 border border-slate-300 rounded-lg p-2.5 text-sm text-slate-950 focus:outline-none focus:border-orange-500"
                  >
                    {RESOURCE_CATEGORIES.map((c: any) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="resource-field-3" className="block text-xs font-semibold text-slate-700 mb-1">Unit Type</label>
                  <input id="resource-field-3"
                    type="text"
                    required
                    maxLength={40}
                    value={formData.unit}
                    onChange={(e) => setFormData({ ...formData, unit: e.target.value })}
                    placeholder="units, liters, boxes"
                    className="w-full bg-slate-100 border border-slate-300 rounded-lg p-2.5 text-sm text-slate-950 focus:outline-none focus:border-orange-500"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="resource-field-4" className="block text-xs font-semibold text-slate-700 mb-1">Total Quantity</label>
                <input id="resource-field-4"
                  type="number" inputMode="numeric" step={1}
                  min="0" max="1000000000"
                  required
                  value={Number.isFinite(formData.quantity) ? formData.quantity : ''}
                  onChange={(e) => setFormData({ ...formData, quantity: e.target.valueAsNumber })}
                  className="w-full bg-slate-100 border border-slate-300 rounded-lg p-2.5 text-sm text-slate-950 focus:outline-none focus:border-orange-500"
                />
              </div>



              <div className="flex items-center justify-end gap-3 pt-3">
                <Button type="button" disabled={submitting} variant="ghost" onClick={() => setShowCreateModal(false)}>Cancel</Button>
                <Button type="submit" disabled={submitting} className="bg-orange-700 hover:bg-orange-800">
                  {submitting ? 'Creating…' : 'Create Resource'}
                </Button>
              </div>
            </form>
        </Modal>
      )}

      {/* Modal: Allocate Resource */}
      {showAllocateModal && (
        <Modal isOpen={Boolean(showAllocateModal)} onClose={() => setShowAllocateModal(null)} title="Reserve resource" busy={submitting}>

            <p className="text-xs text-slate-600">
              Available Inventory: <strong className="text-emerald-700 font-mono">{showAllocateModal.availableQuantity} {showAllocateModal.unit}</strong>
            </p>

            {errorMsg && <p className="text-xs text-rose-700 bg-rose-100/50 p-2 rounded border border-rose-300">{errorMsg}</p>}

            <form onSubmit={handleAllocateSubmit} className="space-y-3">
              <div>
                <label htmlFor="resource-field-6" className="block text-xs font-semibold text-slate-700 mb-1">Target Active Incident</label>
                <select id="resource-field-6"
                  required
                  value={allocateData.incidentId}
                  onChange={(e) => setAllocateData({ ...allocateData, incidentId: e.target.value })}
                  className="w-full bg-slate-100 border border-slate-300 rounded-lg p-2.5 text-sm text-slate-950 focus:outline-none focus:border-orange-500"
                >
                  <option value="">Select an incident…</option>
                  {incidents.map((inc) => (
                    <option key={inc.id} value={inc.id}>{inc.title}</option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="resource-field-7" className="block text-xs font-semibold text-slate-700 mb-1">Allocation Quantity</label>
                <input id="resource-field-7"
                  type="number" inputMode="numeric" step={1}
                  min="1"
                  max={showAllocateModal.availableQuantity}
                  required
                  value={Number.isFinite(allocateData.quantity) ? allocateData.quantity : ''}
                  onChange={(e) => setAllocateData({ ...allocateData, quantity: e.target.valueAsNumber })}
                  className="w-full bg-slate-100 border border-slate-300 rounded-lg p-2.5 text-sm text-slate-950 focus:outline-none focus:border-orange-500"
                />
              </div>

              <div>
                <label htmlFor="resource-field-8" className="block text-xs font-semibold text-slate-700 mb-1">Dispatch Notes</label>
                <input id="resource-field-8"
                  type="text"
                  value={allocateData.notes}
                  onChange={(e) => setAllocateData({ ...allocateData, notes: e.target.value })}
                  placeholder="Purpose of this reservation"
                  className="w-full bg-slate-100 border border-slate-300 rounded-lg p-2.5 text-sm text-slate-950 focus:outline-none focus:border-orange-500"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-3">
                <Button type="button" disabled={submitting} variant="ghost" onClick={() => setShowAllocateModal(null)}>Cancel</Button>
                <Button type="submit" disabled={submitting} className="bg-orange-700 hover:bg-orange-800">
                  {submitting ? 'Allocating…' : 'Reserve for incident'}
                </Button>
              </div>
            </form>
        </Modal>
      )}

      {/* Modal: Edit Resource */}
      {showEditModal && (
        <Modal isOpen={Boolean(showEditModal)} onClose={() => setShowEditModal(null)} title="Edit resource" busy={submitting}>

            {errorMsg && <p className="text-xs text-rose-700 bg-rose-100/50 p-2 rounded border border-rose-300">{errorMsg}</p>}

            <form onSubmit={handleEditSubmit} className="space-y-3">
              <div>
                <label htmlFor="resource-field-9" className="block text-xs font-semibold text-slate-700 mb-1">Name</label>
                <input id="resource-field-9"
                  type="text"
                  required
                  minLength={2} maxLength={120}
                  value={editData.name}
                  onChange={(e) => setEditData({ ...editData, name: e.target.value })}
                  className="w-full bg-slate-100 border border-slate-300 rounded-lg p-2.5 text-sm text-slate-950 focus:outline-none focus:border-orange-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="resource-field-10" className="block text-xs font-semibold text-slate-700 mb-1">Total Quantity</label>
                  <input id="resource-field-10"
                    type="number" inputMode="numeric" step={1}
                    min="0" max="1000000000"
                    required
                    value={Number.isFinite(editData.quantity) ? editData.quantity : ''}
                    onChange={(e) => setEditData({ ...editData, quantity: e.target.valueAsNumber })}
                    className="w-full bg-slate-100 border border-slate-300 rounded-lg p-2.5 text-sm text-slate-950 focus:outline-none focus:border-orange-500"
                  />
                </div>
                <div>
                  <label htmlFor="resource-field-11" className="block text-xs font-semibold text-slate-700 mb-1">Availability mode</label>
                  <select id="resource-field-11"
                    value={editData.status}
                    onChange={(e) => setEditData({ ...editData, status: e.target.value })}
                    className="w-full bg-slate-100 border border-slate-300 rounded-lg p-2.5 text-sm text-slate-950 focus:outline-none focus:border-orange-500"
                  >
                    <option value="AVAILABLE">Available</option>
                    <option value="MAINTENANCE">Maintenance</option>
                  </select>
                </div>
              </div>

              {editData.quantity !== showEditModal.quantity && (
                <label className="block text-sm font-semibold">Reason for stock adjustment
                  <select required value={editData.reason}
                    onChange={e => setEditData({ ...editData, reason: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-400 p-3">
                    <option value="">Select a reason</option>
                    {['Physical count','New delivery','Damage or expiry','Data correction','Return to supplier'].map(reason =>
                      <option key={reason} value={reason}>{reason}</option>)}
                  </select>
                </label>
              )}

              <div className="flex items-center justify-end gap-3 pt-3">
                <Button type="button" disabled={submitting} variant="ghost" onClick={() => setShowEditModal(null)}>Cancel</Button>
                <Button type="submit" disabled={submitting} className="bg-orange-700 hover:bg-orange-800">
                  {submitting ? 'Saving…' : 'Save Changes'}
                </Button>
              </div>
            </form>
        </Modal>
      )}
    </div>
  );
}
