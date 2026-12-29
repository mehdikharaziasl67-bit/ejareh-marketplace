import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  getPersianValidationMessage,
  type ValidationDescriptor,
} from '../src/lib/persianFormValidation.ts';

function baseValidity(
  overrides: Partial<ValidationDescriptor['validity']> = {}
): ValidationDescriptor['validity'] {
  return {
    valueMissing: false,
    typeMismatch: false,
    tooShort: false,
    tooLong: false,
    rangeUnderflow: false,
    rangeOverflow: false,
    stepMismatch: false,
    badInput: false,
    patternMismatch: false,
    ...overrides,
  };
}

describe('getPersianValidationMessage', () => {
  it('localizes valueMissing for text, textarea, select, radio, and checkbox', () => {
    assert.equal(
      getPersianValidationMessage({
        tagName: 'TEXTAREA',
        validity: baseValidity({ valueMissing: true }),
      }),
      'لطفاً این فیلد را پر کنید.'
    );
    assert.equal(
      getPersianValidationMessage({
        tagName: 'INPUT',
        type: 'text',
        validity: baseValidity({ valueMissing: true }),
      }),
      'لطفاً این فیلد را پر کنید.'
    );
    assert.equal(
      getPersianValidationMessage({
        tagName: 'SELECT',
        validity: baseValidity({ valueMissing: true }),
      }),
      'لطفاً یکی از گزینه‌ها را انتخاب کنید.'
    );
    assert.equal(
      getPersianValidationMessage({
        tagName: 'INPUT',
        type: 'checkbox',
        validity: baseValidity({ valueMissing: true }),
      }),
      'لطفاً این گزینه را تأیید کنید.'
    );
  });

  it('localizes email/url typeMismatch', () => {
    assert.equal(
      getPersianValidationMessage({
        tagName: 'INPUT',
        type: 'email',
        validity: baseValidity({ typeMismatch: true }),
      }),
      'لطفاً یک نشانی ایمیل معتبر وارد کنید.'
    );
    assert.equal(
      getPersianValidationMessage({
        tagName: 'INPUT',
        type: 'url',
        validity: baseValidity({ typeMismatch: true }),
      }),
      'لطفاً یک نشانی اینترنتی (URL) معتبر وارد کنید.'
    );
  });

  it('localizes length, range, step, badInput, and pattern errors with Persian digits', () => {
    assert.equal(
      getPersianValidationMessage({
        tagName: 'TEXTAREA',
        minLength: 8,
        validity: baseValidity({ tooShort: true }),
      }),
      'لطفاً حداقل ۸ کاراکتر وارد کنید.'
    );
    assert.equal(
      getPersianValidationMessage({
        tagName: 'INPUT',
        maxLength: 120,
        validity: baseValidity({ tooLong: true }),
      }),
      'حداکثر طول مجاز ۱۲۰ کاراکتر است.'
    );
    assert.equal(
      getPersianValidationMessage({
        tagName: 'INPUT',
        type: 'number',
        min: '10',
        validity: baseValidity({ rangeUnderflow: true }),
      }),
      'مقدار واردشده نباید کمتر از ۱۰ باشد.'
    );
    assert.equal(
      getPersianValidationMessage({
        tagName: 'INPUT',
        type: 'number',
        max: '100',
        validity: baseValidity({ rangeOverflow: true }),
      }),
      'مقدار واردشده نباید بیشتر از ۱۰۰ باشد.'
    );
    assert.equal(
      getPersianValidationMessage({
        tagName: 'INPUT',
        type: 'number',
        validity: baseValidity({ badInput: true }),
      }),
      'مقدار واردشده معتبر نیست.'
    );
    assert.equal(
      getPersianValidationMessage({
        tagName: 'INPUT',
        type: 'text',
        validity: baseValidity({ patternMismatch: true }),
      }),
      'قالب مقدار واردشده صحیح نیست.'
    );
  });

  it('returns null when there are no constraint violations', () => {
    assert.equal(
      getPersianValidationMessage({
        tagName: 'INPUT',
        type: 'text',
        validity: baseValidity(),
      }),
      null
    );
  });
});
