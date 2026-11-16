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
