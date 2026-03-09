const BUTTON_ID = "zotero-one-dual-page-btn";

export class ReaderToolbar {
  private static _interval: ReturnType<typeof setInterval> | null = null;

  static initialize() {
    this._interval = setInterval(() => this.injectAll(), 2000);
    setTimeout(() => this.injectAll(), 800);
    ztoolkit.log("ReaderToolbar: initialized");
  }

  static cleanup() {
    if (this._interval) {
      clearInterval(this._interval);
      this._interval = null;
    }
  }

  static onReaderTabSelect() {
    setTimeout(() => this.injectAll(), 400);
  }

  private static injectAll() {
    try {
      const readers = (Zotero as any).Reader?._readers;
      if (!readers?.length) return;
      for (const reader of readers) {
        this.tryInject(reader);
      }
    } catch {
      // silent
    }
  }

  private static getReaderDoc(reader: any): Document | null {
    try {
      if (reader._iframeWindow?.document) {
        return reader._iframeWindow.document;
      }
      if (reader._iframe?.contentDocument) {
        return reader._iframe.contentDocument;
      }
    } catch {
      // cross-compartment
    }
    return null;
  }

  private static tryInject(reader: any) {
    const doc = this.getReaderDoc(reader);
    if (!doc) return;

    if (doc.getElementById(BUTTON_ID)) return;

    const endSection = doc.querySelector(".toolbar .end");
    if (!endSection) return;

    const btn = doc.createElement("button");
    btn.id = BUTTON_ID;
    btn.className = "toolbar-button";
    btn.title = "切换多页/单页视图（多页模式下缩小可显示更多列）";
    btn.tabIndex = -1;
    btn.textContent = this.isMultiPage(reader) ? "单页" : "多页";
    btn.setAttribute(
      "style",
      "font-size:12px; padding:0 6px; min-width:auto; font-family:system-ui,sans-serif;",
    );

    btn.addEventListener("click", () => {
      this.toggleMultiPage(reader);
      btn.textContent = this.isMultiPage(reader) ? "单页" : "多页";
    });

    endSection.insertBefore(btn, endSection.firstChild);
    ztoolkit.log("ReaderToolbar: button injected into .toolbar .end");
  }

  private static isMultiPage(reader: any): boolean {
    try {
      const scrollMode =
        reader._internalReader?.scrollMode ?? (reader as any).scrollMode;
      return scrollMode === 2;
    } catch {
      return false;
    }
  }

  private static toggleMultiPage(reader: any) {
    try {
      const active = this.isMultiPage(reader);
      if (active) {
        // Back to normal vertical scrolling, no spreads
        (reader as any).scrollMode = 0;
        (reader as any).spreadMode = 0;
        ztoolkit.log("ReaderToolbar: switched to single-page vertical");
      } else {
        // Wrapped scrolling: pages flow in rows, zoom out = more columns
        (reader as any).scrollMode = 2;
        (reader as any).spreadMode = 0;
        ztoolkit.log("ReaderToolbar: switched to multi-page wrapped");
      }
    } catch (e) {
      ztoolkit.log("ReaderToolbar: toggle error", e);
    }
  }
}
