type DocumentRequest = (path: string, body: Record<string, unknown>) => Promise<unknown>;

export async function sendBudgetDocument(request: DocumentRequest, phone: string, filename: string, pdf: ArrayBuffer, caption: string) {
  const result = await request("message/sendMedia", {
    number: phone,
    mediatype: "document",
    mimetype: "application/pdf",
    fileName: filename,
    media: Buffer.from(pdf).toString("base64"),
    caption,
  }) as { key?: { id?: unknown } } | null;
  const id = result?.key?.id;
  return typeof id === "string" && id.trim() ? id : undefined;
}
