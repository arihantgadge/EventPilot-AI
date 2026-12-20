/** Error with an HTTP status. Lives apart from api.ts so non-Next code (agents, tests) can throw it. */
export class ApiError extends Error {
  constructor(public status: number, message: string, public details?: unknown) {
    super(message);
  }
}
