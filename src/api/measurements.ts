import api from './axios';
import type { BaseResponse } from '../types';

export interface MeasurementDTO {
  tableLabel: string;
  rowLabel: string;
  colLabel: string;
  value: string;
}

export const getMeasurements = async (modelId: number): Promise<MeasurementDTO[]> => {
  const response = await api.get<BaseResponse<MeasurementDTO[]>>(`/api/models/${modelId}/measurements`);
  return response.data.data;
};

export const saveMeasurements = async (modelId: number, dtos: MeasurementDTO[]): Promise<void> => {
  await api.post(`/api/models/${modelId}/measurements`, dtos);
};
