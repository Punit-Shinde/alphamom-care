import { inputErrorCodeFor } from '@shared/inputRules';
import { t, type Language } from '../../../../i18n/translations';

/**
 * The field a refused save belongs to (by its message key), so the message shows next to that
 * field. Null when it belongs to no one field: then it shows at the top of the form.
 * The message may be the form's own text, a translated input check, or the server's English one.
 */
export function errorField<F extends string>(lang: Language, message: string, fields: Partial<Record<string, F>>): F | null {
  if (!message) return null;
  const code = inputErrorCodeFor(message);
  if (code && fields[code]) return fields[code]!;
  const key = Object.keys(fields).find((k) => t(lang, k as any) === message);
  return key ? fields[key]! : null;
}

/** A save error split into the part for the top of the form and the part for one field. */
export function splitError<F extends string>(lang: Language, message: string, fields: Partial<Record<string, F>>) {
  const field = errorField(lang, message, fields);
  return {
    /** Shown at the top: the message when it belongs to no field */
    top: field ? '' : message,
    /** A field is marked: the footer asks to fix it (it may be scrolled out of view) */
    marked: field !== null,
    of: (f: F): string | undefined => (field === f ? message : undefined),
  };
}
