import {parsePhoneNumberFromString} from 'libphonenumber-js/max';

// Require explicit international dialing codes. Never infer location from language.
export function normalizeContact(value: string): string {
  const input = value.trim();
  if (input.includes('@')) return input.toLowerCase();
  if (!/^\+[\d ().-]+$/.test(input)) return input;
  return input.replace(/[ ().-]/g, '');
}

export function isValidMobile(value: string): boolean {
  if (!/^\+[1-9]\d{5,14}$/.test(value)) return false;
  const number = parsePhoneNumberFromString(value, { extract:false });
  if (!number?.isValid() || number.number !== value) return false;
  const national = number.nationalNumber;
  return !/^(\d{1,2})\1{3,}$/.test(national) &&
    !(national.length >= 8 && ['01234567890123456789','98765432109876543210'].some(s=>s.includes(national)));
}
export const isValidContact = (value: string) => {
  const contact = normalizeContact(value);
  return contact.length <= 200 && (isValidMobile(contact) || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact));
};
