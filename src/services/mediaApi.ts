import { apiRequest, ApiJsonResponse } from './apiClient';
import type { SupportedImageMimeType } from '../utils/imageCompression';

export type MediaEntityType = 'product' | 'category' | 'promotion' | 'banner' | 'logo';

export interface PublicMediaAsset {
  id: string;
  imageUrl: string;
  entityType: MediaEntityType;
  entityId: string;
  sortOrder: number;
}

export interface AdminMediaAsset extends PublicMediaAsset {
  driveFileId: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  folderName: string;
  active: boolean;
  deduplicated?: boolean;
  createdAt?: string;
}

export function uploadAdminMedia(input: {
  entityType: MediaEntityType;
  entityId: string;
  mimeType: SupportedImageMimeType;
  dataBase64: string;
  sortOrder?: number;
}): Promise<ApiJsonResponse<AdminMediaAsset>> {
  return apiRequest<AdminMediaAsset>('/api/admin/media/upload', {
    method: 'POST',
    body: input,
  });
}

export function listAdminMedia(filter?: {
  entityType?: MediaEntityType;
  entityId?: string;
}): Promise<ApiJsonResponse<AdminMediaAsset[]>> {
  const params = new URLSearchParams();
  if (filter?.entityType) params.set('entityType', filter.entityType);
  if (filter?.entityId) params.set('entityId', filter.entityId);
  const qs = params.toString();
  return apiRequest<AdminMediaAsset[]>(`/api/admin/media${qs ? `?${qs}` : ''}`, {
    method: 'GET',
  });
}

export function archiveAdminMedia(id: string): Promise<ApiJsonResponse<{ id: string; active: boolean }>> {
  return apiRequest(`/api/admin/media/${encodeURIComponent(id)}/archive`, {
    method: 'POST',
    body: {},
  });
}

export function fetchPublicMedia(): Promise<ApiJsonResponse<PublicMediaAsset[]>> {
  return apiRequest<PublicMediaAsset[]>('/api/media', { method: 'GET' });
}
