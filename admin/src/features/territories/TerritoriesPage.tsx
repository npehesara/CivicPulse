import React, { useEffect, useMemo, useState } from 'react';
import { MapPin, Pencil, Plus, Trash2, X } from 'lucide-react';
import { getAccessToken, isDevPreviewActive } from '../auth/authService';
import { DeleteTerritoryModal } from './DeleteTerritoryModal';
import { TerritoryFormModal } from './TerritoryFormModal';
import {
  createTerritory,
  deleteTerritory,
  fetchTerritories,
  updateTerritory,
} from './territoriesService';
import type { TerritoryItem, TerritoryPayload } from '../../types/territories';

export const TerritoriesPage: React.FC = () => {
  const [territories, setTerritories] = useState<TerritoryItem[]>([]);
  const [reloadCount, setReloadCount] = useState(0);
  const [loadedKey, setLoadedKey] = useState('');

  const [loadError, setLoadError] = useState('');
  const [successMessage, setSuccessMessage] = useState('');

  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingTerritory, setEditingTerritory] = useState<TerritoryItem | null>(null);
  const [defaultParentProvinceId, setDefaultParentProvinceId] = useState<number | null>(
    null
  );
  const [deletingTerritory, setDeletingTerritory] = useState<TerritoryItem | null>(null);

  const isPreviewMode = !getAccessToken() && isDevPreviewActive();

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

  const { provinces, districtsByProvince, unassignedTerritories } = useMemo(() => {
    const provinceList = territories
      .filter((t) => (t.territoryType || '').toUpperCase() === 'PROVINCE')
      .sort((a, b) => a.territoryName.localeCompare(b.territoryName));

    const provinceIds = new Set(provinceList.map((p) => p.territoryId));
    const grouped = new Map<number, TerritoryItem[]>();
    const unassigned: TerritoryItem[] = [];

    for (const item of territories) {
      if ((item.territoryType || '').toUpperCase() === 'PROVINCE') {
        continue;
      }
      if (item.parentTerritoryId !== null && provinceIds.has(item.parentTerritoryId)) {
        const list = grouped.get(item.parentTerritoryId) ?? [];
        list.push(item);
        grouped.set(item.parentTerritoryId, list);
      } else {
        unassigned.push(item);
      }
    }

    for (const list of grouped.values()) {
      list.sort((a, b) => a.territoryName.localeCompare(b.territoryName));
    }
    unassigned.sort((a, b) => a.territoryName.localeCompare(b.territoryName));

    return {
      provinces: provinceList,
      districtsByProvince: grouped,
      unassignedTerritories: unassigned,
    };
  }, [territories]);

  const handleOpenAdd = (parentProvinceId: number | null = null) => {
    setEditingTerritory(null);
    setDefaultParentProvinceId(parentProvinceId);
    setIsFormOpen(true);
  };

  const handleOpenEdit = (territory: TerritoryItem) => {
    setEditingTerritory(territory);
    setDefaultParentProvinceId(null);
    setIsFormOpen(true);
  };

  const handleFormSubmit = async (payload: TerritoryPayload) => {
    if (editingTerritory) {
      const updated = await updateTerritory(editingTerritory.territoryId, payload);
      setSuccessMessage(`Updated "${updated.territoryName}" successfully.`);
    } else {
      const created = await createTerritory(payload);
      setSuccessMessage(`Added "${created.territoryName}" successfully.`);
    }
    setIsFormOpen(false);
    setEditingTerritory(null);
    setDefaultParentProvinceId(null);
    setReloadCount((c) => c + 1);
  };

  const handleConfirmDelete = async () => {
    if (!deletingTerritory) return;
    const deletedName = deletingTerritory.territoryName;
    await deleteTerritory(deletingTerritory.territoryId);
    setDeletingTerritory(null);
    setSuccessMessage(`Deleted "${deletedName}" successfully.`);
    setReloadCount((c) => c + 1);
  };

  const getChildCount = (territoryId: number) => {
    return territories.filter((t) => t.parentTerritoryId === territoryId).length;
  };

  const districtCount = territories.filter(
    (t) => (t.territoryType || '').toUpperCase() === 'DISTRICT'
  ).length;

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-heading">Territories</h1>
          <p className="page-subheading">
            Manage Provinces and their nested Districts across CivicPulse.
          </p>
        </div>

        <div className="header-actions">
          {isPreviewMode ? (
            <span className="demo-pill">Sample Preview Data (Dev Mode)</span>
          ) : (
            <span className="demo-pill">
              {provinces.length} provinces • {districtCount} districts
            </span>
          )}
          <button
            type="button"
            className="btn-primary"
            onClick={() => handleOpenAdd(null)}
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

      {loading ? (
        <div className="card" style={{ padding: 36, textAlign: 'center', color: 'var(--text-muted)' }}>
          Loading territories...
        </div>
      ) : territories.length === 0 ? (
        <div className="card" style={{ padding: 36, textAlign: 'center', color: 'var(--text-muted)' }}>
          No territories found. Click &ldquo;Add Territory&rdquo; to create your first Province.
        </div>
      ) : (
        <div className="hierarchy-list">
          {provinces.map((province) => {
            const childDistricts = districtsByProvince.get(province.territoryId) ?? [];
            return (
              <section
                key={province.territoryId}
                className="card province-card"
                aria-label={`${province.territoryName} hierarchy`}
              >
                <div className="province-header">
                  <div className="province-title-group">
                    <div className="province-icon" aria-hidden="true">
                      <MapPin size={18} />
                    </div>
                    <div>
                      <div className="province-name-row">
                        <h2 className="province-name">{province.territoryName}</h2>
                        <span className="badge badge-public">
                          {province.territoryType || 'PROVINCE'}
                        </span>
                      </div>
                      <div className="province-meta">
                        {childDistricts.length} district
                        {childDistricts.length === 1 ? '' : 's'}
                      </div>
                    </div>
                  </div>

                  <div className="action-group">
                    <button
                      type="button"
                      className="btn-secondary"
                      onClick={() => handleOpenAdd(province.territoryId)}
                    >
                      <Plus size={14} aria-hidden="true" />
                      <span>Add District</span>
                    </button>
                    <button
                      type="button"
                      className="btn-secondary"
                      onClick={() => handleOpenEdit(province)}
                      aria-label={`Edit ${province.territoryName}`}
                    >
                      <Pencil size={14} aria-hidden="true" />
                      <span>Edit</span>
                    </button>
                    <button
                      type="button"
                      className="btn-secondary btn-danger-outline"
                      onClick={() => setDeletingTerritory(province)}
                      aria-label={`Delete ${province.territoryName}`}
                    >
                      <Trash2 size={14} aria-hidden="true" />
                      <span>Delete</span>
                    </button>
                  </div>
                </div>

                {childDistricts.length === 0 ? (
                  <div className="district-empty">
                    No districts assigned to this province yet.
                  </div>
                ) : (
                  <div className="table-responsive">
                    <table className="data-table">
                      <thead>
                        <tr>
                          <th>District Name</th>
                          <th>Type</th>
                          <th>Parent Province</th>
                          <th className="text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody>
                        {childDistricts.map((district) => (
                          <tr key={district.territoryId}>
                            <td className="district-name-cell">
                              <span className="tree-branch" aria-hidden="true" />
                              <span className="table-title" style={{ marginBottom: 0 }}>
                                {district.territoryName}
                              </span>
                            </td>
                            <td>
                              <span className="badge badge-neutral">
                                {district.territoryType || 'DISTRICT'}
                              </span>
                            </td>
                            <td>
                              {district.parentTerritoryName || province.territoryName}
                            </td>
                            <td className="text-right">
                              <div className="action-group">
                                <button
                                  type="button"
                                  className="btn-secondary"
                                  onClick={() => handleOpenEdit(district)}
                                  aria-label={`Edit ${district.territoryName}`}
                                >
                                  <Pencil size={14} aria-hidden="true" />
                                  <span>Edit</span>
                                </button>
                                <button
                                  type="button"
                                  className="btn-secondary btn-danger-outline"
                                  onClick={() => setDeletingTerritory(district)}
                                  aria-label={`Delete ${district.territoryName}`}
                                >
                                  <Trash2 size={14} aria-hidden="true" />
                                  <span>Delete</span>
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            );
          })}

          {unassignedTerritories.length > 0 && (
            <section className="card" aria-label="Other or Unassigned Territories">
              <div className="card-header">
                <div>
                  <h2 className="card-title">Other / Unassigned Territories</h2>
                  <p className="card-subtitle">
                    Territories without a parent Province assigned
                  </p>
                </div>
              </div>
              <div className="table-responsive">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Territory Name</th>
                      <th>Type</th>
                      <th>Parent Territory</th>
                      <th className="text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {unassignedTerritories.map((item) => (
                      <tr key={item.territoryId}>
                        <td>
                          <span className="table-title" style={{ marginBottom: 0 }}>
                            {item.territoryName}
                          </span>
                        </td>
                        <td>
                          <span className="badge badge-neutral">
                            {item.territoryType || 'UNSPECIFIED'}
                          </span>
                        </td>
                        <td>{item.parentTerritoryName || 'None'}</td>
                        <td className="text-right">
                          <div className="action-group">
                            <button
                              type="button"
                              className="btn-secondary"
                              onClick={() => handleOpenEdit(item)}
                              aria-label={`Edit ${item.territoryName}`}
                            >
                              <Pencil size={14} aria-hidden="true" />
                              <span>Edit</span>
                            </button>
                            <button
                              type="button"
                              className="btn-secondary btn-danger-outline"
                              onClick={() => setDeletingTerritory(item)}
                              aria-label={`Delete ${item.territoryName}`}
                            >
                              <Trash2 size={14} aria-hidden="true" />
                              <span>Delete</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </div>
      )}

      {isFormOpen && (
        <TerritoryFormModal
          key={
            editingTerritory
              ? `edit-territory-${editingTerritory.territoryId}`
              : `add-territory-${defaultParentProvinceId ?? 'top'}`
          }
          initialTerritory={editingTerritory}
          provinces={provinces}
          defaultParentProvinceId={defaultParentProvinceId}
          childDistrictCount={
            editingTerritory ? getChildCount(editingTerritory.territoryId) : 0
          }
          onSubmit={handleFormSubmit}
          onClose={() => {
            setIsFormOpen(false);
            setEditingTerritory(null);
            setDefaultParentProvinceId(null);
          }}
        />
      )}

      {deletingTerritory && (
        <DeleteTerritoryModal
          key={`delete-territory-${deletingTerritory.territoryId}`}
          territory={deletingTerritory}
          childDistrictCount={getChildCount(deletingTerritory.territoryId)}
          onConfirm={handleConfirmDelete}
          onClose={() => setDeletingTerritory(null)}
        />
      )}
    </div>
  );
};
