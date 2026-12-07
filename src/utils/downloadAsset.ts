import { auth } from '../firebase';
import { LicenseTier, Order, OrderItem } from '../types/marketplace';
import { formatCurrency } from './currency';

const LICENSE_TERMS: Record<LicenseTier, string[]> = {
  Personal: [
    'Use for personal creative projects, wall prints in your home, and non-commercial mockups.',
    'Unlimited personal downloads across your own devices.',
    'Reselling, redistributing, or sublicensing the original files as standalone assets is prohibited.',
  ],
  Commercial: [
    'Use in client work, commercial branding, marketing campaigns, and up to 5,000 end-product units.',
    'Includes commercial attribution rights for digital & physical client deliverables.',
    'Source asset files may not be resold or shared as competing stock/template packs.',
  ],
  Extended: [
    'Unlimited commercial impressions, retail merchandising, SaaS/app integration, and multi-seat studio teams.',
    'Includes global broadcast, packaging, and unlimited reproduction rights for end products.',
    'Original editable asset files remain copyright of the issuing studio.',
  ],
};

export function safeDeliverableDownloadPath(url?: string): string | null {
  if (!url) return null;
  const trimmed = url.trim();
  if (/^\/api\/assets\/[a-zA-Z0-9._-]+$/.test(trimmed)) {
    return trimmed;
  }
  return null;
}

export async function getSignedAssetDownloadUrl(params: {
  assetPath: string;
  orderId?: string;
  productId?: string;
  downloadName?: string;
}): Promise<string> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Sign in to your account to download purchased digital releases.');
  }
  const idToken = await user.getIdToken();
  const resp = await fetch('/api/assets/sign', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify(params),
  });
  const data = (await resp.json().catch(() => ({}))) as {
    signedUrl?: string;
    error?: string;
  };
  if (!resp.ok || !data.signedUrl) {
    throw new Error(data.error || 'Could not authorize digital package download.');
  }
  return data.signedUrl;
}

/**
 * Downloads the real seller-uploaded deliverable archive/file via a short-lived signed URL,
 * or generates a verified creative release package SVG if no binary file was attached.
 */
export async function downloadDigitalOrderItem(
  item: OrderItem,
  orderNumber: string,
  overrideFileUrl?: string,
  overrideFileName?: string,
  orderId?: string
): Promise<void> {
  const assetPath =
    safeDeliverableDownloadPath(overrideFileUrl) ??
    safeDeliverableDownloadPath(item.deliverableFileUrl);

  if (assetPath) {
    const fileName = overrideFileName || item.deliverableFileName || `${orderNumber}-release`;
    const signedUrl = await getSignedAssetDownloadUrl({
      assetPath,
      orderId,
      productId: item.productId,
      downloadName: fileName,
    });
    const link = document.createElement('a');
    link.href = signedUrl;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    return;
  }

  const safeSlug =
    item.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '') || 'digital-release';

  const variationLine =
    item.selectedVariations && Object.keys(item.selectedVariations).length > 0
      ? Object.entries(item.selectedVariations)
          .map(([k, v]) => `${k}: ${v}`)
          .join(' · ')
      : '';

  const svgContent = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 900" width="1200" height="900">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#FCFAF7"/>
      <stop offset="100%" stop-color="#F2EAE0"/>
    </linearGradient>
    <pattern id="motif" width="120" height="120" patternUnits="userSpaceOnUse">
      <circle cx="60" cy="60" r="26" fill="none" stroke="#D9531E" stroke-width="2" opacity="0.22"/>
      <path d="M0 60 L60 0 L120 60 L60 120 Z" fill="none" stroke="#22304A" stroke-width="1.5" opacity="0.16"/>
    </pattern>
  </defs>
  <rect width="1200" height="900" fill="url(#bg)"/>
  <rect x="48" y="48" width="1104" height="804" fill="url(#motif)" stroke="#1C1917" stroke-width="2"/>
  <rect x="96" y="96" width="1008" height="708" fill="#FCFAF7" fill-opacity="0.92" stroke="#D9531E" stroke-width="1.5"/>
  <circle cx="600" cy="300" r="110" fill="#D9531E" opacity="0.14"/>
  <circle cx="600" cy="300" r="74" fill="#22304A"/>
  <path d="M555 300 L600 240 L645 300 L600 360 Z" fill="#E8A948"/>
  <circle cx="600" cy="300" r="18" fill="#FCFAF7"/>
  <text x="600" y="476" text-anchor="middle" font-family="Georgia, serif" font-size="36" fill="#1C1917">${escapeXml(item.title)}</text>
  <text x="600" y="526" text-anchor="middle" font-family="sans-serif" font-size="18" fill="#6B635B">Studio: ${escapeXml(item.shopName)} · License: ${escapeXml(item.license)}</text>
  <text x="600" y="568" text-anchor="middle" font-family="monospace" font-size="15" fill="#1C1917">Order ${escapeXml(orderNumber)} · Formats: ${escapeXml(item.fileFormats.join(', '))}</text>
  ${
    variationLine
      ? `<text x="600" y="610" text-anchor="middle" font-family="sans-serif" font-size="15" fill="#22304A">${escapeXml(variationLine)}</text>`
      : ''
  }
  ${
    item.personalization
      ? `<text x="600" y="652" text-anchor="middle" font-family="sans-serif" font-size="16" fill="#D9531E">Personalization: ${escapeXml(item.personalization)}</text>`
      : ''
  }
  <text x="600" y="744" text-anchor="middle" font-family="sans-serif" font-size="14" fill="#6B635B">Afro Digitals Verified Digital Craft Release</text>
