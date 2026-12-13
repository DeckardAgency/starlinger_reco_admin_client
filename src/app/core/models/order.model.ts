import { PaginationLinks } from '@models/pagination.model';
import {User} from "@models/auth.model";

/** Managed client an agent placed an order (or line) on behalf of. */
export interface OrderClientRef {
    '@id'?: string;
    '@type'?: string;
    id: number;
    name: string;
    code?: string | null;
    isActive?: boolean;
}

export interface OrderProduct {
    '@context'?: string;
    '@id': string;
    '@type': string;
    id: number;
    name: string;
    partNo: string;
    weight: string;
    price: number;
}

export interface OrderItem {
    '@context'?: string;
    '@id': string;
    '@type': string;
    id: number;
    orderRef?: string;
    product: OrderProduct;
    quantity: number;
    unitPrice: number;
    subtotal: number;
    originalUnitPrice?: number;
    discountPercent?: number;
    taxPercent?: number;
    taxAmount?: number;
    createdAt: string;
    updatedAt: string;
    isCustomPrice?: boolean;
    onBehalfOfClient?: OrderClientRef | null;
}

export interface OrderPaymentType {
    '@id'?: string;
    '@type'?: string;
    id: number;
    name: string;
}

export interface OrderDeliveryType {
    '@id'?: string;
    '@type'?: string;
    id: number;
    name: string;
}

export interface OrderLog {
    '@context'?: string;
    '@id': string;
    '@type': string;
    id: number;
    previousStatus: string;
    newStatus: string;
    comment: string;
    createdAt: string;
}

/** Document attached to an order (abas order confirmation PDF). */
export interface OrderDocument {
    id: number;
    type: 'order_confirmation' | string;
    createdAt: string | null;
    /** Relative API path, e.g. "/api/v1/orders/12/documents/3"; answers with application/pdf */
    url: string;
}

export interface Order {
    '@context'?: string;
    '@id': string;
    '@type': string;
    id: number;
    orderNumber: string;
    /** draft | new | in_process | waiting_for_payment | paid | ready_for_shipment | shipped | delivered | canceled | reversal */
    status: string;
    /** Read-only; set by the server when the order reaches `paid`. */
    paidAt?: string | null;
    /** Admins only: where the order stands towards abas (pending | sending | logged | failed | sent | accepted | rejected | confirmed). */
    erpStatus?: string | null;
    /** Admins only: send attempts so far. */
    erpAttempts?: number;
    totalAmount: number;
    subtotalBeforeDiscount?: number;
    totalDiscount?: number;
    totalTax?: number;
    /** ISO 4217 code of the order's amounts; EUR when absent. */
    currency?: string;
    currencyRate?: number;
    notes?: string;
    shippingAddress: string;
    billingAddress: string;
    createdAt: string;
    updatedAt: string;
    isDraft?: boolean;
    lastSavedAt: string;
    /** Full line items. Present on detail (GET by id) and write responses only, not on list responses. */
    items?: OrderItem[];
    /** Number of line items (list responses). */
    itemsCount?: number;
    /** Sum of item quantities (list responses). */
    totalQuantity?: number;
    user: User;
    /** Managed client the agent ordered for: an embedded object or a bare IRI, depending on the serialization group. */
    onBehalfOfClient?: OrderClientRef | string | null;
    /** Read-only: the company the order belongs to, fixed when it was placed. */
    client?: OrderClientRef | string | null;
    /** Read-only; agent orders created in one checkout share the same reference. */
    checkoutReference?: string | null;
    logs?: OrderLog[];
    // Tracking fields (for dispatched status)
    trackingNumber?: string;
    trackingCarrier?: string;
    trackingUrl?: string;
    dispatchedAt?: string;
    dispatchedBy?: User;
    // Cancellation fields (for canceled status)
    cancellationReason?: string;
    cancelledAt?: string;
    cancelledBy?: User;
    paymentType?: OrderPaymentType | string | null;
    deliveryType?: OrderDeliveryType | string | null;
    /** Net delivery charge sent to abas; null until the order is first handed to the ERP. */
    deliveryCost?: number | null;
    /** abas order confirmations (detail responses). */
    documents?: OrderDocument[];
}

export interface OrdersResponse {
    '@context': string;
    '@id': string;
    '@type': string;
    totalItems: number;
    member: Order[];
    view?: {
        '@id': string;
        '@type': string;
        'first'?: string;
        'last'?: string;
        'next'?: string;
        'previous'?: string;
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

export interface TransformedOrdersResponse {
    orders: Order[];
    totalOrders: number;
    pagination: PaginationLinks;
    currentPage: number;
    totalPages: number;
}
