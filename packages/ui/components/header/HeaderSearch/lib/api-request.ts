/** A request to the UI's own API that fails loudly: an answer that is not 2xx is an error, with the server's message. */
export class ApiRequest {
  /** Sends the request; resolves with the response when it is 2xx, otherwise rejects with what went wrong. */
  static async send(url: string, init?: RequestInit): Promise<Response> {
    const response = await (init ? fetch(url, init) : fetch(url));

    if (!response.ok) {
      const text = await response.text().catch(() => "");

      const status = `${response.status} ${response.statusText}`.trim();

      throw new Error(text ? `${status}: ${text.slice(0, 200)}` : status);
    }

    return response;
  }
}
