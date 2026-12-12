import { createHash } from "node:crypto";

export const HASH_ALGORITHMS = ["md5", "sha1", "sha256", "sha512"] as const;

export type HashAlgorithm = (typeof HASH_ALGORITHMS)[number];

/** Hash `text` with `algorithm` and return the lowercase hex digest. */
export function hashText(text: string, algorithm: HashAlgorithm): string {
  return createHash(algorithm).update(text, "utf8").digest("hex");
}
