import { config } from "../../package.json";
import { getString } from "../utils/locale";
import { getPref, setPref } from "../utils/prefs";

export async function registerPrefsScripts(_window: Window) {
  // This function is called when the prefs window is opened
  // See addon/content/preferences.xhtml onpaneload
  if (!addon.data.prefs) {
    addon.data.prefs = {
      window: _window,
      columns: [
        {
          dataKey: "title",
          label: getString("prefs-table-title"),
          fixedWidth: true,
          width: 100,
        },
        {
          dataKey: "detail",
          label: getString("prefs-table-detail"),
        },
      ],
      rows: [
        {
          title: "Orange",
          detail: "It's juicy",
        },
        {
          title: "Banana",
          detail: "It's sweet",
        },
        {
          title: "Apple",
          detail: "I mean the fruit APPLE",
        },
      ],
    };
  } else {
    addon.data.prefs.window = _window;
  }
  updatePrefsUI();
  bindPrefEvents();
}

async function updatePrefsUI() {
  // You can initialize some UI elements on prefs window
  // with addon.data.prefs.window.document
  // Or bind some events to the elements
  const renderLock = ztoolkit.getGlobal("Zotero").Promise.defer();
  if (addon.data.prefs?.window == undefined) return;
  const tableHelper = new ztoolkit.VirtualizedTable(addon.data.prefs?.window)
    .setContainerId(`${config.addonRef}-table-container`)
    .setProp({
      id: `${config.addonRef}-prefs-table`,
      // Do not use setLocale, as it modifies the Zotero.Intl.strings
      // Set locales directly to columns
      columns: addon.data.prefs?.columns,
      showHeader: true,
      multiSelect: true,
      staticColumns: true,
      disableFontSizeScaling: true,
    })
    .setProp("getRowCount", () => addon.data.prefs?.rows.length || 0)
    .setProp(
      "getRowData",
      (index) =>
        addon.data.prefs?.rows[index] || {
          title: "no data",
          detail: "no data",
        },
    )
    // Show a progress window when selection changes
    .setProp("onSelectionChange", (selection) => {
      new ztoolkit.ProgressWindow(config.addonName)
        .createLine({
          text: `Selected line: ${addon.data.prefs?.rows
            .filter((v, i) => selection.isSelected(i))
            .map((row) => row.title)
            .join(",")}`,
          progress: 100,
        })
        .show();
    })
    // When pressing delete, delete selected line and refresh table.
    // Returning false to prevent default event.
    .setProp("onKeyDown", (event: KeyboardEvent) => {
      if (event.key == "Delete" || (Zotero.isMac && event.key == "Backspace")) {
        addon.data.prefs!.rows =
          addon.data.prefs?.rows.filter(
            (v, i) => !tableHelper.treeInstance.selection.isSelected(i),
          ) || [];
        tableHelper.render();
        return false;
      }
      return true;
    })
    // For find-as-you-type
    .setProp(
      "getRowString",
      (index) => addon.data.prefs?.rows[index].title || "",
    )
    // Render the table.
    .render(-1, () => {
      renderLock.resolve();
    });
  await renderLock.promise;
  ztoolkit.log("Preference table rendered!");
}

function bindPrefEvents() {
  const doc = addon.data.prefs!.window.document;
  if (!doc) return;

  doc
    .querySelector(`#zotero-prefpane-${config.addonRef}-enable`)
    ?.addEventListener("command", (e: Event) => {
      ztoolkit.log(e);
      addon.data.prefs!.window.alert(
        `Successfully changed to ${(e.target as XUL.Checkbox).checked}!`,
      );
    });

  doc
    .querySelector(`#zotero-prefpane-${config.addonRef}-input`)
    ?.addEventListener("change", (e: Event) => {
      ztoolkit.log(e);
      addon.data.prefs!.window.alert(
        `Successfully changed to ${(e.target as HTMLInputElement).value}!`,
      );
    });

  const folderInput = doc.querySelector(
    `#zotero-prefpane-${config.addonRef}-extractFolder`,
  ) as HTMLInputElement | null;

  // Sync input display with current preference value on load
  if (folderInput) {
    const current = getPref("extractDefaultFolder") || "";
    folderInput.value = current;

    folderInput.addEventListener("change", () => {
      setPref("extractDefaultFolder", folderInput.value.trim());
    });
  }

  doc
    .querySelector(`#zotero-prefpane-${config.addonRef}-extractFolderBtn`)
    ?.addEventListener("command", () => {
      pickExtractFolder(folderInput);
    });

  doc
    .querySelector(`#zotero-prefpane-${config.addonRef}-extractFolderClearBtn`)
    ?.addEventListener("command", () => {
      if (folderInput) {
        folderInput.value = "";
      }
      setPref("extractDefaultFolder", "");
    });
}

function pickExtractFolder(folderInput: HTMLInputElement | null) {
  try {
    const win = addon.data.prefs?.window;
    if (!win) return;

    const Cc = (ztoolkit.getGlobal("Components") as any).classes;
    const Ci = (ztoolkit.getGlobal("Components") as any).interfaces;

    const fp = Cc["@mozilla.org/filepicker;1"].createInstance(
      Ci.nsIFilePicker,
    );
    fp.init(
      (win as any).browsingContext ?? win,
      "选择默认提取文件夹",
      Ci.nsIFilePicker.modeGetFolder,
    );

    fp.open((rv: number) => {
      if (rv === Ci.nsIFilePicker.returnOK && fp.file) {
        const path = fp.file.path;
        if (folderInput) {
          folderInput.value = path;
          folderInput.dispatchEvent(new Event("change", { bubbles: true }));
        }
        setPref("extractDefaultFolder", path);
      }
    });
  } catch (e) {
    ztoolkit.log("pickExtractFolder error:", e);
    addon.data.prefs?.window.alert?.(`选择文件夹失败: ${e}`);
  }
}
