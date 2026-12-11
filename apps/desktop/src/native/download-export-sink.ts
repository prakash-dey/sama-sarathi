import type { ExportDestination, ExportSink } from "./ports";

const JSON_MIME_TYPE = "application/json";

/** Browser build: the facilitator's browser saves the file. Nothing is sent anywhere (Blob + object URL). */
export class DownloadExportSink implements ExportSink {
  async save(fileName: string, json: string): Promise<ExportDestination | null> {
    const url = URL.createObjectURL(new Blob([json], { type: JSON_MIME_TYPE }));
    try {
      const link = document.createElement("a");
      link.href = url;
      link.download = fileName;
      document.body.appendChild(link);
      link.click();
      link.remove();
    } finally {
      URL.revokeObjectURL(url);
    }
    return { kind: "download" };
  }
}
