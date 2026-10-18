import { GoogleApiClient } from "./http.js";

const GMAIL_API = "https://gmail.googleapis.com/gmail/v1/users/me";

export interface GmailProfile {
  emailAddress: string;
  historyId: string;
}

export interface GmailMessagePart {
  mimeType?: string;
  filename?: string;
  headers?: Array<{ name?: string; value?: string }>;
  body?: { data?: string; size?: number };
  parts?: GmailMessagePart[];
}

export interface GmailMessage {
  id: string;
  threadId?: string;
  historyId?: string;
  internalDate?: string;
  labelIds?: string[];
  snippet?: string;
  payload?: GmailMessagePart;
}

export interface GmailHistoryResponse {
  history?: Array<{
    id: string;
    messagesAdded?: Array<{ message?: Pick<GmailMessage, "id" | "threadId" | "labelIds"> }>;
  }>;
  historyId: string;
  nextPageToken?: string;
}

export class GmailRestClient {
  constructor(private readonly api: GoogleApiClient) {}

  getProfile(): Promise<GmailProfile> {
    return this.api.request("gmail", `${GMAIL_API}/profile`);
  }

  getMessage(messageId: string): Promise<GmailMessage> {
    const url = new URL(`${GMAIL_API}/messages/${encodeURIComponent(messageId)}`);
    url.searchParams.set("format", "full");
    return this.api.request("gmail", url);
  }

  listHistory(startHistoryId: string, pageToken?: string): Promise<GmailHistoryResponse> {
    const url = new URL(`${GMAIL_API}/history`);
    url.searchParams.set("startHistoryId", startHistoryId);
    url.searchParams.set("historyTypes", "messageAdded");
    if (pageToken) url.searchParams.set("pageToken", pageToken);
    return this.api.request("gmail", url);
  }

  watch(topicName: string): Promise<{ historyId: string; expiration: string }> {
    return this.api.request("gmail", `${GMAIL_API}/watch`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        topicName,
        labelIds: ["INBOX"],
        labelFilterBehavior: "include",
      }),
    });
  }

  stopWatch(): Promise<void> {
    return this.api.request("gmail", `${GMAIL_API}/stop`, { method: "POST" });
  }
}
