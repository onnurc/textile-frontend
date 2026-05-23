import api from './axios';
import type { BaseResponse, StageResponseDTO } from '../types';

export const getAllStages = async (): Promise<StageResponseDTO[]> => {
  const response = await api.get<BaseResponse<StageResponseDTO[]>>('/api/stages');
  return response.data.data;
};

export const getActiveStages = async (): Promise<StageResponseDTO[]> => {
  const response = await api.get<BaseResponse<StageResponseDTO[]>>('/api/stages/active/ordered');
  return response.data.data;
};
