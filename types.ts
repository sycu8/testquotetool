export enum PricingCategory {
  CORE = 'Core Platform & WAF',
  SECURITY = 'Advanced Security',
  PERFORMANCE = 'Performance & Reliability',
  SERVICES = 'Services & Support'
}

export interface PricingItem {
  id: string;
  name: string;
  description?: string;
  unit: string;
  unitPriceUSD: number;
  category: PricingCategory;
  isBaseFee?: boolean; // If true, quantity is toggleable (0 or 1)
  isOneTime?: boolean; // If true, only applies once (Year 1)
  isComputed?: boolean; // For Premium Success
  associatedBaseFeeId?: string; // ID of the base fee item required for this item
}

export interface YearlyConfig {
  [itemId: string]: number; // Quantity
}

export interface AppState {
  quantities: {
    year1: YearlyConfig;
    year2: YearlyConfig;
    year3: YearlyConfig;
  };
  duration: number; // 1, 2, or 3
  includeImplementation: boolean;
  premiumSuccessRate: number; // 0.2 for 20%
  discountRate: number; // Percentage (0-100)
  exchangeRate: number;
}

export interface SavedConfig {
  id: string;
  name: string;
  timestamp: number;
  state: AppState;
  prompt: string;
  explanation: string | null;
}

export interface QuotationData {
  customerName: string;
  customerAddress: string;
  salesName: string;
  salesEmail: string;
  note: string;
  language: 'en' | 'vi';
}

export const EXCHANGE_RATE = 25500; // Default VND per USD (based on approx VCB Sell Rate)