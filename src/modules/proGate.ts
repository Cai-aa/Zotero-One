import { getPref } from "../utils/prefs";

export class ProGate {
  static isProUser(): boolean {
    const key = (getPref("proLicenseKey") as string) || "";
    return key === "__PRO_PLACEHOLDER__" || key.length > 0;
  }

  static requirePro(): boolean {
    if (this.isProUser()) return true;
    const win = Zotero.getMainWindow();
    if (win) {
      new ztoolkit.ProgressWindow("Zotero One Pro")
        .createLine({ text: "此功能需要 Pro 授权", type: "fail" })
        .show();
    }
    return false;
  }
}
