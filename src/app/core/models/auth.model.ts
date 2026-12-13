

export interface User {
  id: number;
  email: string;
  roles: string[];
  firstName: string;
  lastName: string;
  phoneNumber?: string;
  address?: string;
  createdAt?: string;
  updatedAt?: string;
  orders?: string[];
  username?: string;
  isActive?: boolean;
  /** Admin reads only: the last login with a password. */
  lastLoginAt?: string | null;
  client?: {
    '@id': string;
    '@type': string;
    id: number;
    name: string;
    code: string | null;
    isActive: boolean;
    isArchived: boolean;
    maxActiveUsers?: number;
  };
}

export interface UserCollectionResponse {
  '@context': string;
  '@id': string;
  '@type': string;
  totalItems: number;
  member: UserMember[];
  view: {
    '@id': string;
    '@type': string;
  };
  search: {
    '@type': string;
    template: string;
    variableRepresentation: string;
    mapping: {
      '@type': string;
      variable: string;
      property: string;
      required: boolean;
    }[];
  };
}

export interface UserMember {
  '@id': string;
  '@type': string;
  id: number;
  email: string;
  roles: string[];
  firstName: string;
  lastName: string;
  phoneNumber?: string;
  address?: string;
  createdAt: string;
  updatedAt: string;
  orders: string[];
  isActive?: boolean;
  client?: {
    '@id': string;
    '@type': string;
    id: number;
    name: string;
    code: string | null;
    isActive: boolean;
    isArchived: boolean;
    maxActiveUsers?: number;
  };
}

// =============================================================================
// ROLE DEFINITIONS
// =============================================================================

/**
 * User roles for the RECO application
 * - ROLE_USER: Base role (all authenticated users)
 * - ROLE_CLIENT: Customer role (shop, orders, search)
 * - ROLE_CLIENT_ADMIN: Customer Admin role (manages client users)
 * - ROLE_ADMIN: Starlinger Admin role (full system access)
 */
export const USER_ROLES = {
  USER: 'ROLE_USER',
  CLIENT: 'ROLE_CLIENT',
  CLIENT_ADMIN: 'ROLE_CLIENT_ADMIN',
  ADMIN: 'ROLE_ADMIN',
  FINANCE: 'ROLE_FINANCE',
  // A user who places orders on behalf of the client companies managed by
  // their own (agent-flagged) company.
  USER_CLIENT_AGENT: 'ROLE_USER_CLIENT_AGENT'
} as const;