</svg>`;

  const blob = new Blob([svgContent], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${safeSlug}-${item.license.toLowerCase()}.svg`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function buildOrderCertificateHtml(order: Order): string {
  const rowsHtml = order.items
    .map((item) => {
      const terms = LICENSE_TERMS[item.license] ?? LICENSE_TERMS.Personal;
      const variationSummary =
        item.selectedVariations && Object.keys(item.selectedVariations).length > 0
          ? Object.entries(item.selectedVariations)
              .map(([k, v]) => `${k}: ${v}`)
              .join(' · ')
          : '';
      return `
      <tr>
        <td style="padding:14px 12px;border-bottom:1px solid #EAEAEA;vertical-align:top;">
          <div style="font-weight:600;color:#222222;font-size:14px;">${escapeXml(item.title)}</div>
          <div style="color:#595959;font-size:12px;margin-top:3px;">Studio: ${escapeXml(item.shopName)} · Formats: ${escapeXml(item.fileFormats.join(', '))}</div>
          ${variationSummary ? `<div style="color:#595959;font-size:12px;margin-top:2px;">Options: ${escapeXml(variationSummary)}</div>` : ''}
          ${item.personalization ? `<div style="color:#F1641E;font-size:12px;margin-top:2px;">Personalization: ${escapeXml(item.personalization)}</div>` : ''}
        </td>
        <td style="padding:14px 12px;border-bottom:1px solid #EAEAEA;vertical-align:top;font-size:13px;color:#222222;white-space:nowrap;">
          <strong>${escapeXml(item.license)}</strong>
          <ul style="margin:6px 0 0 16px;padding:0;color:#595959;font-size:11px;line-height:1.45;">
            ${terms.map((t) => `<li>${escapeXml(t)}</li>`).join('')}
          </ul>
        </td>
        <td style="padding:14px 12px;border-bottom:1px solid #EAEAEA;vertical-align:top;text-align:right;font-variant-numeric:tabular-nums;font-weight:600;color:#222222;font-size:14px;">
          ${item.quantity} × ${escapeXml(formatCurrency(item.pricePaid, order.currency))}
        </td>
      </tr>`;
    })
    .join('');

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>Afro Digitals License &amp; Receipt · ${escapeXml(order.orderNumber)}</title>
</head>
<body style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;background:#FAFAFA;color:#222222;margin:0;padding:32px 16px;">
  <main style="max-width:780px;margin:0 auto;background:#FFFFFF;border:1px solid #E5E5E5;border-radius:16px;padding:32px;">
    <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:16px;border-bottom:1px solid #EFEFEF;padding-bottom:20px;margin-bottom:24px;">
      <div>
        <div style="font-size:12px;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;color:#F1641E;">Afro Digitals Marketplace</div>
        <h1 style="margin:6px 0 4px;font-size:24px;color:#222222;">Official License Certificate &amp; Receipt</h1>
        <p style="margin:0;font-size:13px;color:#595959;">Order ${escapeXml(order.orderNumber)} · Issued ${escapeXml(order.createdAt)}</p>
      </div>
      <div style="text-align:right;font-size:12px;color:#595959;line-height:1.6;">
        <div><strong>Buyer Email:</strong> ${escapeXml(order.buyerEmail)}</div>
        <div><strong>Payment:</strong> ${escapeXml(order.paymentProvider)}</div>
        ${order.paymentReference ? `<div style="font-family:monospace;"><strong>Ref:</strong> ${escapeXml(order.paymentReference)}</div>` : ''}
      </div>
    </div>

    <table style="width:100%;border-collapse:collapse;margin-bottom:24px;">
      <thead>
        <tr style="background:#FAFAFA;border-bottom:1px solid #E5E5E5;text-align:left;font-size:12px;color:#595959;">
          <th style="padding:10px 12px;">Creation &amp; Studio</th>
          <th style="padding:10px 12px;">Granted License Terms</th>
          <th style="padding:10px 12px;text-align:right;">Amount</th>
        </tr>
      </thead>
      <tbody>
        ${rowsHtml}
      </tbody>
    </table>

    <div style="display:flex;justify-content:flex-end;margin-bottom:24px;">
      <div style="width:280px;font-size:13px;line-height:1.8;">
        <div style="display:flex;justify-content:space-between;color:#595959;">
          <span>Subtotal</span>
          <span>${escapeXml(formatCurrency(order.subtotal, order.currency))}</span>
        </div>
        ${
          order.discount > 0
            ? `<div style="display:flex;justify-content:space-between;color:#1F5E45;">
                 <span>Bundle &amp; Coupon Savings</span>
                 <span>−${escapeXml(formatCurrency(order.discount, order.currency))}</span>
               </div>`
            : ''
        }
        <div style="display:flex;justify-content:space-between;font-weight:700;font-size:16px;border-top:1px solid #EFEFEF;padding-top:8px;margin-top:6px;">
          <span>Total Paid</span>
          <span>${escapeXml(formatCurrency(order.total, order.currency))}</span>
        </div>
      </div>
    </div>

    <p style="margin:0;font-size:11px;color:#767676;border-top:1px solid #EFEFEF;padding-top:16px;">
      Retain this document as proof of commercial/personal licensing rights for digital creations purchased via Afro Digitals. Print to PDF from your browser if needed.
    </p>
  </main>
</body>
</html>`;
}

/**
 * Generates and downloads a clean, Etsy-style printable Purchase Receipt & License Certificate.
 */
export function downloadOrderLicenseCertificate(order: Order): void {
  const html = buildOrderCertificateHtml(order);
  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `afro-digitals-license-${order.orderNumber}.html`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}
