export interface ContractSystemSettings {
  brandName?: string;
  hotline?: string;
  bankName?: string;
  accountNumber?: string;
  accountName?: string;
  landlordRepresentative?: string;
  landlordCitizenId?: string;
  landlordAddress?: string;
}

export interface ContractPropertyInput {
  id?: string;
  code: string;
  name: string;
  type?: string | null;
  address?: string | null;
  area?: number | string | null;
  monthlyRent: number | string;
  deposit?: number | string | null;
  depositPaid?: number | string | null;
  electricityRate?: number | string | null;
  waterRate?: number | string | null;
  serviceFee?: number | string | null;
  leaseStartDate?: string | null;
  leaseEndDate?: string | null;
  tenantName?: string | null;
  tenantPhone?: string | null;
  tenantCitizenId?: string | null;
  tenantCitizenIdIssueDate?: string | null;
  tenantCitizenIdIssuePlace?: string | null;
  tenantPermanentAddress?: string | null;
  tenantCount?: number | null;
  vehicleCount?: number | null;
  rentalNotes?: string | null;
  initialElectricityIndex?: number | null;
  initialWaterIndex?: number | null;
  house?: {
    name?: string | null;
    address?: string | null;
  } | null;
}

const VN_DIGITS = ['không', 'một', 'hai', 'ba', 'bốn', 'năm', 'sáu', 'bảy', 'tám', 'chín'];
const VN_SCALES = ['', 'nghìn', 'triệu', 'tỷ', 'nghìn tỷ', 'triệu tỷ'];

function readVietnameseTriple(triple: number, showZeroHundred: boolean): string {
  const hundred = Math.floor(triple / 100);
  const ten = Math.floor((triple % 100) / 10);
  const unit = triple % 10;
  const parts: string[] = [];

  if (hundred > 0 || showZeroHundred) {
    parts.push(VN_DIGITS[hundred], 'trăm');
  }

  if (ten > 1) {
    parts.push(VN_DIGITS[ten], 'mươi');
    if (unit === 1) {
      parts.push('mốt');
    } else if (unit === 4) {
      parts.push('tư');
    } else if (unit === 5) {
      parts.push('lăm');
    } else if (unit > 0) {
      parts.push(VN_DIGITS[unit]);
    }
  } else if (ten === 1) {
    parts.push('mười');
    if (unit === 5) {
      parts.push('lăm');
    } else if (unit > 0) {
      parts.push(VN_DIGITS[unit]);
    }
  } else if (unit > 0) {
    if (hundred > 0 || showZeroHundred) {
      parts.push('lẻ');
    }
    parts.push(VN_DIGITS[unit]);
  }

  return parts.join(' ');
}

/**
 * Chuyển đổi số tiền (VND) sang chữ tiếng Việt chuẩn văn bản pháp lý.
 */
export function numberToVietnameseWords(amount: unknown): string {
  const numeric = Number(amount ?? 0);
  if (!Number.isFinite(numeric) || numeric <= 0) {
    return 'Không đồng';
  }

  const rounded = Math.round(numeric);
  const groups: number[] = [];
  let remaining = rounded;
  while (remaining > 0) {
    groups.push(remaining % 1000);
    remaining = Math.floor(remaining / 1000);
  }

  const segments: string[] = [];
  const highestIndex = groups.length - 1;
  for (let i = highestIndex; i >= 0; i -= 1) {
    const groupValue = groups[i];
    if (groupValue === 0) {
      continue;
    }
    const tripleText = readVietnameseTriple(groupValue, i < highestIndex);
    const scale = VN_SCALES[i] ?? '';
    segments.push(scale ? `${tripleText} ${scale}` : tripleText);
  }

  const rawText = segments.join(' ').replace(/\s+/g, ' ').trim();
  const suffix = rounded >= 1000 && rounded % 1000 === 0 ? 'đồng chẵn' : 'đồng';
  const capitalized = rawText.charAt(0).toUpperCase() + rawText.slice(1);
  return `${capitalized} ${suffix}`;
}

/**
 * Tính số tháng thuê ước tính giữa ngày bắt đầu và ngày kết thúc hợp đồng.
 */
export function calculateLeaseMonths(
  startDate?: string | null,
  endDate?: string | null,
): number | null {
  if (!startDate || !endDate) {
    return null;
  }
  const start = new Date(startDate);
  const end = new Date(endDate);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end <= start) {
    return null;
  }

  let months =
    (end.getFullYear() - start.getFullYear()) * 12 + (end.getMonth() - start.getMonth());
  const dayDiff = end.getDate() - start.getDate();

  if (dayDiff >= 25) {
    months += 1;
  } else if (dayDiff <= -25) {
    months -= 1;
  }

  return months >= 1 ? months : null;
}

