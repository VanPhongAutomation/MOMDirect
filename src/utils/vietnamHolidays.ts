import type { AppLanguage } from '../types/mom';

export interface HolidayInfo {
  emoji: string;
  nameVi: string;
  nameEn: string;
  isMajor: boolean; // official public holiday / major observance
}

// Fixed solar holidays (MM-DD)
const FIXED_HOLIDAYS: Record<string, HolidayInfo> = {
  '01-01': { emoji: '🎆', nameVi: 'Tết Dương lịch', nameEn: "New Year's Day", isMajor: true },
  '02-14': { emoji: '💝', nameVi: 'Valentine', nameEn: "Valentine's Day", isMajor: false },
  '03-08': { emoji: '💐', nameVi: 'Quốc tế Phụ nữ', nameEn: "Women's Day", isMajor: false },
  '04-30': { emoji: '🇻🇳', nameVi: 'Giải phóng miền Nam', nameEn: 'Reunification Day', isMajor: true },
  '05-01': { emoji: '🎉', nameVi: 'Quốc tế Lao động', nameEn: 'Labor Day', isMajor: true },
  '06-01': { emoji: '🎈', nameVi: 'Quốc tế Thiếu nhi', nameEn: "Children's Day", isMajor: false },
  '09-02': { emoji: '🇻🇳', nameVi: 'Quốc khánh 2/9', nameEn: 'National Day', isMajor: true },
  '10-20': { emoji: '🌸', nameVi: 'Phụ nữ Việt Nam', nameEn: 'VN Women Day', isMajor: false },
  '11-20': { emoji: '📚', nameVi: 'Nhà giáo Việt Nam', nameEn: "Teachers' Day", isMajor: false },
  '12-24': { emoji: '🎄', nameVi: 'Đêm Giáng sinh', nameEn: 'Christmas Eve', isMajor: false },
  '12-25': { emoji: '🎅', nameVi: 'Lễ Giáng sinh', nameEn: 'Christmas Day', isMajor: true },
};

// Vietnam Lunar holidays mapped to solar YYYY-MM-DD (2025 - 2028)
const LUNAR_HOLIDAYS: Record<string, HolidayInfo> = {
  // 2025
  '2025-01-28': { emoji: '🧧', nameVi: 'Giao thừa', nameEn: 'Lunar NY Eve', isMajor: true },
  '2025-01-29': { emoji: '🧧', nameVi: 'Mùng 1 Tết', nameEn: 'Lunar New Year', isMajor: true },
  '2025-01-30': { emoji: '🧧', nameVi: 'Mùng 2 Tết', nameEn: 'Tet Day 2', isMajor: true },
  '2025-01-31': { emoji: '🧧', nameVi: 'Mùng 3 Tết', nameEn: 'Tet Day 3', isMajor: true },
  '2025-04-07': { emoji: '🏮', nameVi: 'Giỗ Tổ Hùng Vương', nameEn: 'Hung Kings Day', isMajor: true },
  '2025-10-06': { emoji: '🥮', nameVi: 'Tết Trung Thu', nameEn: 'Mid-Autumn', isMajor: false },
  // 2026
  '2026-02-16': { emoji: '🧧', nameVi: 'Giao thừa', nameEn: 'Lunar NY Eve', isMajor: true },
  '2026-02-17': { emoji: '🧧', nameVi: 'Mùng 1 Tết', nameEn: 'Lunar New Year', isMajor: true },
  '2026-02-18': { emoji: '🧧', nameVi: 'Mùng 2 Tết', nameEn: 'Tet Day 2', isMajor: true },
  '2026-02-19': { emoji: '🧧', nameVi: 'Mùng 3 Tết', nameEn: 'Tet Day 3', isMajor: true },
  '2026-04-26': { emoji: '🏮', nameVi: 'Giỗ Tổ Hùng Vương', nameEn: 'Hung Kings Day', isMajor: true },
  '2026-09-25': { emoji: '🥮', nameVi: 'Tết Trung Thu', nameEn: 'Mid-Autumn', isMajor: false },
  // 2027
  '2027-02-05': { emoji: '🧧', nameVi: 'Giao thừa', nameEn: 'Lunar NY Eve', isMajor: true },
  '2027-02-06': { emoji: '🧧', nameVi: 'Mùng 1 Tết', nameEn: 'Lunar New Year', isMajor: true },
  '2027-02-07': { emoji: '🧧', nameVi: 'Mùng 2 Tết', nameEn: 'Tet Day 2', isMajor: true },
  '2027-02-08': { emoji: '🧧', nameVi: 'Mùng 3 Tết', nameEn: 'Tet Day 3', isMajor: true },
  '2027-04-16': { emoji: '🏮', nameVi: 'Giỗ Tổ Hùng Vương', nameEn: 'Hung Kings Day', isMajor: true },
  '2027-09-15': { emoji: '🥮', nameVi: 'Tết Trung Thu', nameEn: 'Mid-Autumn', isMajor: false },
  // 2028
  '2028-01-25': { emoji: '🧧', nameVi: 'Giao thừa', nameEn: 'Lunar NY Eve', isMajor: true },
  '2028-01-26': { emoji: '🧧', nameVi: 'Mùng 1 Tết', nameEn: 'Lunar New Year', isMajor: true },
  '2028-01-27': { emoji: '🧧', nameVi: 'Mùng 2 Tết', nameEn: 'Tet Day 2', isMajor: true },
  '2028-01-28': { emoji: '🧧', nameVi: 'Mùng 3 Tết', nameEn: 'Tet Day 3', isMajor: true },
  '2028-04-04': { emoji: '🏮', nameVi: 'Giỗ Tổ Hùng Vương', nameEn: 'Hung Kings Day', isMajor: true },
  '2028-10-03': { emoji: '🥮', nameVi: 'Tết Trung Thu', nameEn: 'Mid-Autumn', isMajor: false },
};

export function getHolidayForDate(dateStr: string): HolidayInfo | null {
  if (!dateStr || dateStr.length < 10) return null;
  if (LUNAR_HOLIDAYS[dateStr]) return LUNAR_HOLIDAYS[dateStr];
  const mmdd = dateStr.slice(5, 10);
  if (FIXED_HOLIDAYS[mmdd]) return FIXED_HOLIDAYS[mmdd];
  return null;
}

export function getHolidayLabel(h: HolidayInfo, lang: AppLanguage): string {
  return lang === 'vi' ? h.nameVi : h.nameEn;
}
