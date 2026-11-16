/**
 * Which admin section a company belongs to. A company is either a customer
 * (orders for itself) or an agent (orders on behalf of the customers it manages,
 * never for itself). This is the Client API's `isClientAgent` flag.
 */
export type AccountKind = 'customer' | 'agent';

export interface Account {
  id: number;
  code?: string;
  vatNumber: string;
  name: string;
  email: string;
  status: 'active' | 'inactive';
  // Server-computed; false means no active delivery address, so users cannot place orders
  hasActiveDeliveryAddress?: boolean;
  purchaseLimit?: number;
  amountSpent?: number;
  // Agents only; server-computed number of customers the agent manages
  managedClientCount?: number;
  createdAt?: string;
  updatedAt?: string;
  // Extended fields for detail view
  isActive?: boolean;
  phone?: string;
  otherPhone?: string;
  otherEmail?: string;
  fax?: string;
  web?: string;
}

export interface AccountContact {
  id: number;
  fullName: string;
  email: string;
  phone: string;
  isBilling: boolean;
}

export interface AccountAddress {
  id: number;
  type: 'billing' | 'shipping' | 'other';
  street: string;
  city: string;
  postalCode: string;
  country: string;
  isDefault: boolean;
}

export interface AccountsResponse {
  data: Account[];
  total: number;
  page: number;
  pageSize: number;
}

export interface AccountDetailResponse {
  account: Account;
  contacts: AccountContact[];
  addresses: AccountAddress[];
}

// Contact model for the Contacts list page
export interface Contact {
  id: number;
  firstName: string;
  lastName: string;
  account: string;
  accountId?: number;
  email: string;
  phone?: string;
}

export interface ContactsResponse {
  data: Contact[];
  total: number;
  page: number;
  pageSize: number;
}
