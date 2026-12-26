import { toPersianDigits } from '../utils/format.ts';

export type ValidatableElement = HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;

export interface ValidationDescriptor {
  tagName: string;
  type?: string;
  minLength?: number;
  maxLength?: number;
  min?: string;
  max?: string;
  validity: {
    valueMissing: boolean;
    typeMismatch: boolean;
    tooShort: boolean;
    tooLong: boolean;
    rangeUnderflow: boolean;
    rangeOverflow: boolean;
    stepMismatch: boolean;
    badInput: boolean;
    patternMismatch: boolean;
  };
}

/**
 * Maps browser HTML5 ValidityState flags to clear, user-friendly Persian messages.
 * Returns `null` when the field has no native constraint violation.
 */
export function getPersianValidationMessage(field: ValidationDescriptor): string | null {
  const { validity } = field;
  const tag = field.tagName.toUpperCase();
  const type = (field.type || '').toLowerCase();

  if (validity.valueMissing) {
    if (tag === 'SELECT' || type === 'radio') {
      return 'لطفاً یکی از گزینه‌ها را انتخاب کنید.';
    }
    if (type === 'checkbox') {
      return 'لطفاً این گزینه را تأیید کنید.';
    }
    return 'لطفاً این فیلد را پر کنید.';
  }

  if (validity.typeMismatch) {
    if (type === 'email') return 'لطفاً یک نشانی ایمیل معتبر وارد کنید.';
    if (type === 'url') return 'لطفاً یک نشانی اینترنتی (URL) معتبر وارد کنید.';
    return 'لطفاً مقدار معتبر وارد کنید.';
  }

  if (validity.tooShort && typeof field.minLength === 'number' && field.minLength > 0) {
    return `لطفاً حداقل ${toPersianDigits(field.minLength)} کاراکتر وارد کنید.`;
  }

  if (validity.tooLong && typeof field.maxLength === 'number' && field.maxLength > 0) {
    return `حداکثر طول مجاز ${toPersianDigits(field.maxLength)} کاراکتر است.`;
  }

  if (validity.rangeUnderflow && field.min) {
    return `مقدار واردشده نباید کمتر از ${toPersianDigits(field.min)} باشد.`;
  }

  if (validity.rangeOverflow && field.max) {
    return `مقدار واردشده نباید بیشتر از ${toPersianDigits(field.max)} باشد.`;
  }

  if (validity.stepMismatch) {
    return 'لطفاً یک عدد معتبر وارد کنید.';
  }

  if (validity.badInput) {
    return 'مقدار واردشده معتبر نیست.';
  }

  if (validity.patternMismatch) {
    return 'قالب مقدار واردشده صحیح نیست.';
  }

  return null;
}

function isValidatableElement(target: EventTarget | null): target is ValidatableElement {
  if (!target || typeof (target as Element).tagName !== 'string') return false;
  const tag = (target as Element).tagName.toUpperCase();
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
}

/**
 * Installs global capture-phase listeners so every native HTML5 form validation
 * tooltip across the whole application appears in Persian instead of English.
 * Returns a cleanup function suitable for React `useEffect`.
 */
export function installPersianFormValidation(): () => void {
  if (typeof document === 'undefined') return () => undefined;

  const localizedFields = new WeakSet<ValidatableElement>();

  const handleInvalid = (event: Event) => {
    const target = event.target;
    if (!isValidatableElement(target)) return;

    // Never overwrite a non-empty custom message set explicitly by a component.
    if (target.validationMessage && target.validity.customError && !localizedFields.has(target)) {
      return;
    }

    const message = getPersianValidationMessage({
      tagName: target.tagName,
      type: 'type' in target ? target.type : undefined,
      minLength: 'minLength' in target ? target.minLength : undefined,
      maxLength: 'maxLength' in target ? target.maxLength : undefined,
      min: 'min' in target ? target.min : undefined,
      max: 'max' in target ? target.max : undefined,
      validity: target.validity,
    });

    if (message) {
      target.setCustomValidity(message);
      localizedFields.add(target);
    }
  };

  const handleClear = (event: Event) => {
    const target = event.target;
    if (!isValidatableElement(target)) return;
    if (localizedFields.has(target)) {
      target.setCustomValidity('');
      localizedFields.delete(target);
    }
  };

  document.addEventListener('invalid', handleInvalid, true);
  document.addEventListener('input', handleClear, true);
  document.addEventListener('change', handleClear, true);

  return () => {
    document.removeEventListener('invalid', handleInvalid, true);
    document.removeEventListener('input', handleClear, true);
    document.removeEventListener('change', handleClear, true);
  };
}
