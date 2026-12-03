import { api } from "../lib/api";

/**
 * DA view of registered accounts.
 * Endpoint: GET /api/v1/officer/accounts (role: OFFICER | TECHNICIAN)
 * Accounts with no activity for `inactivityMonths` are marked inactive
 * automatically; they become active again when the owner signs back in.
 */
export type AccountStatusFilter = "all" | "active" | "inactive";

export interface AccountRow {
  id: string;
  firstName: string;
  lastName: string;
  phone: string;
  role: "FARMER" | "TECHNICIAN" | "OFFICER";
  isActive: boolean;
  isSuspended?: boolean;
  suspendedReason?: string | null;
  lastActiveAt: string;
  createdAt: string;
  rsbsaNumber: string | null;
  rsbsaVerified?: boolean;
  farmCount: number;
  municipality: string | null;
  barangay: string | null;
}

export interface AccountsResponse {
  accounts: AccountRow[];
  counts: { all: number; active: number; inactive: number };
  pagination: { page: number; pageSize: number; total: number };
  inactivityMonths: number;
}

export type AccountRoleFilter = "farmer" | "technician" | "officer";

export interface AccountsQuery {
  status?: AccountStatusFilter;
  role?: AccountRoleFilter;
  search?: string;
  page?: number;
  pageSize?: number;
}

export const getAccounts = async (
  params: AccountsQuery = {},
): Promise<AccountsResponse> => {
  const { data } = await api.get<{ data: AccountsResponse }>(
    "/officer/accounts",
    { params: { role: "farmer", ...params } },
  );
  return data.data;
};

export interface UpdateAccountPayload {
  role?: AccountRoleFilter;
  /** Required when the account is, or becomes, a technician. Officers cover the whole province. */
  municipality?: string | null;
  isSuspended?: boolean;
  reason?: string;
}

/** PATCH /api/v1/officer/accounts/:userId — OFFICER only. */
export const updateAccount = async (
  userId: string,
  payload: UpdateAccountPayload,
): Promise<void> => {
  await api.patch(`/officer/accounts/${userId}`, payload);
};

/** PATCH /api/v1/officer/accounts/:userId/rsbsa */
export const setRsbsaVerified = async (userId: string, verified: boolean): Promise<void> => {
  await api.patch(`/officer/accounts/${userId}/rsbsa`, { verified });
};
