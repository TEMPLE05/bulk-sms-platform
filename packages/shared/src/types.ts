export type UserRole = 'customer' | 'admin';
export type KycStatus = 'none' | 'pending' | 'verified' | 'rejected';
export type TransactionType = 'topup' | 'debit' | 'refund';
export type TransactionStatus = 'pending' | 'success' | 'failed';
export type MessageRoute = 'transactional' | 'promotional';

export interface PublicUser {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: UserRole;
  kycStatus: KycStatus;
  emailVerified: boolean;
  createdAt: string;
}

export interface WalletDto {
  balanceKobo: number;
}

export interface TransactionDto {
  id: string;
  type: TransactionType;
  status: TransactionStatus;
  amountKobo: number;
  balanceAfterKobo: number | null;
  reference: string;
  description: string | null;
  createdAt: string;
}

export interface Paginated<T> {
  items: T[];
  page: number;
  pageSize: number;
  total: number;
}

export interface ApiError {
  statusCode: number;
  message: string;
  errors?: Record<string, string[]>;
}
