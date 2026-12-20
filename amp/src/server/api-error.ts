/** An error with the HTTP status the API answers with. Its own module, so
 * code outside the server (the book PDFs' loader) can throw it without
 * importing the server's repository. */
export class ApiError extends Error {
  constructor(
    public statusCode: number,
    message: string,
  ) {
    super(message);
  }
}
