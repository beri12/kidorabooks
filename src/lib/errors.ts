/** An expected failure whose `code` is a key of the `errors` dictionary. */
export class AppError extends Error {
  constructor(public code: string) {
    super(code);
  }
}
