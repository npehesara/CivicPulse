import React, { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, Eye, EyeOff, RotateCcw, Search } from 'lucide-react';
import { getAccessToken, isDevPreviewActive } from '../auth/authService';
import { ComplaintDetailModal } from './ComplaintDetailModal';
import { fetchComplaintFilterOptions, fetchComplaints } from './complaintsService';
import type {
  CategoryOption,
  ComplaintVisibility,
  IssueItem,
  StatusOption,
  TerritoryOption,
} from '../../types/complaints';

const formatShortDate = (value: string) => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
};

const getStatusBadgeClass = (statusName: string | null) => {
  const normalized = (statusName || '').toUpperCase();
  if (normalized === 'RESOLVED' || normalized === 'CLOSED') return 'badge badge-success';
  if (normalized === 'IN_PROGRESS' || normalized === 'ASSIGNED') return 'badge badge-info';
  return 'badge badge-pending';
};

export const ComplaintsPage: React.FC = () => {
  const [issues, setIssues] = useState<IssueItem[]>([]);
  const [totalElements, setTotalElements] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [page, setPage] = useState(0);

  const [territories, setTerritories] = useState<TerritoryOption[]>([]);
  const [categories, setCategories] = useState<CategoryOption[]>([]);
  const [statuses, setStatuses] = useState<StatusOption[]>([]);

  const [keywordInput, setKeywordInput] = useState('');
  const [debouncedKeyword, setDebouncedKeyword] = useState('');
  const [territoryId, setTerritoryId] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [statusId, setStatusId] = useState('');
  const [visibility, setVisibility] = useState<'' | ComplaintVisibility>('');
  const [reloadCount, setReloadCount] = useState(0);

  const [loadedQueryKey, setLoadedQueryKey] = useState('');
  const [error, setError] = useState('');
  const [selectedIssue, setSelectedIssue] = useState<IssueItem | null>(null);

  const isPreviewMode = !getAccessToken() && isDevPreviewActive();

  const currentQueryKey = JSON.stringify({
    debouncedKeyword,
    territoryId,
    categoryId,
    statusId,
    visibility,
    page,
    reloadCount,
  });
  const loading = loadedQueryKey !== currentQueryKey;

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedKeyword(keywordInput);
      setPage(0);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [keywordInput]);

  useEffect(() => {
    let cancelled = false;
    fetchComplaintFilterOptions()
      .then((options) => {
        if (cancelled) return;
        setTerritories(options.territories);
        setCategories(options.categories);
        setStatuses(options.statuses);
      })
      .catch(() => {
        // Filter dropdown options failed to load; page still works without crashing
      });

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;

    fetchComplaints({
      keyword: debouncedKeyword,
      territoryId,
      categoryId,
      statusId,
      visibility,
      page,
      size: 10,
    })
      .then((response) => {
        if (cancelled) return;
        setIssues(response.content);
        setTotalElements(response.totalElements);
        setTotalPages(Math.max(1, response.totalPages));
        setError('');
        setLoadedQueryKey(currentQueryKey);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        const message =
          err instanceof Error ? err.message : 'Unable to load complaints from the server.';
        setError(message);
        setIssues([]);
        setLoadedQueryKey(currentQueryKey);
      });

    return () => {
      cancelled = true;
    };
  }, [debouncedKeyword, territoryId, categoryId, statusId, visibility, page, currentQueryKey]);

  const handleResetFilters = () => {
    setKeywordInput('');
    setDebouncedKeyword('');
    setTerritoryId('');
    setCategoryId('');
    setStatusId('');
    setVisibility('');
    setPage(0);
  };

  const hasActiveFilters =
    Boolean(keywordInput) ||
    Boolean(territoryId) ||
    Boolean(categoryId) ||
    Boolean(statusId) ||
    Boolean(visibility);

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-heading">Complaints Monitoring</h1>
          <p className="page-subheading">
            Monitor public, private, and transient user complaints across territories.
          </p>
        </div>
        {isPreviewMode ? (
          <span className="demo-pill">Sample Preview Data</span>
        ) : (
          <span className="demo-pill">{totalElements} total complaints</span>
        )}
      </div>

      {/* Search & Filters */}
      <section className="card filters-card" aria-label="Search and filter complaints">
        <div className="filters-grid">
          <div className="filter-field filter-search">
            <label htmlFor="complaint-search" className="filter-label">
              Search
            </label>
            <div className="input-with-icon">
              <Search size={16} className="input-icon" aria-hidden="true" />
              <input
                id="complaint-search"
                type="text"
                className="form-input with-icon"
                placeholder="Search by title or description..."
                value={keywordInput}
                onChange={(e) => setKeywordInput(e.target.value)}
              />
            </div>
          </div>

          <div className="filter-field">
            <label htmlFor="filter-territory" className="filter-label">
              Territory
            </label>
            <select
              id="filter-territory"
              className="form-select"
              value={territoryId}
              onChange={(e) => {
                setTerritoryId(e.target.value);
                setPage(0);
              }}
            >
              <option value="">All Territories</option>
              {territories.map((t) => (
                <option key={t.territoryId} value={String(t.territoryId)}>
                  {t.territoryName}
                </option>
              ))}
            </select>
          </div>

          <div className="filter-field">
            <label htmlFor="filter-category" className="filter-label">
              Category
            </label>
            <select
              id="filter-category"
              className="form-select"
              value={categoryId}
              onChange={(e) => {
                setCategoryId(e.target.value);
                setPage(0);
              }}
            >
              <option value="">All Categories</option>
              {categories.map((c) => (
                <option key={c.categoryId} value={String(c.categoryId)}>
                  {c.categoryName}
                </option>
              ))}
            </select>
          </div>

          <div className="filter-field">
            <label htmlFor="filter-status" className="filter-label">
              Status
            </label>
            <select
              id="filter-status"
              className="form-select"
              value={statusId}
              onChange={(e) => {
                setStatusId(e.target.value);
                setPage(0);
              }}
            >
              <option value="">All Statuses</option>
              {statuses.map((s) => (
                <option key={s.statusId} value={String(s.statusId)}>
                  {s.statusName}
                </option>
              ))}
            </select>
          </div>

          <div className="filter-field">
            <label htmlFor="filter-visibility" className="filter-label">
              Visibility
            </label>
            <select
              id="filter-visibility"
              className="form-select"
              value={visibility}
              onChange={(e) => {
                setVisibility(e.target.value as '' | ComplaintVisibility);
                setPage(0);
              }}
            >
              <option value="">All Visibility</option>
              <option value="PUBLIC">Public</option>
              <option value="PRIVATE">Private</option>
            </select>
          </div>
        </div>

        {hasActiveFilters && (
          <div className="filters-footer">
            <button type="button" className="btn-secondary" onClick={handleResetFilters}>
              <RotateCcw size={14} aria-hidden="true" />
              <span>Clear Filters</span>
            </button>
          </div>
        )}
      </section>

      {error && (
        <div className="error-banner" role="alert">
          <span>{error}</span>
          <button
            type="button"
            className="btn-secondary"
            onClick={() => setReloadCount((c) => c + 1)}
          >
            Retry
          </button>
        </div>
      )}

      {/* Complaints Table */}
      <section className="card" aria-label="Complaints List">
        <div className="table-responsive">
          <table className="data-table">
            <thead>
              <tr>
                <th>Complaint</th>
                <th>Category</th>
                <th>Territory</th>
                <th>Status</th>
                <th>Visibility</th>
                <th>Reporter</th>
                <th>Submitted</th>
                <th className="text-right">Details</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={8} className="table-empty">
                    Loading complaints...
                  </td>
                </tr>
              ) : issues.length === 0 ? (
                <tr>
                  <td colSpan={8} className="table-empty">
                    No complaints match the current search or filters.
                  </td>
                </tr>
              ) : (
                issues.map((issue) => (
                  <tr
                    key={issue.issueId}
                    className="clickable-row"
                    onClick={() => setSelectedIssue(issue)}
                  >
                    <td>
                      <div className="table-title">{issue.title}</div>
                      <div className="table-subtext">
                        {issue.description.length > 75
                          ? `${issue.description.slice(0, 75)}...`
                          : issue.description}
                      </div>
                    </td>
                    <td>{issue.categoryName || '—'}</td>
                    <td>{issue.territoryName || '—'}</td>
                    <td>
                      <span className={getStatusBadgeClass(issue.statusName)}>
                        {issue.statusName || 'UNKNOWN'}
                      </span>
                    </td>
                    <td>
                      <div className="badge-stack">
                        <span
                          className={`badge ${
                            issue.visibility === 'PRIVATE' ? 'badge-private' : 'badge-public'
                          }`}
                        >
                          {issue.visibility === 'PRIVATE' ? (
                            <>
                              <EyeOff size={12} aria-hidden="true" /> Private
                            </>
                          ) : (
                            <>
                              <Eye size={12} aria-hidden="true" /> Public
                            </>
                          )}
                        </span>
                        {issue.isTransitReport && (
                          <span className="badge badge-transient">Transient</span>
                        )}
                      </div>
                    </td>
                    <td>
                      <div>{issue.userFullName || 'Unknown'}</div>
                      {issue.userEmail && (
                        <div className="table-subtext">{issue.userEmail}</div>
                      )}
                    </td>
                    <td className="nowrap">{formatShortDate(issue.createdAt)}</td>
                    <td className="text-right">
                      <button
                        type="button"
                        className="btn-secondary"
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedIssue(issue);
                        }}
                      >
                        View
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="pagination-bar">
          <span className="pagination-info">
            Showing {issues.length} of {totalElements} complaints (Page {page + 1} of{' '}
            {totalPages})
          </span>
          <div className="pagination-actions">
            <button
              type="button"
              className="btn-secondary"
              disabled={page === 0 || loading}
              onClick={() => setPage((p) => Math.max(0, p - 1))}
            >
              <ChevronLeft size={15} aria-hidden="true" />
              <span>Previous</span>
            </button>
            <button
              type="button"
              className="btn-secondary"
              disabled={page + 1 >= totalPages || loading}
              onClick={() => setPage((p) => p + 1)}
            >
              <span>Next</span>
              <ChevronRight size={15} aria-hidden="true" />
            </button>
          </div>
        </div>
      </section>

      {selectedIssue && (
        <ComplaintDetailModal
          key={selectedIssue.issueId}
          issue={selectedIssue}
          onClose={() => setSelectedIssue(null)}
        />
      )}
    </div>
  );
};
