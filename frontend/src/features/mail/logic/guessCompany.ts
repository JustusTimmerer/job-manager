import type { PendingMailResponse } from '../types';

// The sender name without platform words, or else the mail domain. The word
// boundaries know letters such as ü, which `\b` does not.
export function guessCompany(mail: PendingMailResponse): string {
  const name = mail.fromName
    ?.replace(/(?<![\p{L}\p{N}])(via|über)(?![\p{L}\p{N}]).*$/iu, '')
    .replace(
      /(?<![\p{L}\p{N}])(recruiting|team|hr|talent|jobs?|karriere|careers?)(?![\p{L}\p{N}])/giu,
      '',
    )
    .trim();
  if (name && name.length > 1 && !name.includes('@')) return name;
  const domain = mail.from?.split('@')[1]?.split('.').slice(-2, -1)[0];
  return domain ? domain.charAt(0).toUpperCase() + domain.slice(1) : '';
}
