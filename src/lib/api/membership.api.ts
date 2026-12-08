import { authState } from '$lib/stores/auth.store';
import { apiRequest } from './client';
import type {
  BillingCycle,
  IndianPaymentMethod,
  MembershipPlanCode,
  MembershipStatus,
  MembershipTier,
  PaymentGateway,
  PaymentPurpose,
  PaymentStatus,
} from './types';

export interface MembershipPlan {
  id: string;
  planCode: MembershipPlanCode;
  tier: MembershipTier;
  name: string;
  description: string | null;
  billingCycle: BillingCycle;
  amountPaise: number;
  amountInr: number;
  currency: string;
  adsEnabled: boolean;
  features: string[];
}

export interface IndustryMasterItem {
  id: string;
  code: string;
  name: string;
  category: string;
  description: string | null;
  displayOrder: number;
}

export interface PaymentMethodDetails {
  upiApp?: string;
  upiVpaMasked?: string;
  cardNetwork?: string;
  cardLast4?: string;
  bankName?: string;
  transferMode?: string;
  referenceNumber?: string;
}

export interface PaymentTransaction {
  id: string;
  purpose: PaymentPurpose;
  projectId: string | null;
  projectTitle: string | null;
  projectFormat?: 'quick' | 'advanced' | null;
  pricingTier?: 'standard' | 'inclusive' | null;
  slotConsumedAt: string | null;
  gateway: PaymentGateway;
  gatewayOrderId: string;
  gatewayPaymentId: string | null;
  paymentMethod: IndianPaymentMethod | null;
  paymentMethodDetails: Record<string, unknown>;
  amountPaise: number;
  amountInr: number;
  currency: string;
  status: PaymentStatus;
  receiptNumber: string;
  failureReason: string | null;
  paidAt: string | null;
  createdAt: string;
}

export interface ActiveProjectPack {
  id: string;
  projectFormat: 'quick' | 'advanced';
  pricingTier: 'standard' | 'inclusive';
  countryCode: string;
  currency: string;
  creditsTotal: number;
  creditsUsed: number;
  creditsRemaining: number;
  purchasedAt: string;
  expiresAt: string;
  status: 'active' | 'exhausted' | 'expired';
}

export interface CountryPricingConfig {
  id: string;
  countryCode: string;
  countryName: string;
  currency: string;
  currencySymbol: string;
  projectFormat: 'quick' | 'advanced';
  freeLimit: number;
  packProjectCount: number;
  packValidityDays: number;
  standardPriceMinor: number;
  standardPriceDisplay: number;
  inclusivePriceMinor: number | null;
  inclusivePriceDisplay: number | null;
  inclusiveEnabled: boolean;
  taxMode: 'exclusive' | 'inclusive' | 'none';
  taxRateBps: number;
  taxLabel: string;
  pppMultiplier: number;
  exchangeRateToInr: number;
  isLaunchEnabled: boolean;
  notes: string | null;
  updatedAt: string;
}

export interface SuggestCountryPricingResponse {
  countryCode: string;
  currency: string;
  currencySymbol: string;
  incomeTier: string;
  pppMultiplier: number;
  exchangeRateToInr: number;
  exchangeRateSource: 'live_api' | 'fallback';
  suggestedStandardPriceMinor: number;
  suggestedStandardPriceDisplay: number;
  inclusiveEnabled: boolean;
  taxMode: 'exclusive' | 'inclusive' | 'none';
  taxRateBps: number;
  taxLabel: string;
  rationale: string;
}

export interface ProjectPostingQuota {
  freeProjectLimit: number;
  authoredProjectsCount: number;
  freeProjectsUsed: number;
  freeProjectsRemaining: number;
  availablePaidSlots: number;
  totalPaidSlotsPurchased: number;
  pricePerProjectPaise: number;
  pricePerProjectInr: number;
  currency: string;
  requiresPaymentForNextProject: boolean;
  canCreateProjectNow: boolean;
  nextProjectNumber: number;
  projectFormat?: 'quick' | 'advanced';
  countryCode?: string;
  countryName?: string;
  currencySymbol?: string;
  packProjectCount?: number;
  packValidityDays?: number;
  standardPriceMinor?: number;
  standardPriceDisplay?: number;
  inclusivePriceMinor?: number | null;
  inclusivePriceDisplay?: number | null;
  inclusiveEnabled?: boolean;
  taxMode?: 'exclusive' | 'inclusive' | 'none';
  taxRateBps?: number;
  taxLabel?: string;
  standardTaxMinor?: number;
  standardTotalMinor?: number;
  inclusiveTaxMinor?: number | null;
  inclusiveTotalMinor?: number | null;
  activePacks?: ActiveProjectPack[];
}

