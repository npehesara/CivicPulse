import React, { useState } from 'react';
import { Building2, Camera, KeyRound, MapPin, Save, Trash2, X } from 'lucide-react';
import { departmentApi } from '../departmentApi';
import type {
  DepartmentResponse,
  TerritoryResponse,
  UserProfileResponse,
} from '../types';
import { IssueMapView } from './IssueMapView';

interface DepartmentProfileModalProps {
  profile: UserProfileResponse | null;
  department: DepartmentResponse | null;
  territories: TerritoryResponse[];
  isAdmin: boolean;
  onChangePassword?: () => void;
  onClose: () => void;
  onSaved: (
    updatedProfile: UserProfileResponse,
    updatedDepartment: DepartmentResponse | null
  ) => void;
}

export const DepartmentProfileModal: React.FC<DepartmentProfileModalProps> = ({
  profile,
  department,
  territories,
  isAdmin,
  onChangePassword,
  onClose,
  onSaved,
}) => {
  const [departmentName, setDepartmentName] = useState(
    department?.departmentName || profile?.fullName || ''
  );
  const [description, setDescription] = useState(department?.description || '');
  const [email, setEmail] = useState(department?.email || profile?.email || '');
  const [phoneNumber, setPhoneNumber] = useState(
    profile?.phoneNumber || department?.contactNumber || ''
  );
  const [territoryId, setTerritoryId] = useState<string>(
    profile?.territoryId
      ? String(profile.territoryId)
      : department?.territoryId
        ? String(department.territoryId)
        : ''
  );
  const [homeLatitude, setHomeLatitude] = useState<string>(
    profile?.homeLatitude !== null && profile?.homeLatitude !== undefined
      ? String(profile.homeLatitude)
      : ''
  );
  const [homeLongitude, setHomeLongitude] = useState<string>(
    profile?.homeLongitude !== null && profile?.homeLongitude !== undefined
      ? String(profile.homeLongitude)
      : ''
  );

  const [saving, setSaving] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const parsedLat = homeLatitude.trim() ? Number(homeLatitude) : null;
  const parsedLng = homeLongitude.trim() ? Number(homeLongitude) : null;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');

    if (
      (homeLatitude.trim() && Number.isNaN(Number(homeLatitude))) ||
      (homeLongitude.trim() && Number.isNaN(Number(homeLongitude)))
    ) {
      setError('Office latitude and longitude must be valid numbers.');
      return;
    }

    try {
      setSaving(true);
      const selectedTerritoryId = territoryId ? Number(territoryId) : 0;

      const updatedProfile = await departmentApi.updateCurrentProfile({
        phoneNumber: phoneNumber.trim(),
        territoryId: selectedTerritoryId,
        registeredTerritoryId: selectedTerritoryId,
        homeLatitude: parsedLat !== null && Number.isFinite(parsedLat) ? parsedLat : undefined,
        homeLongitude: parsedLng !== null && Number.isFinite(parsedLng) ? parsedLng : undefined,
      });

      let updatedDepartment = department;
      if (isAdmin && department) {
        updatedDepartment = await departmentApi.updateDepartment(department.departmentId, {
          departmentName: departmentName.trim(),
          description: description.trim() || null,
          contactNumber: phoneNumber.trim() || null,
          email: email.trim() || null,
          territoryId: territoryId ? Number(territoryId) : null,
        });
      }

      setSuccess('Department details saved successfully.');
      onSaved(updatedProfile, updatedDepartment);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update department details');
    } finally {
      setSaving(false);
    }
  };

  const handleImageChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      setError('');
      setSuccess('');
      setUploadingImage(true);
      const updated = await departmentApi.uploadProfileImage(file);
      onSaved(updated, department);
      setSuccess('Department photo updated.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to upload image');
    } finally {
      setUploadingImage(false);
      e.target.value = '';
    }
  };

  const handleRemoveImage = async () => {
    try {
      setError('');
      setSuccess('');
      setUploadingImage(true);
      const updated = await departmentApi.deleteProfileImage();
      onSaved(updated, department);
      setSuccess('Department photo removed.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to remove image');
    } finally {
      setUploadingImage(false);
    }
  };

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Edit Department Details"
    >
      <div className="modal-panel modal-panel-md">
        <div className="modal-header">
          <div className="modal-title-row">
            <div className="portal-logo">
              {profile?.profileImage ? (
                <img
                  src={profile.profileImage}
                  alt={departmentName}
                  className="dept-avatar-img"
                />
              ) : (
                <Building2 size={20} />
              )}
            </div>
            <div>
              <h2 className="modal-title">Edit Department Details</h2>
              <p className="modal-subtitle">
                Update department contact information, territory coverage, and office map
                coordinates.
              </p>
            </div>
          </div>
          <button type="button" className="btn-modal-close" onClick={onClose} aria-label="Close">
            <X size={20} />
          </button>
        </div>

        <form className="modal-body" onSubmit={(e) => void handleSave(e)}>
          {error && (
            <div className="alert-banner alert-error" role="alert">
              {error}
            </div>
          )}
          {success && (
            <div className="alert-banner alert-success" role="status">
              {success}
            </div>
          )}

          {/* Profile Image Controls */}
          <div className="dept-photo-bar">
            <div className="dept-photo-preview">
              {profile?.profileImage ? (
                <img src={profile.profileImage} alt="Department emblem" />
              ) : (
                <Building2 size={24} />
              )}
            </div>
            <div className="dept-photo-actions">
              <label className="btn-secondary-sm file-upload-label">
                <Camera size={14} />
                <span>{uploadingImage ? 'Uploading...' : 'Upload Department Logo'}</span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => void handleImageChange(e)}
                  disabled={uploadingImage}
                  hidden
                />
              </label>
              {profile?.profileImage && (
                <button
                  type="button"
                  className="btn-danger-sm"
                  disabled={uploadingImage}
                  onClick={() => void handleRemoveImage()}
                >
                  <Trash2 size={14} />
                  <span>Remove</span>
                </button>
              )}
            </div>
          </div>

          <div className="form-grid-2">
            <div className="form-field">
              <label htmlFor="dept-name">Department Name</label>
              <input
                id="dept-name"
                type="text"
                value={departmentName}
                onChange={(e) => setDepartmentName(e.target.value)}
                disabled={!isAdmin}
              />
              {!isAdmin && (
                <small className="field-note">
                  Managed by platform administrator in backend policy.
                </small>
              )}
            </div>

            <div className="form-field">
              <label htmlFor="dept-email">Official Email</label>
              <input
                id="dept-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                disabled={!isAdmin}
              />
            </div>

            <div className="form-field">
              <label htmlFor="dept-phone">Contact Phone Number</label>
              <input
                id="dept-phone"
                type="text"
                placeholder="e.g. +94 11 234 5678"
                value={phoneNumber}
                onChange={(e) => setPhoneNumber(e.target.value)}
              />
            </div>

            <div className="form-field">
              <label htmlFor="dept-territory">Assigned Territory / District</label>
              <select
                id="dept-territory"
                value={territoryId}
                onChange={(e) => setTerritoryId(e.target.value)}
              >
                <option value="">All / Unassigned</option>
                {territories.map((t) => (
                  <option key={t.territoryId} value={t.territoryId}>
                    {t.territoryName}
                    {t.territoryType ? ` (${t.territoryType})` : ''}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="form-field">
            <label htmlFor="dept-desc">Department Description</label>
            <textarea
              id="dept-desc"
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              disabled={!isAdmin}
              placeholder="Department responsibilities and service scope..."
            />
          </div>

          <div className="form-grid-2">
            <div className="form-field">
              <label htmlFor="dept-lat">
                <MapPin size={13} /> Office Latitude
              </label>
              <input
                id="dept-lat"
                type="text"
                placeholder="e.g. 6.9271"
                value={homeLatitude}
                onChange={(e) => setHomeLatitude(e.target.value)}
              />
            </div>
            <div className="form-field">
              <label htmlFor="dept-lng">
                <MapPin size={13} /> Office Longitude
              </label>
              <input
                id="dept-lng"
                type="text"
                placeholder="e.g. 79.8612"
                value={homeLongitude}
                onChange={(e) => setHomeLongitude(e.target.value)}
              />
            </div>
          </div>

          <div className="form-field">
            <label>Click on the map to set your department office location</label>
            <IssueMapView
              pickerCoordinates={{
                latitude: parsedLat !== null && Number.isFinite(parsedLat) ? parsedLat : null,
                longitude: parsedLng !== null && Number.isFinite(parsedLng) ? parsedLng : null,
              }}
              onPickCoordinates={(lat, lng) => {
                setHomeLatitude(String(lat));
                setHomeLongitude(String(lng));
              }}
              height="220px"
            />
          </div>

          <div className="modal-footer-actions">
            <button type="button" className="btn-secondary" onClick={onClose}>
              Close
            </button>
            {onChangePassword && (
              <button type="button" className="btn-secondary" onClick={onChangePassword}>
                <KeyRound size={15} />
                <span>Change Password</span>
              </button>
            )}
            <button type="submit" className="btn-primary-action" disabled={saving}>
              <Save size={16} />
              <span>{saving ? 'Saving...' : 'Save Department Details'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
