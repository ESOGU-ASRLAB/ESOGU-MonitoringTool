import { createHash } from 'node:crypto';

export const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');

// Git may translate text line endings on checkout. Binary captures retain
// their original bytes, while approved text is hashed as UTF-8 with LF.
export function evidenceDigest(reference, bytes) {
  return sha256(/\.(md|txt|json|csv)$/i.test(reference)
    ? bytes.toString('utf8').replaceAll('\r\n', '\n') : bytes);
}
