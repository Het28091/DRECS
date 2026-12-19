import { isValidContact, isValidMobile, normalizeContact } from './phone';

type Field = HTMLInputElement | HTMLTextAreaElement;
function message(field: Field) {
  const { value, required, minLength, name, type, id } = field;
  if (!value) return '';
  if (name === 'password') {
    if (new TextEncoder().encode(value).length > 72) return 'Use no more than 72 UTF-8 bytes.';
    return '';
  }
  if (type === 'number') {
    return /^\d+$/.test(value) && Number.isSafeInteger(Number(value)) ? '' : 'Enter a whole number using digits only.';
  }
  if (type === 'tel' && !isValidMobile(normalizeContact(value))) return 'Enter a valid international phone number starting with +.';
  if (id === 'shelter-contact' && !isValidContact(value)) return 'Enter a valid international number starting with + or an email address.';
  if (name === 'name' && !/^\p{L}[\p{L}\p{M} .’'-]*$/u.test(value.trim())) return 'Use letters, spaces, periods, apostrophes or hyphens.';
  if (field.dataset.list === 'skills') {
    const skills = value.split(',').map(s=>s.trim()).filter(Boolean);
    if (skills.length > 10 || skills.some(s=>s.length < 2 || s.length > 80))
      return 'Enter up to 10 skills, each between 2 and 80 characters.';
  }
  const length = value.replace(/[\u200B\u202A-\u202E\u2066-\u2069\uFEFF]/g,'').trim().length;
  if (required && !length) return 'Enter a value other than spaces.';
  if (length && minLength > length) return 'Enter at least ' + minLength + ' characters, excluding surrounding spaces.';
  return '';
}

// Re-evaluate on input and submit, including fields changed by autofill.
export function validateField(target: EventTarget | null) {
  if (!(target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement) || !target.willValidate) return;
  target.setCustomValidity(message(target));
}
