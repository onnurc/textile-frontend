import api from './axios';
import { memGet, memSet, memDel } from './cache';
import type { BaseResponse, UserResponseDTO, UserUpdateDTO } from '../types';

const USERS_KEY = 'users';
const USERS_TTL = 30_000; // 30 seconds

export const getAllUsers = async (): Promise<UserResponseDTO[]> => {
  const cached = memGet<UserResponseDTO[]>(USERS_KEY, USERS_TTL);
  if (cached) return cached;
  try {
    const response = await api.get<BaseResponse<UserResponseDTO[]>>('/api/users');
    const data = response.data.data ?? [];
    memSet(USERS_KEY, data);
    return data;
  } catch (err: any) {
    // 404 means empty list (backend quirk); other errors propagate
    if (err?.response?.status === 404) return [];
    throw err;
  }
};

export const getMyProfile = async (): Promise<UserResponseDTO> => {
  // /api/users/me is accessible to all authenticated non-PENDING users
  const response = await api.get<BaseResponse<UserResponseDTO>>('/api/users/me');
  return response.data.data;
};

export const getUsersForStage = async (stageName: string): Promise<UserResponseDTO[]> => {
  const stageToRole: Record<string, string> = {
    IN_DESIGN: 'STYLIST',
    TECHNICAL_DESIGN: 'MODELIST',
    IN_PRODUCTION: 'OPERATOR',
    IN_CUTTING: 'CUTTER',
    MATERIAL_PREPARATION: 'TRIM_SPECIALIST',
    SERIAL_PRODUCTION: 'ATOLYE_MANAGER',
    IN_WAREHOUSE: 'PACKAGING_SPECIALIST',
  };
  const role = stageToRole[stageName];
  if (!role) return [];
  const response = await api.get<BaseResponse<UserResponseDTO[]>>(`/api/users/role/${role}`);
  return response.data.data;
};

export const getNextStageUsers = async (): Promise<UserResponseDTO[]> => {
  try {
    // /api/users/my-next-stage is accessible to all authenticated users;
    // backend derives next role from the JWT automatically.
    const response = await api.get<BaseResponse<UserResponseDTO[]>>('/api/users/my-next-stage');
    return response.data.data ?? [];
  } catch {
    return [];
  }
};

/** Update any user field (role, active flag, etc.). Requires COMPANY_MANAGER. */
export const updateUser = async (id: number, dto: UserUpdateDTO): Promise<UserResponseDTO> => {
  const response = await api.patch<BaseResponse<UserResponseDTO>>(`/api/users/${id}`, dto);
  memDel(USERS_KEY);
  return response.data.data;
};

/**
 * Deactivate a user via the dedicated backend endpoint.
 * Uses PATCH /api/users/{id}/deactivate — no request body needed.
 * Requires COMPANY_MANAGER.
 */
export const deactivateUser = async (id: number): Promise<UserResponseDTO> => {
  const response = await api.patch<BaseResponse<UserResponseDTO>>(`/api/users/${id}/deactivate`);
  memDel(USERS_KEY);
  return response.data.data;
};

/**
 * Activate a user by setting active=true via the general update endpoint.
 * Requires the full user object so backend validation is satisfied.
 * Requires COMPANY_MANAGER.
 */
export const activateUser = async (user: UserResponseDTO): Promise<UserResponseDTO> => {
  const response = await api.patch<BaseResponse<UserResponseDTO>>(`/api/users/${user.id}`, {
    email: user.email,
    fullName: user.fullName,
    role: user.role,
    active: true,
  });
  memDel(USERS_KEY);
  return response.data.data;
};

export const createUser = async (dto: UserUpdateDTO): Promise<UserResponseDTO> => {
  const response = await api.post<BaseResponse<UserResponseDTO>>('/api/users', dto);
  memDel(USERS_KEY);
  return response.data.data;
};

export const getUserByEmail = async (email: string): Promise<UserResponseDTO> => {
  const response = await api.get<BaseResponse<UserResponseDTO>>(`/api/users/email/${encodeURIComponent(email)}`);
  return response.data.data;
};

export const deleteUser = async (id: number): Promise<void> => {
  await api.delete(`/api/users/${id}`);
  memDel(USERS_KEY);
};
