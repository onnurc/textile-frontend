export type Role =
  | 'COMPANY_MANAGER'
  | 'STYLIST'
  | 'MODELIST'
  | 'OPERATOR'
  | 'CUTTER'
  | 'TRIM_SPECIALIST'
  | 'ATOLYE_MANAGER'
  | 'PACKAGING_SPECIALIST'
  | 'PENDING';

export type ModelStatus =
  | 'IN_DESIGN'
  | 'TECHNICAL_DESIGN'
  | 'IN_PRODUCTION'
  | 'IN_CUTTING'
  | 'MATERIAL_PREPARATION'
  | 'SERIAL_PRODUCTION'
  | 'IN_WAREHOUSE'
  | 'COMPLETED'
  | 'CANCELLED';

export type Priority = 'LOW' | 'NORMAL' | 'HIGH' | 'URGENT' | 'CRITICAL';

export interface AuthResponse {
  token: string;
  email: string;
  role: Role;
}

export interface LoginRequest {
  email: string;
  password: string;
}

export interface RegisterRequest {
  email: string;
  password: string;
  fullName: string;
  role: Role;
}

export interface ModelResponseDTO {
  id: number;
  modelName: string;
  brand: string;
  season: string;
  category: string;
  description: string;
  status: ModelStatus;
  priority: Priority;
  sizeRange: string;
  createdAt: string;
  updatedAt: string;
  deadline: string;
  notes: string;
  assignedToUserId: number;
  assignedToFullName: string;
}

export interface StageResponseDTO {
  id: number;
  name: ModelStatus;
  displayName: string;
  orderIndex: number;
  description: string;
  estimatedDurationHours: number;
  active: boolean;
}

export interface UserResponseDTO {
  id: number;
  email: string;
  fullName: string;
  role: Role;
  active: boolean;
  createdAt: string;
}

export interface ModelRequestDTO {
  modelName: string;
  brand: string;
  season: string;
  category: string;
  description: string;
  priority: Priority;
  sizeRange: string;
  deadline: string | null;
  notes: string;
  status: ModelStatus;
  assignedToUserId: number | null;
}

export interface UserUpdateDTO {
  email: string;
  fullName: string;
  role: Role;
  active?: boolean;
  password?: string;
}

export interface StageHistoryResponseDTO {
  id: number;
  modelId: number;
  stageId: number;
  assignedUserId: number;
  completedAt: string;
  estimatedEndDate: string;
  status: string;
  waitingReason: string;
  notes: string;
}

export interface ImageDTO {
  id: number;
  imageUrl: string;
  originalName: string;
  isPrimary: boolean;
  uploadedAt: string;
}

export interface StageHistoryRequestDTO {
  modelId: number;
  stageId: number;
  assignedUserId?: number | null;
  estimatedEndDate?: string | null;
  status: string;
  waitingReason?: string | null;
  notes?: string | null;
}

export interface BaseResponse<T> {
  status: number;
  message: string;
  data: T;
}
