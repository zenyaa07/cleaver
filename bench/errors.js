// kind: no_key | auth | daily_limit | unavailable
export class ApiError extends Error {
  constructor(kind, message, tokensSoFar = 0) {
    super(message);
    this.name = 'ApiError';
    this.kind = kind;
    this.tokensSoFar = tokensSoFar;
  }
}
