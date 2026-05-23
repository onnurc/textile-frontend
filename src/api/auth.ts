import api from './axios';
import type { AuthResponse, LoginRequest, RegisterRequest } from '../types';

export const login = async (data: LoginRequest): Promise<AuthResponse> => {
  const response = await api.post<AuthResponse>('/api/auth/login', data);
  return response.data;
};

export const register = async (data: RegisterRequest): Promise<AuthResponse> => {
  const response = await api.post<AuthResponse>('/register', data);
  return response.data;
};

export const forgotPassword = async (email: string): Promise<void> => {
  await api.post('/api/user/resetPassword', null, { params: { email } });
};

export const resetPassword = async (token: string, newPassword: string): Promise<void> => {
  await api.post('/api/user/changePassword', null, { params: { token, newPassword } });
};
