import api from './axios';
import { memGet, memSet, memDel } from './cache';
import type { BaseResponse, ModelResponseDTO, ModelRequestDTO, ModelStatus, ImageDTO } from '../types';

const MODELS_KEY = 'models';
const MODELS_TTL = 30_000; // 30 seconds

export const getAllModels = async (): Promise<ModelResponseDTO[]> => {
  const cached = memGet<ModelResponseDTO[]>(MODELS_KEY, MODELS_TTL);
  if (cached) return cached;
  try {
    const response = await api.get<BaseResponse<ModelResponseDTO[]>>('/api/models');
    const data = response.data.data ?? [];
    memSet(MODELS_KEY, data);
    return data;
  } catch (err: any) {
    if (err?.response?.status === 404) return [];
    throw err;
  }
};



export const getModelById = async (id: number): Promise<ModelResponseDTO> => {
  const response = await api.get<BaseResponse<ModelResponseDTO>>(`/api/models/${id}`);
  return response.data.data;
};

export const getModelsByStatus = async (status: ModelStatus): Promise<ModelResponseDTO[]> => {
  try {
    const response = await api.get<BaseResponse<ModelResponseDTO[]>>(`/api/models/status/${status}`);
    return response.data.data ?? [];
  } catch (err: any) {
    // Backend, o statusta hiç model yoksa 404 fırlatıyor (boş liste yerine).
    // Bunu boş dizi olarak ele al; diğer hataları yeniden fırlat.
    if (err?.response?.status === 404) return [];
    throw err;
  }
};

export const createModel = async (dto: ModelRequestDTO): Promise<ModelResponseDTO> => {
  const response = await api.post<BaseResponse<ModelResponseDTO>>('/api/models', dto);
  memDel(MODELS_KEY);
  return response.data.data;
};

export const updateModel = async (id: number, dto: ModelRequestDTO): Promise<ModelResponseDTO> => {
  const response = await api.put<BaseResponse<ModelResponseDTO>>(`/api/models/${id}`, dto);
  memDel(MODELS_KEY);
  return response.data.data;
};

export const deleteModel = async (id: number): Promise<void> => {
  await api.delete(`/api/models/${id}`);
  memDel(MODELS_KEY);
};

export const advanceModelStatus = async (id: number, status: ModelStatus): Promise<ModelResponseDTO> => {
  const response = await api.patch<BaseResponse<ModelResponseDTO>>(`/api/models/${id}/status`, null, { params: { status } });
  memDel(MODELS_KEY);
  return response.data.data;
};

/* ── Image cache with TTL ─────────────────────────────────────────────────────
   Presigned S3 URLs expire in 60 min. We cache them for max 55 min so
   users always see fresh images within the validity window.
   v2 key avoids conflicts with the old format.
   ─────────────────────────────────────────────────────────────────────────── */

const CACHE_KEY = 'tms_image_cache_v2';
const CACHE_TTL_MS = 55 * 60 * 1000; // 55 minutes

interface CachedEntry { img: ImageDTO; cachedAt: number }

function readCache(): Record<string, CachedEntry[]> {
  try { return JSON.parse(localStorage.getItem(CACHE_KEY) ?? '{}'); }
  catch { return {}; }
}

function writeCache(cache: Record<string, CachedEntry[]>) {
  localStorage.setItem(CACHE_KEY, JSON.stringify(cache));
}

/** Returns only non-expired cached images for a model. */
function getFreshFromCache(modelId: number): ImageDTO[] {
  const entries = readCache()[String(modelId)] ?? [];
  const now = Date.now();
  return entries
    .filter(e => now - e.cachedAt < CACHE_TTL_MS)
    .map(e => e.img);
}

function addToCache(modelId: number, img: ImageDTO) {
  const cache = readCache();
  const key = String(modelId);
  const existing = cache[key] ?? [];
  if (!existing.find(e => e.img.id === img.id)) {
    cache[key] = [...existing, { img, cachedAt: Date.now() }];
    writeCache(cache);
  }
}

function removeFromCache(modelId: number, imageId: number) {
  const cache = readCache();
  const key = String(modelId);
  if (cache[key]) {
    cache[key] = cache[key].filter(e => e.img.id !== imageId);
    writeCache(cache);
  }
}

/* ── Image API ── */

export const getModelImages = async (modelId: number): Promise<ImageDTO[]> => {
  try {
    const res = await api.get<ImageDTO[] | BaseResponse<ImageDTO[]>>(`/api/models/${modelId}/images`);
    const json = res.data;
    const images: ImageDTO[] = Array.isArray(json) ? json : ((json as BaseResponse<ImageDTO[]>)?.data ?? []);
    const now = Date.now();
    const cache = readCache();
    cache[String(modelId)] = images.map(img => ({ img, cachedAt: now }));
    writeCache(cache);
    return images;
  } catch { /* fall through to cache */ }
  return getFreshFromCache(modelId);
};

export const uploadModelImage = async (modelId: number, file: File, isPrimary = false): Promise<ImageDTO> => {
  const form = new FormData();
  form.append('file', file);
  form.append('isPrimary', String(isPrimary));

  // Use the shared api instance so the auth interceptor attaches the Bearer token.
  // Pass Content-Type: undefined so axios/browser sets the multipart boundary automatically.
  const res = await api.post<ImageDTO>(`/api/models/${modelId}/images`, form, {
    headers: { 'Content-Type': undefined },
  });

  addToCache(modelId, res.data);
  return res.data;
};

export const deleteModelImage = async (modelId: number, imageId: number): Promise<void> => {
  await api.delete(`/api/models/${modelId}/images/${imageId}`);
  removeFromCache(modelId, imageId);
};


