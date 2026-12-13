import React, { useEffect, useMemo, useRef, useState } from 'react';
import { MapPin, Pencil, Plus, RotateCcw, Search, Trash2, X } from 'lucide-react';
import { DeleteTerritoryModal } from './DeleteTerritoryModal';
import { TerritoryFormModal } from './TerritoryFormModal';
import { classifyBoundary, type BoundaryStatus } from './geoJsonUtils';
import {
  DEFAULT_TERRITORY_PAGE_SIZE,
  TERRITORY_PAGE_SIZE_OPTIONS,
  findPageForItemIndex,
  getVisiblePageNumbers,
  paginateItems,
} from './paginationUtils';
import {
  createTerritory,
  deleteTerritory,
  fetchTerritories,
  updateTerritory,
} from './territoriesService';
import type { TerritoryItem, TerritoryPayload } from '../../types/territories';

const formatShortDate = (value: string | null) => {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
};

const renderBoundaryBadge = (status: BoundaryStatus) => {
  if (status === 'valid') {
    return <span className="badge badge-success">Valid GeoJSON</span>;
  }
  if (status === 'missing') {
    return <span className="badge badge-pending">No Boundary</span>;
  }
  return <span className="badge badge-danger">Legacy / Invalid</span>;
};

export const TerritoriesPage: React.FC = () => {
  const [territories, setTerritories] = useState<TerritoryItem[]>([]);
  const [reloadCount, setReloadCount] = useState(0);
  const [loadedKey, setLoadedKey] = useState('');

  const [loadError, setLoadError] = useState('');
  const [successMessage, setSuccessMessage] = useState('');

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('all');
  const [boundaryFilter, setBoundaryFilter] = useState<'all' | BoundaryStatus>('all');
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState<number>(DEFAULT_TERRITORY_PAGE_SIZE);
  const pendingFocusTerritoryIdRef = useRef<number | null>(null);

  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingTerritory, setEditingTerritory] = useState<TerritoryItem | null>(null);
  const [deletingTerritory, setDeletingTerritory] = useState<TerritoryItem | null>(null);

  const currentKey = String(reloadCount);
  const loading = loadedKey !== currentKey;

  useEffect(() => {
    let cancelled = false;

    fetchTerritories()
      .then((list) => {
        if (cancelled) return;
        setTerritories(list);
        setLoadError('');
        setLoadedKey(currentKey);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        const message =
          err instanceof Error
            ? err.message
            : 'Unable to load territories from the server.';
        setLoadError(message);
        setTerritories([]);
        setLoadedKey(currentKey);
      });

    return () => {
      cancelled = true;
    };
  }, [currentKey]);

  const filteredTerritories = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return [...territories]
      .filter((t) => {
        if (query && !t.territoryName.toLowerCase().includes(query)) {
          return false;
        }
        if (statusFilter === 'active' && !t.isActive) {
          return false;
        }
        if (statusFilter === 'inactive' && t.isActive) {
          return false;
        }
        if (boundaryFilter !== 'all') {
          const status = classifyBoundary(t.boundaryGeometry);
          if (status !== boundaryFilter) {
            return false;
          }
        }
        return true;
      })
      .sort((a, b) => a.territoryName.localeCompare(b.territoryName));
  }, [territories, searchQuery, statusFilter, boundaryFilter]);

  const pagination = useMemo(
    () => paginateItems(filteredTerritories, currentPage, pageSize),
    [filteredTerritories, currentPage, pageSize]
  );

  const visiblePageNumbers = useMemo(
    () => getVisiblePageNumbers(pagination.currentPage, pagination.totalPages),
    [pagination.currentPage, pagination.totalPages]
  );

  useEffect(() => {
    const focusId = pendingFocusTerritoryIdRef.current;
    if (focusId === null) return;
    const index = filteredTerritories.findIndex((t) => t.territoryId === focusId);
    pendingFocusTerritoryIdRef.current = null;
    setCurrentPage(index >= 0 ? findPageForItemIndex(index, pageSize) : 1);
  }, [filteredTerritories, pageSize]);

  const activeCount = useMemo(
    () => territories.filter((t) => Boolean(t.isActive)).length,
    [territories]
  );

  const hasFilters =
    Boolean(searchQuery.trim()) || statusFilter !== 'all' || boundaryFilter !== 'all';

  const handleResetFilters = () => {
    setSearchQuery('');
    setStatusFilter('all');
    setBoundaryFilter('all');
    setCurrentPage(1);
  };

  const handleOpenAdd = () => {
    setEditingTerritory(null);
    setIsFormOpen(true);
  };

  const handleOpenEdit = (territory: TerritoryItem) => {
    setEditingTerritory(territory);
    setIsFormOpen(true);
  };

  const handleFormSubmit = async (payload: TerritoryPayload) => {
    if (editingTerritory) {
      const updated = await updateTerritory(editingTerritory.territoryId, payload);
      setSuccessMessage(`Updated "${updated.territoryName}" successfully.`);
    } else {
      const created = await createTerritory(payload);
      pendingFocusTerritoryIdRef.current = created.territoryId;
      setSuccessMessage(`Added "${created.territoryName}" successfully.`);
    }
    setIsFormOpen(false);
    setEditingTerritory(null);
    setReloadCount((c) => c + 1);
  };

  const handleConfirmDelete = async () => {
    if (!deletingTerritory) return;
    const deletedName = deletingTerritory.territoryName;
    await deleteTerritory(deletingTerritory.territoryId);
    setDeletingTerritory(null);
    setIsFormOpen(false);
    setEditingTerritory(null);
    setSuccessMessage(`Deleted "${deletedName}" successfully.`);
    setReloadCount((c) => c + 1);
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-heading">Territories</h1>
          <p className="page-subheading">
            Manage custom CivicPulse territories and their interactive GeoJSON map boundaries.
          </p>
        </div>

        <div className="header-actions">
          <span className="demo-pill">
            {territories.length} total • {activeCount} active
          </span>
          <button
            type="button"
            className="btn-primary"
            onClick={handleOpenAdd}
          >
            <Plus size={16} aria-hidden="true" />
            <span>Add Territory</span>
          </button>
        </div>
      </div>

      {successMessage && (
        <div className="success-banner" role="status">
          <span>{successMessage}</span>
          <button
            type="button"
            className="banner-close-btn"
            onClick={() => setSuccessMessage('')}
            aria-label="Dismiss success message"
          >
            <X size={16} />
          </button>
        </div>
      )}

      {loadError && (
        <div className="error-banner" role="alert">
          <span>{loadError}</span>
          <button
            type="button"
            className="btn-secondary"
            onClick={() => setReloadCount((c) => c + 1)}
          >
            Retry
          </button>
        </div>
      )}

      <div className="card filters-card">
        <div className="filters-grid">
          <div className="filter-field filter-search">
            <label htmlFor="territory-search" className="filter-label">
              Search
            </label>
            <div className="input-with-icon">
              <Search size={16} className="input-icon" aria-hidden="true" />
              <input
                id="territory-search"
                type="text"
                className="form-input with-icon territory-search-input"
                placeholder="Search by territory name..."
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setCurrentPage(1);
                }}
              />
            </div>
          </div>

          <div className="filter-field">
            <label htmlFor="territory-status-filter" className="filter-label">
              Status
            </label>
            <select
              id="territory-status-filter"
              className="form-select"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value as 'all' | 'active' | 'inactive');
                setCurrentPage(1);
              }}
            >
              <option value="all">All Statuses</option>
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
            </select>
          </div>

          <div className="filter-field">
            <label htmlFor="territory-boundary-filter" className="filter-label">
              Boundary
            </label>
            <select
              id="territory-boundary-filter"
              className="form-select"
              value={boundaryFilter}
              onChange={(e) => {
                setBoundaryFilter(e.target.value as 'all' | BoundaryStatus);
                setCurrentPage(1);
              }}
            >
              <option value="all">All Boundaries</option>
              <option value="valid">Valid GeoJSON</option>
              <option value="missing">No Boundary</option>
              <option value="legacy_or_invalid">Legacy / Invalid</option>
            </select>
          </div>

          {hasFilters && (
            <div className="filter-field filter-reset-field">
              <button
                type="button"
                className="btn-secondary"
                onClick={handleResetFilters}
              >
                <RotateCcw size={14} aria-hidden="true" />
                <span>Reset</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {loading ? (
        <div className="card" style={{ padding: 36, textAlign: 'center', color: 'var(--text-muted)' }}>
          Loading territories...
        </div>
      ) : filteredTerritories.length === 0 ? (
        <div className="card" style={{ padding: 36, textAlign: 'center', color: 'var(--text-muted)' }}>
          {territories.length === 0
            ? 'No territories found. Click "Add Territory" to create your first custom territory.'
            : 'No territories match the current search or filter criteria.'}
        </div>
      ) : (
        <div className="card table-card">
          <div className="table-scroll">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Territory Name</th>
                  <th>Status</th>
                  <th>Boundary</th>
                  <th>Created</th>
                  <th className="text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {pagination.items.map((territory) => {
                  const boundaryStatus = classifyBoundary(territory.boundaryGeometry);
                  return (
                    <tr key={territory.territoryId}>
                      <td>
                        <div className="detail-inline">
                          <MapPin size={16} style={{ color: 'var(--primary)', flexShrink: 0 }} aria-hidden="true" />
                          <span style={{ fontWeight: 600 }}>{territory.territoryName}</span>
                        </div>
                      </td>
                      <td>
                        <span
                          className={`badge ${
                            territory.isActive ? 'badge-success' : 'badge-pending'
                          }`}
                        >
                          {territory.isActive ? 'Active' : 'Inactive'}
                        </span>
                      </td>
                      <td>{renderBoundaryBadge(boundaryStatus)}</td>
                      <td>{formatShortDate(territory.createdAt)}</td>
                      <td className="text-right">
                        <div className="action-group" style={{ justifyContent: 'flex-end' }}>
                          <button
                            type="button"
                            className="btn-secondary"
                            onClick={() => handleOpenEdit(territory)}
                            aria-label={`Edit ${territory.territoryName}`}
                          >
                            <Pencil size={14} aria-hidden="true" />
                            <span>Edit</span>
                          </button>
                          <button
                            type="button"
                            className="btn-secondary btn-danger-outline"
                            onClick={() => setDeletingTerritory(territory)}
                            aria-label={`Delete ${territory.territoryName}`}
                          >
                            <Trash2 size={14} aria-hidden="true" />
                            <span>Delete</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="pagination-bar" aria-label="Territory list pagination">
            <div className="pagination-info-group">
              <span className="pagination-info">
                Showing {pagination.startIndex}–{pagination.endIndex} of{' '}
                {pagination.totalItems}{' '}
                {pagination.totalItems === 1 ? 'territory' : 'territories'}
              </span>
              <label className="pagination-size-label" htmlFor="territory-page-size">
                <span>Rows:</span>
                <select
                  id="territory-page-size"
                  className="form-select pagination-size-select"
                  value={pageSize}
                  onChange={(e) => {
                    setPageSize(Number(e.target.value));
                    setCurrentPage(1);
                  }}
                >
                  {TERRITORY_PAGE_SIZE_OPTIONS.map((sizeOption) => (
                    <option key={sizeOption} value={sizeOption}>
                      {sizeOption}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div className="pagination-actions">
              <button
                type="button"
                className="btn-secondary pagination-btn"
                onClick={() => setCurrentPage(Math.max(1, pagination.currentPage - 1))}
                disabled={pagination.currentPage <= 1}
              >
                Previous
              </button>

              {visiblePageNumbers.map((pageEntry, idx) =>
                pageEntry === 'ellipsis' ? (
                  <span key={`ellipsis-${idx}`} className="pagination-ellipsis" aria-hidden="true">
                    ...
                  </span>
                ) : (
                  <button
                    key={pageEntry}
                    type="button"
                    className={`${
                      pageEntry === pagination.currentPage ? 'btn-primary' : 'btn-secondary'
                    } pagination-btn`}
                    onClick={() => setCurrentPage(pageEntry)}
                    aria-current={pageEntry === pagination.currentPage ? 'page' : undefined}
                  >
                    {pageEntry}
                  </button>
                )
              )}

              <button
                type="button"
                className="btn-secondary pagination-btn"
                onClick={() =>
                  setCurrentPage(Math.min(pagination.totalPages, pagination.currentPage + 1))
                }
                disabled={pagination.currentPage >= pagination.totalPages}
              >
                Next
              </button>
            </div>
          </div>
        </div>
      )}

      {isFormOpen && (
        <TerritoryFormModal
          initialTerritory={editingTerritory}
          onSubmit={handleFormSubmit}
          onRequestDelete={(territory) => setDeletingTerritory(territory)}
          onClose={() => {
            setIsFormOpen(false);
            setEditingTerritory(null);
          }}
        />
      )}

      {deletingTerritory && (
        <DeleteTerritoryModal
          territory={deletingTerritory}
          onConfirm={handleConfirmDelete}
          onClose={() => setDeletingTerritory(null)}
        />
      )}
    </div>
  );
};
