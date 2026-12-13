import { PaginationLinks } from '@models/pagination.model';

export interface ClientAddress {
    '@context'?: string;
    '@id'?: string;
    '@type'?: string;
    id: number;
    street: string;
    city: string;
    postalCode?: string;
    country?: {
        '@id'?: string;
        id: number;
        name: string;
        code: string;
    };
    isBilling: boolean;
    isDelivery: boolean;
    isActive: boolean;
    name?: string;
    phone?: string;
    email?: string;
    createdAt?: string;
    updatedAt?: string;
}

export interface CreateAddressDto {
    client: string; // IRI reference to client
    street: string;
    city: string;

    postalCode?: string;
    country?: string; // IRI reference to country
    isBilling?: boolean;
    isDelivery?: boolean;
    isActive?: boolean;
    name?: string;
    phone?: string;
    email?: string;
}

export interface UpdateAddressDto {
    street?: string;
    city?: string;

    /** null clears the stored postal code. */
    postalCode?: string | null;
    country?: string; // IRI reference to country
    isBilling?: boolean;
    isDelivery?: boolean;
    isActive?: boolean;
    name?: string;
    phone?: string;
    email?: string;
}

export interface Client {
    '@context'?: string;
    '@id': string;
    '@type': string;
    id: number;
    name: string;
    /** The abas customer number; null for a company imported without one (its orders cannot go to abas). */
    code: string | null;
    description?: string;
    address?: string;
    phoneNumber?: string;
    email?: string;
    vatNumber?: string;
    maxActiveUsers?: number | null;
    isActive: boolean;
    isArchived: boolean;
    purchaseLimit?: string | null;
    amountSpent?: string | null;
    otherPhone?: string | null;
    otherEmail?: string | null;
    fax?: string | null;
    web?: string | null;
    // Whether this client acts as an agent that manages/orders for other clients
    isClientAgent?: boolean;
    // Number of clients this agent manages (read-only, server-computed)
    managedClientCount?: number;
    // Read-only, server-computed: at least one active delivery address exists. Without
    // one the client's users cannot place orders (checkout needs a shipping address).
    hasActiveDeliveryAddress?: boolean;
    /** VAT-free company: its orders carry 0 % VAT; every other company pays 20 %. */
    vatExempt?: boolean;
    /** Admin only: addresses in CC of every order confirmation of this company. */
    orderConfirmationCc?: string[];
    /** Admin only: addresses in BCC of every order confirmation (not visible to the customer). */
    orderConfirmationBcc?: string[];
    createdAt: string;
    updatedAt: string;
}

// Extended Client interface with relations (for GET by ID)
export interface ClientDetail extends Client {
    users?: ClientUser[];
    productPrices?: ProductPrice[];
    addresses?: ClientAddress[];
    // Clients managed by this agent, serialized as IRIs (client:read:details)
    managedClients?: string[] | Client[];
    // Read-only id/name/code of the managed clients (client:read:details), so the
    // UI can label them without fetching the whole client list.
    managedClientSummaries?: ManagedClientSummary[];
}

export interface ManagedClientSummary {
    id: number;
    name: string;
    code: string | null;
}

export interface ClientUser {
    '@context'?: string;
    '@id': string;
    '@type': string;
    id: number;
    email: string;
    firstName: string;
    lastName: string;
}

// Product price configuration for client
export interface ProductPrice {
    '@context'?: string;
    '@id': string;
    '@type': string;
    id: number;
    product: string;  // IRI reference to product
    price: number;
    discountPercentage: number;
}

export interface ClientsResponse {
    '@context'?: string;
    '@id'?: string;
    '@type'?: string;
    member: Client[];
    totalItems: number;
    view?: {
        '@id': string;
        type: string;
        first?: string;
        last?: string;
        previous?: string;
        next?: string;
    };
    search?: {
        '@type': string;
        template: string;
        variableRepresentation: string;
        mapping: Array<{
            '@type': string;
            variable: string;
            property: string;
            required: boolean;
        }>;
    };
}

// Transformed response for easier UI consumption
export interface TransformedClientsResponse {
    clients: Client[];
    totalClients: number;
    pagination: PaginationLinks;
    currentPage: number;
    totalPages: number;
}

// Create/Update DTOs
export interface CreateClientDto {
    name: string;
    /** Required when creating a company. */
    code: string;
    description?: string;
    address?: string;
    phoneNumber?: string;
    email?: string;
    vatNumber?: string;
    purchaseLimit?: string | null;
    otherPhone?: string | null;
    otherEmail?: string | null;
    fax?: string | null;
    web?: string | null;
    maxActiveUsers?: number | null;
    isActive?: boolean;
    isArchived?: boolean;
    isClientAgent?: boolean;
    vatExempt?: boolean;
    /** Admin only: order confirmation copies (CC, BCC), each a list of e-mail addresses. */
    orderConfirmationCc?: string[];
    orderConfirmationBcc?: string[];
    managedClients?: string[]; // IRI references to managed clients
}

export interface UpdateClientDto {
    name?: string;
    /** null removes the abas customer number. */
    code?: string | null;
    description?: string;
    address?: string;
    phoneNumber?: string;
    email?: string;
    vatNumber?: string;
    purchaseLimit?: string | null;
    otherPhone?: string | null;
    otherEmail?: string | null;
    fax?: string | null;
    web?: string | null;
    maxActiveUsers?: number | null;
    isActive?: boolean;
    isArchived?: boolean;
    isClientAgent?: boolean;
    vatExempt?: boolean;
    /** Admin only: order confirmation copies (CC, BCC), each a list of e-mail addresses. */
    orderConfirmationCc?: string[];
    orderConfirmationBcc?: string[];
    managedClients?: string[]; // IRI references to managed clients
}

// Error responses
export interface ValidationError {
    '@context'?: string;
    '@id'?: string;
    '@type'?: string;
    status: number;
    violations: Array<{
        propertyPath: string;
        message: string;
    }>;
    detail?: string;
    description?: string;
    type?: string;
    title?: string;
    instance?: string;
}
