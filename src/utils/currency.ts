import { CurrencyCode } from '../types/marketplace';

export interface CurrencyConfig {
  code: CurrencyCode;
  symbol: string;
  label: string;
  region: string;
  rateFromUsd: number;
}

export const CURRENCIES: CurrencyConfig[] = [
  { code: 'USD', symbol: '$', label: 'USD ($)', region: 'Global Diaspora', rateFromUsd: 1 },
  { code: 'ZAR', symbol: 'R', label: 'ZAR (R)', region: 'South Africa', rateFromUsd: 18.2 },
  { code: 'KES', symbol: 'KSh', label: 'KES (KSh)', region: 'Kenya / East Africa', rateFromUsd: 129.0 },
  { code: 'NGN', symbol: '₦', label: 'NGN (₦)', region: 'Nigeria / West Africa', rateFromUsd: 1580.0 },
  { code: 'GHS', symbol: '₵', label: 'GHS (₵)', region: 'Ghana / West Africa', rateFromUsd: 15.6 },
  { code: 'UGX', symbol: 'USh', label: 'UGX (USh)', region: 'Uganda / East Africa', rateFromUsd: 3680.0 },
  { code: 'TZS', symbol: 'TSh', label: 'TZS (TSh)', region: 'Tanzania / East Africa', rateFromUsd: 2650.0 },
  { code: 'RWF', symbol: 'FRw', label: 'RWF (FRw)', region: 'Rwanda / East Africa', rateFromUsd: 1360.0 },
];

export function getCurrencyConfig(code: CurrencyCode): CurrencyConfig {
  return CURRENCIES.find((c) => c.code === code) ?? CURRENCIES[0];
}

export function convertUsdAmount(usdAmount: number, currency: CurrencyCode): number {
  const cfg = getCurrencyConfig(currency);
  const converted = usdAmount * cfg.rateFromUsd;
  if (currency === 'UGX' || currency === 'TZS' || currency === 'RWF' || currency === 'NGN') {
    return Math.round(converted);
  }
  return Number(converted.toFixed(2));
}

export function convertCurrencyAmount(
  amount: number,
  from: CurrencyCode,
  to: CurrencyCode
): number {
  if (!Number.isFinite(amount)) return 0;
  if (from === to) return amount;
  const fromCfg = getCurrencyConfig(from);
  const usdValue = amount / fromCfg.rateFromUsd;
  if (to === 'USD') {
    return Number(usdValue.toFixed(2));
  }
  return convertUsdAmount(usdValue, to);
}

export function formatCurrency(usdAmount: number, currency: CurrencyCode): string {
  const cfg = getCurrencyConfig(currency);
  const value = convertUsdAmount(usdAmount, currency);
  const formatted =
    currency === 'UGX' || currency === 'TZS' || currency === 'RWF' || currency === 'NGN'
      ? value.toLocaleString(undefined, { maximumFractionDigits: 0 })
      : value.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return `${cfg.symbol}${formatted}`;
}

export function formatNativeCurrency(nativeAmount: number, currency: CurrencyCode): string {
  const cfg = getCurrencyConfig(currency);
  const formatted =
    currency === 'UGX' || currency === 'TZS' || currency === 'RWF' || currency === 'NGN'
      ? Math.round(nativeAmount).toLocaleString(undefined, { maximumFractionDigits: 0 })
      : Number(nativeAmount.toFixed(2)).toLocaleString(undefined, {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2,
        });
  return `${cfg.symbol}${formatted}`;
}
