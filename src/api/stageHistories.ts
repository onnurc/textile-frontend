import api from './axios';
import type { BaseResponse, StageHistoryRequestDTO, StageHistoryResponseDTO } from '../types';

export const createStageHistory = async (dto: StageHistoryRequestDTO): Promise<StageHistoryResponseDTO> => {
  const response = await api.post<BaseResponse<StageHistoryResponseDTO>>('/api/stage-histories', dto);
  return response.data.data;
};

export const getStageHistoriesByModel = async (modelId: number): Promise<StageHistoryResponseDTO[]> => {
  const response = await api.get<BaseResponse<StageHistoryResponseDTO[]>>(`/api/stage-histories/by-model/${modelId}`);
  return response.data.data;
};

export const updateStageHistory = async (id: number, dto: StageHistoryRequestDTO): Promise<StageHistoryResponseDTO> => {
  const response = await api.put<BaseResponse<StageHistoryResponseDTO>>(`/api/stage-histories/${id}`, dto);
  return response.data.data;
};

export const getMyStageHistories = async (): Promise<StageHistoryResponseDTO[]> => {
  const response = await api.get<BaseResponse<StageHistoryResponseDTO[]>>('/api/stage-histories/mine');
  return response.data.data;
};

export const upsertStageHistoryNote = async (
  modelId: number,
  stageId: number,
  assignedUserId: number,
  notes: string,
  status: 'IN_PROGRESS' | 'COMPLETED' = 'COMPLETED',
): Promise<void> => {
  const histories = await getStageHistoriesByModel(modelId);
  const existing = histories.find((h) => h.stageId === stageId);
  const dto: StageHistoryRequestDTO = { modelId, stageId, assignedUserId, status, notes };
  if (existing) {
    await updateStageHistory(existing.id, dto);
  } else {
    await createStageHistory(dto);
  }
};