export interface BillingSummaryResponse {
  quota: ProjectPostingQuota;
  quickQuota?: ProjectPostingQuota;
  advancedQuota?: ProjectPostingQuota;
  recentPayments: PaymentTransaction[];
}

export interface CreatePaymentOrderResponse {
  transactionId: string;
  purpose: PaymentPurpose;
  gateway: PaymentGateway;
  gatewayOrderId: string;
  gatewayKeyId: string | null;
  planCode?: MembershipPlanCode | null;
  planName: string;
  itemDescription?: string;
  amountPaise: number;
  amountInr: number;
  currency: string;
  receiptNumber: string;
  supportedMethods: IndianPaymentMethod[];
  isSandbox: boolean;
  sandboxPaymentId?: string | null;
  sandboxSignature?: string | null;
  projectFormat?: 'quick' | 'advanced';
  pricingTier?: 'standard' | 'inclusive';
  countryCode?: string;
  currencySymbol?: string;
  subtotalMinor?: number;
  taxMinor?: number;
  taxLabel?: string;
  packProjectCount?: number;
  packValidityDays?: number;
}

export interface UserMembershipSummary {
  tier: MembershipTier;
  planCode: MembershipPlanCode;
  planName: string;
  status: MembershipStatus;
  adsEnabled: boolean;
  startedAt: string | null;
  expiresAt: string | null;
  autoRenew: boolean;
  recentPayments: PaymentTransaction[];
}

export interface VerifyPaymentResponse {
  verified: boolean;
  purpose: PaymentPurpose;
  membership?: UserMembershipSummary | null;
  quota?: ProjectPostingQuota | null;
  transaction: PaymentTransaction;
}