export function escapeHtml(raw: unknown): string {
  const str = String(raw ?? '');
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function formatContractCurrency(val: unknown): string {
  const n = Number(val ?? 0);
  if (!Number.isFinite(n)) {
    return '0 đ';
  }
  return `${new Intl.NumberFormat('vi-VN').format(n)} đ`;
}

export function formatContractDate(val?: string | null): string {
  if (!val) {
    return '..../..../20....';
  }
  const parsed = new Date(val);
  if (Number.isNaN(parsed.getTime())) {
    return '..../..../20....';
  }
  return parsed.toLocaleDateString('vi-VN');
}

function formatMeterIndex(val: number | null | undefined, unit: string): string {
  if (typeof val === 'number' && Number.isFinite(val)) {
    return `${new Intl.NumberFormat('vi-VN').format(val)} ${unit}`;
  }
  return `........ ${unit}`;
}

export interface ResolvedContractContext {
  brand: string;
  hotline: string;
  bankName: string;
  accountNumber: string;
  accountName: string;
  houseName: string;
  fullAddress: string;
  landlordAddress: string;
  landlordRepresentative: string;
  landlordCitizenId: string;
  isCommercial: boolean;
  contractTitle: string;
  unitNoun: string;
  usagePurpose: string;
  contractYear: number;
  signDay: string;
  signMonth: string;
  contractNo: string;
  code: string;
  name: string;
  areaLabel: string;
  rentValue: number;
  depositValue: number;
  elecRate: number;
  waterRate: number;
  serviceFeeValue: number;
  leasePeriodLabel: string;
  tenantName: string;
  tenantPhone: string;
  tenantCccd: string;
  tenantCccdDate: string;
  tenantCccdPlace: string;
  tenantPermanentAddress: string;
  tenantCount: number;
  vehicleCount: number;
  initialElecText: string;
  initialWaterText: string;
  rentalNotes: string;
}

export function resolveContractContext(
  property: ContractPropertyInput,
  settings: ContractSystemSettings = {},
): ResolvedContractContext {
  const brand = settings.brandName?.trim() || 'DRLAND';
  const hotline = settings.hotline?.trim() || '0943.257.089';
  const bankName = settings.bankName?.trim() || 'Ví điện tử ZaloPay';
  const accountNumber = settings.accountNumber?.trim() || '0943257089';
  const accountName = settings.accountName?.trim() || 'VO HAI LONG';
  const houseName = property.house?.name?.trim() || brand;
  const fullAddress =
    property.address?.trim() || property.house?.address?.trim() || 'TP. Hồ Chí Minh';
  const landlordAddress = settings.landlordAddress?.trim() || fullAddress;

  const isCommercial = property.type === 'COMMERCIAL_SPACE';
  const contractTitle = isCommercial
    ? 'HỢP ĐỒNG THUÊ MẶT BẰNG KINH DOANH'
    : 'HỢP ĐỒNG THUÊ PHÒNG TRỌ';
  const unitNoun = isCommercial ? 'mặt bằng kinh doanh' : 'phòng trọ';
  const usagePurpose = isCommercial
    ? 'kinh doanh hợp pháp theo đúng quy định của pháp luật và nội quy tòa nhà'
    : 'để ở sinh hoạt hợp pháp, không sử dụng làm kho chứa hàng cấm hoặc hoạt động trái pháp luật';

  const now = new Date();
  const contractYear = now.getFullYear();
  const signDay = String(now.getDate()).padStart(2, '0');
  const signMonth = String(now.getMonth() + 1).padStart(2, '0');
  const contractNo = `${property.code}/${contractYear}/HĐT-${brand.toUpperCase()}`;

  const rentValue = Number(property.monthlyRent ?? 0);
  const depositValue = Number(
    property.depositPaid ?? property.deposit ?? property.monthlyRent ?? 0,
  );
  const elecRate = Number(property.electricityRate ?? 0);
  const waterRate = Number(property.waterRate ?? 0);
  const serviceFeeValue = Number(property.serviceFee ?? 0);

  const leaseMonths = calculateLeaseMonths(property.leaseStartDate, property.leaseEndDate);
  const startDateLabel = formatContractDate(property.leaseStartDate);
  const endDateLabel = formatContractDate(property.leaseEndDate);
  const leasePeriodLabel = leaseMonths
    ? `${leaseMonths} tháng (từ ngày ${startDateLabel} đến hết ngày ${endDateLabel})`
    : `từ ngày ${startDateLabel} đến hết ngày ${endDateLabel}`;

  return {
    brand,
    hotline,
    bankName,
    accountNumber,
    accountName,
    houseName,
    fullAddress,
    landlordAddress,
    landlordRepresentative: settings.landlordRepresentative?.trim() || '',
    landlordCitizenId: settings.landlordCitizenId?.trim() || '',
    isCommercial,
    contractTitle,
    unitNoun,
    usagePurpose,
    contractYear,
    signDay,
    signMonth,
    contractNo,
    code: property.code,
    name: property.name,
    areaLabel: `${property.area ?? '--'} m²`,
    rentValue,
    depositValue,
    elecRate,
    waterRate,
    serviceFeeValue,
    leasePeriodLabel,
    tenantName: property.tenantName?.trim() || '........................................',
    tenantPhone: property.tenantPhone?.trim() || '....................',
    tenantCccd: property.tenantCitizenId?.trim() || '....................',
    tenantCccdDate: property.tenantCitizenIdIssueDate?.trim() || '..../..../20....',
    tenantCccdPlace:
      property.tenantCitizenIdIssuePlace?.trim() || '........................',
    tenantPermanentAddress:
      property.tenantPermanentAddress?.trim() ||
      '........................................................',
    tenantCount: property.tenantCount ?? 1,
    vehicleCount: property.vehicleCount ?? 0,
    initialElecText: formatMeterIndex(property.initialElectricityIndex, 'kWh'),
    initialWaterText: formatMeterIndex(property.initialWaterIndex, 'm³'),
    rentalNotes: property.rentalNotes?.trim() || '',
  };
}

