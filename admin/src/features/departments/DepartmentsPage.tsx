import React, { useEffect, useMemo, useState } from 'react';
import { KeyRound, Pencil, Plus, RotateCcw, Search, Trash2, X } from 'lucide-react';
import { DeleteDepartmentModal } from './DeleteDepartmentModal';
import { DepartmentCredentialsModal } from './DepartmentCredentialsModal';
import { DepartmentFormModal } from './DepartmentFormModal';
import {
  createDepartment,
  deleteDepartment,
  fetchDepartments,
  fetchDepartmentTerritories,
  launchDepartmentPasswordPage,
  updateDepartment,
} from './departmentsService';
import type { TerritoryOption } from '../../types/complaints';
import type { DepartmentItem, DepartmentPayload } from '../../types/departments';

export const DepartmentsPage: React.FC = () => {
  const [departments, setDepartments] = useState<DepartmentItem[]>([]);
  const [territories, setTerritories] = useState<TerritoryOption[]>([]);

  const [searchName, setSearchName] = useState('');
  const [territoryFilter, setTerritoryFilter] = useState('');
  const [reloadCount, setReloadCount] = useState(0);
  const [loadedKey, setLoadedKey] = useState('');

  const [loadError, setLoadError] = useState('');
  const [successMessage, setSuccessMessage] = useState('');

  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingDepartment, setEditingDepartment] = useState<DepartmentItem | null>(null);
  const [credentialsDepartment, setCredentialsDepartment] = useState<DepartmentItem | null>(null);
  const [initialLaunchUrl, setInitialLaunchUrl] = useState<string | undefined>(undefined);
  const [deletingDepartment, setDeletingDepartment] = useState<DepartmentItem | null>(null);

  const currentKey = `${territoryFilter}::${reloadCount}`;
  const loading = loadedKey !== currentKey;

  useEffect(() => {
    let cancelled = false;
    fetchDepartmentTerritories()
      .then((list) => {
        if (!cancelled) {
          setTerritories(list);
        }
      })
      .catch(() => {
        // Territory options failed to load; table still works without crashing
      });

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;

    fetchDepartments(territoryFilter || undefined)
      .then((list) => {
        if (cancelled) return;
        setDepartments(list);
        setLoadError('');
        setLoadedKey(currentKey);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        const message =
          err instanceof Error
            ? err.message
            : 'Unable to load institutional profiles from the server.';
        setLoadError(message);
        setDepartments([]);
        setLoadedKey(currentKey);
      });

    return () => {
      cancelled = true;
    };
  }, [territoryFilter, currentKey]);

  const filteredDepartments = useMemo(() => {
    const query = searchName.trim().toLowerCase();
    if (!query) return departments;
    return departments.filter((dept) =>
      dept.departmentName.toLowerCase().includes(query)
    );
  }, [departments, searchName]);

  const handleOpenAdd = () => {
    setEditingDepartment(null);
    setIsFormOpen(true);
  };

  const handleOpenEdit = (dept: DepartmentItem) => {
    setEditingDepartment(dept);
    setIsFormOpen(true);
  };

  const handleFormSubmit = async (payload: DepartmentPayload) => {
    if (editingDepartment) {
      const updated = await updateDepartment(editingDepartment.departmentId, payload);
      setSuccessMessage(`Updated "${updated.departmentName}" successfully.`);
      setIsFormOpen(false);
      setEditingDepartment(null);
      setReloadCount((c) => c + 1);
    } else {
      const created = await createDepartment(payload);
      setIsFormOpen(false);
      setEditingDepartment(null);
      setReloadCount((c) => c + 1);

      try {
        const launchUrl = await launchDepartmentPasswordPage(created.departmentId);
        window.open(launchUrl, '_blank', 'noopener,noreferrer');
        setInitialLaunchUrl(launchUrl);
        setCredentialsDepartment(created);
        setSuccessMessage(
          `Created "${created.departmentName}". Complete initial password setup on the hosted CivicPulse page.`
        );
      } catch {
        setInitialLaunchUrl(undefined);
        setCredentialsDepartment(created);
        setSuccessMessage(
          `Created "${created.departmentName}". Use the password setup dialog to open the hosted password page.`
        );
      }
    }
  };

  const handleConfirmDelete = async () => {
    if (!deletingDepartment) return;
    const deletedName = deletingDepartment.departmentName;
    await deleteDepartment(deletingDepartment.departmentId);
    setDeletingDepartment(null);
    setSuccessMessage(`Deleted "${deletedName}" successfully.`);
    setReloadCount((c) => c + 1);
  };

  const handleCredentialsDone = () => {
    setCredentialsDepartment(null);
    setInitialLaunchUrl(undefined);
    setReloadCount((c) => c + 1);
  };

  const hasActiveFilters = Boolean(searchName) || Boolean(territoryFilter);

  const sortedTerritories = useMemo(
    () =>
      [...territories].sort((a, b) =>
        a.territoryName.localeCompare(b.territoryName)
      ),
    [territories]
  );

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-heading">Institutional Profiles</h1>
          <p className="page-subheading">
            View, add, edit, and manage government departments across territories.
          </p>
        </div>

        <div className="header-actions">
          <button type="button" className="btn-primary" onClick={handleOpenAdd}>
            <Plus size={16} aria-hidden="true" />
            <span>Add Institution</span>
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

      {/* Search & Territory Filter */}
      <section className="card filters-card" aria-label="Search and filter institutions">
        <div className="dept-filters-grid">
          <div className="filter-field">
            <label htmlFor="dept-search" className="filter-label">
              Search by Name
            </label>
            <div className="input-with-icon">
              <Search size={16} className="input-icon" aria-hidden="true" />
              <input
                id="dept-search"
                type="text"
                className="form-input with-icon"
                placeholder="Search institution or department name..."
                value={searchName}
                onChange={(e) => setSearchName(e.target.value)}
              />
            </div>
          </div>

          <div className="filter-field">
            <label htmlFor="dept-filter-territory" className="filter-label">
              Territory
            </label>
            <select
              id="dept-filter-territory"
              className="form-select"
              value={territoryFilter}
              onChange={(e) => setTerritoryFilter(e.target.value)}
            >
              <option value="">All Territories</option>
              {sortedTerritories.map((t) => (
                <option key={t.territoryId} value={String(t.territoryId)}>
                  {t.territoryName}
                </option>
              ))}
            </select>
          </div>

          {hasActiveFilters && (
            <div className="filter-field">
              <button
                type="button"
                className="btn-secondary"
                style={{ height: 38 }}
                onClick={() => {
                  setSearchName('');
                  setTerritoryFilter('');
                }}
              >
                <RotateCcw size={14} aria-hidden="true" />
                <span>Clear</span>
              </button>
            </div>
          )}
        </div>
      </section>

      {/* Institutions Table */}
      <section className="card" aria-label="Institutional Profiles List">
        <div className="table-responsive">
          <table className="data-table">
            <thead>
              <tr>
                <th>Institution / Department</th>
                <th>Contact Number</th>
                <th>Email</th>
                <th>Territory</th>
                <th>Portal Account</th>
                <th className="text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={6} className="table-empty">
                    Loading institutional profiles...
                  </td>
                </tr>
              ) : filteredDepartments.length === 0 ? (
                <tr>
                  <td colSpan={6} className="table-empty">
                    {hasActiveFilters
                      ? 'No institutions match your search or territory filter.'
                      : 'No institutional profiles found.'}
                  </td>
                </tr>
              ) : (
                filteredDepartments.map((dept) => (
                  <tr key={dept.departmentId}>
                    <td>
                      <div className="table-title">{dept.departmentName}</div>
                      {dept.description && (
                        <div className="table-subtext">{dept.description}</div>
                      )}
                    </td>
                    <td className="nowrap">{dept.contactNumber || '—'}</td>
                    <td>{dept.email || '—'}</td>
                    <td>
                      {dept.territoryName ? (
                        <span className="badge badge-public">{dept.territoryName}</span>
                      ) : (
                        <span className="badge badge-neutral">Unassigned</span>
                      )}
                    </td>
                    <td>
                      {dept.hasAccount ? (
                        <span className="badge badge-success">Account Linked</span>
                      ) : (
                        <span className="badge badge-neutral">Not Provisioned</span>
                      )}
                    </td>
                    <td className="text-right">
                      <div className="action-group">
                        <button
                          type="button"
                          className="btn-secondary"
                          onClick={() => {
                            setInitialLaunchUrl(undefined);
                            setCredentialsDepartment(dept);
                          }}
                          aria-label={
                            dept.hasAccount
                              ? `Reset password for ${dept.departmentName}`
                              : `Set initial password for ${dept.departmentName}`
                          }
                        >
                          <KeyRound size={14} aria-hidden="true" />
                          <span>{dept.hasAccount ? 'Reset Password' : 'Set Password'}</span>
                        </button>
                        <button
                          type="button"
                          className="btn-secondary"
                          onClick={() => handleOpenEdit(dept)}
                          aria-label={`Edit ${dept.departmentName}`}
                        >
                          <Pencil size={14} aria-hidden="true" />
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          className="btn-secondary btn-danger-outline"
                          onClick={() => setDeletingDepartment(dept)}
                          aria-label={`Delete ${dept.departmentName}`}
                        >
                          <Trash2 size={14} aria-hidden="true" />
                          <span>Delete</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="pagination-bar">
          <span className="pagination-info">
            Showing {filteredDepartments.length} of {departments.length} institutions
          </span>
        </div>
      </section>

      {isFormOpen && (
        <DepartmentFormModal
          key={editingDepartment ? `edit-${editingDepartment.departmentId}` : 'add-new'}
          initialDepartment={editingDepartment}
          territories={territories}
          onSubmit={handleFormSubmit}
          onResetPassword={(dept) => {
            setIsFormOpen(false);
            setEditingDepartment(null);
            setInitialLaunchUrl(undefined);
            setCredentialsDepartment(dept);
          }}
          onClose={() => {
            setIsFormOpen(false);
            setEditingDepartment(null);
          }}
        />
      )}

      {deletingDepartment && (
        <DeleteDepartmentModal
          key={`delete-${deletingDepartment.departmentId}`}
          department={deletingDepartment}
          onConfirm={handleConfirmDelete}
          onClose={() => setDeletingDepartment(null)}
        />
      )}

      {credentialsDepartment && (
        <DepartmentCredentialsModal
          key={`cred-${credentialsDepartment.departmentId}`}
          department={credentialsDepartment}
          initialLaunchUrl={initialLaunchUrl}
          onLaunchHostedPage={launchDepartmentPasswordPage}
          onDone={handleCredentialsDone}
          onClose={() => {
            setCredentialsDepartment(null);
            setInitialLaunchUrl(undefined);
          }}
        />
      )}
    </div>
  );
};