export const membershipApi = {
  listPlans(): Promise<MembershipPlan[]> {
    return apiRequest<MembershipPlan[]>('/membership/plans', { method: 'GET', auth: false });
  },

  listIndustries(params?: { category?: string; q?: string }): Promise<IndustryMasterItem[]> {
    const query = new URLSearchParams();
    if (params?.category) query.set('category', params.category);
    if (params?.q) query.set('q', params.q);
    const qs = query.toString();
    return apiRequest<IndustryMasterItem[]>(`/membership/industries${qs ? `?${qs}` : ''}`, {
      method: 'GET',
      auth: false,
    });
  },

  getBillingSummary(): Promise<BillingSummaryResponse> {
    return apiRequest<BillingSummaryResponse>('/membership/billing', {
      method: 'GET',
      auth: true,
    });
  },

  getProjectPostingQuota(
    format: 'quick' | 'advanced' = 'advanced',
    countryCode?: string,
  ): Promise<ProjectPostingQuota> {
    const query = new URLSearchParams();
    if (format) query.set('format', format);
    if (countryCode) query.set('countryCode', countryCode);
    const qs = query.toString();
    return apiRequest<ProjectPostingQuota>(`/membership/project-quota${qs ? `?${qs}` : ''}`, {
      method: 'GET',
      auth: true,
    });
  },

  createProjectPostOrder(payload?: {
    preferredMethod?: IndianPaymentMethod;
    projectFormat?: 'quick' | 'advanced';
    pricingTier?: 'standard' | 'inclusive';
    inclusiveSelfDeclared?: boolean;
    countryCode?: string;
  }): Promise<CreatePaymentOrderResponse> {
    return apiRequest<CreatePaymentOrderResponse>('/membership/payments/create-project-order', {
      method: 'POST',
      auth: true,
      body: payload ?? {},
    });
  },

  listAdminCountryPricing(): Promise<CountryPricingConfig[]> {
    return apiRequest<CountryPricingConfig[]>('/membership/admin/pricing', {
      method: 'GET',
      auth: true,
    });
  },

  upsertAdminCountryPricing(payload: {
    countryCode: string;
    countryName: string;
    currency: string;
    currencySymbol: string;
    projectFormat: 'quick' | 'advanced';
    freeLimit: number;
    packProjectCount: number;
    packValidityDays?: number;
    standardPriceMinor: number;
    inclusivePriceMinor?: number | null;
    inclusiveEnabled?: boolean;
    taxMode?: 'exclusive' | 'inclusive' | 'none';
    taxRateBps?: number;
    taxLabel?: string;
    pppMultiplier?: number;
    exchangeRateToInr?: number;
    isLaunchEnabled?: boolean;
    notes?: string | null;
  }): Promise<CountryPricingConfig> {
    return apiRequest<CountryPricingConfig>('/membership/admin/pricing', {
      method: 'PUT',
      auth: true,
      body: payload,
    });
  },

  suggestAdminCountryPricing(payload: {
    countryCode: string;
    currency?: string;
    incomeTier?: 'low' | 'lower_middle' | 'upper_middle' | 'high';
  }): Promise<SuggestCountryPricingResponse> {
    return apiRequest<SuggestCountryPricingResponse>('/membership/admin/pricing/suggest', {
      method: 'POST',
      auth: true,
      body: payload,
    });
  },

  getMyMembership(): Promise<UserMembershipSummary> {
    return apiRequest<UserMembershipSummary>('/membership/me', { method: 'GET', auth: true });
  },

  selectFreePlan(
    source = 'registration_step_2',
    identity?: { userId?: string; email?: string },
  ): Promise<UserMembershipSummary> {
    const userId = identity?.userId ?? authState.get().user?.id;
    const email = identity?.email ?? authState.get().user?.email;
    return apiRequest<UserMembershipSummary>('/membership/select-free', {
      method: 'POST',
      auth: false,
      body: {
        source,
        ...(userId ? { userId } : {}),
        ...(!userId && email ? { email } : {}),
      },
    });
  },

  createPaymentOrder(payload: {
    planCode: 'premium_monthly' | 'premium_yearly';
    preferredMethod?: IndianPaymentMethod;
    userId?: string;
    email?: string;
  }): Promise<CreatePaymentOrderResponse> {
    const userId = payload.userId ?? authState.get().user?.id;
    const email = payload.email ?? authState.get().user?.email;
    return apiRequest<CreatePaymentOrderResponse>('/membership/payments/create-order', {
      method: 'POST',
      auth: false,
      body: {
        ...payload,
        ...(userId ? { userId } : {}),
        ...(!userId && email ? { email } : {}),
      },
    });
  },

  verifyPayment(payload: {
    gatewayOrderId: string;
    gatewayPaymentId: string;
    gatewaySignature: string;
    paymentMethod: IndianPaymentMethod;
    paymentMethodDetails?: PaymentMethodDetails;
    userId?: string;
    email?: string;
  }): Promise<VerifyPaymentResponse> {
    const userId = payload.userId ?? authState.get().user?.id;
    const email = payload.email ?? authState.get().user?.email;
    return apiRequest<VerifyPaymentResponse>('/membership/payments/verify', {
      method: 'POST',
      auth: false,
      body: {
        ...payload,
        ...(userId ? { userId } : {}),
        ...(!userId && email ? { email } : {}),
      },
    });
  },

  updatePaymentStatus(payload: {
    gatewayOrderId: string;
    status: 'failed' | 'authorized';
    paymentMethod?: IndianPaymentMethod;
    failureReason?: string;
    gatewayPaymentId?: string;
    userId?: string;
    email?: string;
  }): Promise<PaymentTransaction> {
    const userId = payload.userId ?? authState.get().user?.id;
    const email = payload.email ?? authState.get().user?.email;
    return apiRequest<PaymentTransaction>('/membership/payments/update-status', {
      method: 'POST',
      auth: false,
      body: {
        ...payload,
        ...(userId ? { userId } : {}),
        ...(!userId && email ? { email } : {}),
      },
    });
  },

  listPaymentHistory(): Promise<PaymentTransaction[]> {
    return apiRequest<PaymentTransaction[]>('/membership/payments/history', {
      method: 'GET',
      auth: true,
    });
  },

  cancelPremium(): Promise<UserMembershipSummary> {
    return apiRequest<UserMembershipSummary>('/membership/cancel', {
      method: 'POST',
      auth: true,
    });
  },
};
