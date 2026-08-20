import { QuickPreview } from "./quickPreview";

export class ImageExtractor {
  static async findPDFAttachment(
    item: Zotero.Item,
  ): Promise<Zotero.Item | null> {
    if (item.isPDFAttachment()) return item;
    if (item.isRegularItem()) {
      const ids = item.getAttachments();
      for (const id of ids) {
        const att = await Zotero.Items.getAsync(id);
        if (att?.isPDFAttachment()) return att;
      }
    }
    return null;
  }

  /**
   * Find an existing "Image Canvas" attachment under the parent item.
   */
  static async findExistingCanvasAttachment(
    parentItem: Zotero.Item,
  ): Promise<Zotero.Item | null> {
    const ids = parentItem.getAttachments();
    for (const id of ids) {
      const att = await Zotero.Items.getAsync(id);
      if (!att) continue;
      const note = att.getNote?.() || "";
      if (note.includes("zotero-one-image-canvas")) return att;
    }
    return null;
  }

  /**
   * Create a storage attachment for image canvas data.
   * Returns the directory path.
   */
  static async createCanvasAttachment(
    parentItem: Zotero.Item,
  ): Promise<{ item: Zotero.Item; dir: string } | null> {
    try {
      const existing = await this.findExistingCanvasAttachment(parentItem);
      if (existing) {
        const dir = await existing.getFilePathAsync();
        if (dir) {
          const storageDir = dir.replace(/[/\\][^/\\]+$/, "");
          return { item: existing, dir: storageDir };
        }
      }

      const tmpDir = Zotero.getTempDirectory().path;
      const placeholderPath = (Zotero.File as any).pathToFile(
        tmpDir + "/canvas.json",
      );
      await IOUtils.writeUTF8(tmpDir + "/canvas.json", "{}");

      const attachmentItem = await Zotero.Attachments.importFromFile({
        file: placeholderPath,
        parentItemID: parentItem.id,
        title: "图片画布数据",
        contentType: "application/json",
      });

      attachmentItem.setNote(
        '<p>zotero-one-image-canvas</p><p>此条目包含图片画布编辑器的数据，请勿手动修改。</p>',
      );
      await attachmentItem.saveTx();

      const filePath = await attachmentItem.getFilePathAsync();
      if (!filePath) return null;
      const storageDir = filePath.replace(/[/\\][^/\\]+$/, "");

      return { item: attachmentItem, dir: storageDir };
    } catch (e) {
      ztoolkit.log("ImageExtractor: createCanvasAttachment error:", e);
      return null;
    }
  }

  static async openImageCanvas(pdfAttachment: Zotero.Item) {
    const filePath =
      await QuickPreview.resolvePDFAttachmentPathPublic(pdfAttachment);
    if (!filePath) {
      ztoolkit.log("ImageExtractor: could not resolve PDF path");
      return;
    }

    const parentItem = pdfAttachment.parentItem || pdfAttachment;
    const title =
      (parentItem.getField("title") as string) || "Image Canvas";
    const shortTitle =
      title.length > 30 ? title.substring(0, 30) + "…" : title;

    const result = await this.createCanvasAttachment(
      parentItem.isRegularItem() ? parentItem : pdfAttachment,
    );

    let viewerURL =
      `chrome://${addon.data.config.addonRef}/content/imageCanvas.html` +
      `?pdfPath=${encodeURIComponent(filePath)}` +
      `&itemID=${pdfAttachment.id}`;

    if (result) {
      viewerURL += `&canvasDir=${encodeURIComponent(result.dir)}`;
      viewerURL += `&canvasItemID=${result.item.id}`;
    }

    this.openCanvasTab(viewerURL, shortTitle);
  }

  /**
   * Open an existing canvas from its attachment.
   */
  static async openExistingCanvas(canvasAttachment: Zotero.Item) {
    const filePath = await canvasAttachment.getFilePathAsync();
    if (!filePath) return;
    const storageDir = filePath.replace(/[/\\][^/\\]+$/, "");

    const parentItem = canvasAttachment.parentItem || canvasAttachment;
    const title =
      (parentItem.getField("title") as string) || "Image Canvas";
    const shortTitle =
      title.length > 30 ? title.substring(0, 30) + "…" : title;

    const viewerURL =
      `chrome://${addon.data.config.addonRef}/content/imageCanvas.html` +
      `?canvasDir=${encodeURIComponent(storageDir)}` +
      `&canvasItemID=${canvasAttachment.id}`;

    this.openCanvasTab(viewerURL, shortTitle);
  }

  private static openCanvasTab(viewerURL: string, shortTitle: string) {
    const win = Zotero.getMainWindow();
    if (!win) return;

    (win as any).openDialog(
      viewerURL,
      "_blank",
      "chrome,centerscreen,width=1200,height=800,resizable=yes",
      { title: shortTitle },
    );
    ztoolkit.log("ImageExtractor: canvas opened in window");
  }
}
