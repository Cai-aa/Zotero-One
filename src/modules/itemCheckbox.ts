import { getString } from "../utils/locale";

export class ItemCheckboxFactory {
  private static checkedItems = new Set<number>();
  private static columnRegistered = false;
  private static clickHandlerAttached = false;

  static async registerCheckboxColumn() {
    try {
      ztoolkit.log("Registering item checkbox column...");

      if (this.columnRegistered || this.isColumnRegistered()) {
        ztoolkit.log("Item checkbox column already exists, skipping");
        this.ensureClickHandler();
        return;
      }

      const self = this;

      await Zotero.ItemTreeManager.registerColumns([
        {
          dataKey: "itemCheckbox",
          label: getString("column-checkbox-label"),
          pluginID: addon.data.config.addonID,
          dataProvider: (item: Zotero.Item, _dataKey: string): string => {
            if (!item || item.isNote() || item.isAttachment()) return "";
            const checked = self.checkedItems.has(item.id) ? "1" : "0";
            return `${checked}:${item.id}`;
          },
          renderCell: (
            index: number,
            data: string,
            column: any,
            _isFirstColumn: boolean,
            doc: Document,
          ) => {
            const cell = doc.createElement("span");
            cell.className = `cell ${column.className}`;
            cell.style.display = "flex";
            cell.style.alignItems = "center";
            cell.style.justifyContent = "center";
            cell.style.cursor = "pointer";
            cell.style.userSelect = "none";

            if (!data || !data.includes(":")) return cell;

            const [checkedStr, itemIdStr] = data.split(":");
            const checked = checkedStr === "1";

            cell.setAttribute("data-checkbox-item-id", itemIdStr);

            const box = doc.createElement("span");
            box.className = "zo-checkbox";
            box.style.cssText = `
              display: inline-flex;
              align-items: center;
              justify-content: center;
              width: 16px;
              height: 16px;
              border-radius: 3px;
              border: 1.5px solid ${checked ? "#2563eb" : "#999"};
              background: ${checked ? "#2563eb" : "transparent"};
              transition: all 0.15s;
              font-size: 12px;
              line-height: 1;
              color: #fff;
            `;
            box.textContent = checked ? "✓" : "";

            cell.appendChild(box);
            return cell;
          },
          width: "36",
        },
      ]);

      this.columnRegistered = true;
      ztoolkit.log("Item checkbox column registered successfully");

      this.ensureClickHandler();
    } catch (error) {
      ztoolkit.log("Error registering checkbox column:", error);
    }
  }

  private static ensureClickHandler() {
    if (this.clickHandlerAttached) return;
    this.attachClickHandler();
  }

  private static attachClickHandler() {
    try {
      const win = Zotero.getMainWindow();
      if (!win || !win.document) {
        setTimeout(() => this.attachClickHandler(), 500);
        return;
      }

      const self = this;

      win.document.addEventListener(
        "mousedown",
        (event: Event) => {
          const me = event as MouseEvent;
          if (me.button !== 0) return;

          const target = me.target as HTMLElement | null;
          if (!target) return;

          let itemId: number | null = null;

          // Primary path: click directly hits our rendered checkbox cell.
          const cell =
            target.closest?.("[data-checkbox-item-id]") ??
            (target.getAttribute?.("data-checkbox-item-id") ? target : null);
          if (cell) {
            const itemIdStr = (cell as HTMLElement).getAttribute(
              "data-checkbox-item-id",
            );
            if (itemIdStr) {
              const parsed = parseInt(itemIdStr, 10);
              if (!isNaN(parsed)) {
                itemId = parsed;
              }
            }
          }

          // Fallback path: detect checkbox column by mouse position.
          if (itemId === null) {
            const pane = Zotero.getActiveZoteroPane();
            const itemsView = pane?.itemsView as any;
            const tree = itemsView?.tree;
            const hit = tree?.getCellAt?.(me.clientX, me.clientY);
            const row = hit?.row;
            const col = hit?.col;
            const isCheckboxColumn =
              !!col &&
              (col.id === "zotero-items-column-itemCheckbox" ||
                col.dataKey === "itemCheckbox" ||
                col.element?.getAttribute?.("data-key") === "itemCheckbox");

            if (
              isCheckboxColumn &&
              typeof row === "number" &&
              row >= 0 &&
              typeof itemsView?.getRow === "function"
            ) {
              const rowData = itemsView.getRow(row) as any;
              if (rowData?.ref?.isRegularItem?.()) {
                itemId = rowData.ref.id;
              }
            }
          }

          if (itemId === null) return;

          const item = Zotero.Items.get(itemId);
          if (!item || !item.isRegularItem()) return;

          self.toggleItem(itemId);

          // Intercept early to avoid native selection behavior swallowing first click.
          me.stopPropagation();
          me.preventDefault();
        },
        true, // capture phase to intercept before Zotero's handlers
      );

      this.clickHandlerAttached = true;
      ztoolkit.log("Checkbox mousedown handler attached (capture phase)");
    } catch (error) {
      ztoolkit.log("Error attaching checkbox click handler:", error);
    }
  }

  static toggleItem(itemId: number) {
    if (this.checkedItems.has(itemId)) {
      this.checkedItems.delete(itemId);
    } else {
      this.checkedItems.add(itemId);
    }
    this.refreshItemTree();
  }

  static getCheckedItems(): Zotero.Item[] {
    return Array.from(this.checkedItems)
      .map((id) => Zotero.Items.get(id))
      .filter((item): item is Zotero.Item => !!item);
  }

  static getCheckedItemIds(): number[] {
    return Array.from(this.checkedItems);
  }

  static getCheckedCount(): number {
    return this.checkedItems.size;
  }

  static isChecked(itemId: number): boolean {
    return this.checkedItems.has(itemId);
  }

  static checkAll() {
    const pane = Zotero.getActiveZoteroPane();
    if (!pane || !pane.itemsView) return;

    try {
      const itemsView = pane.itemsView as any;
      const rowCount = itemsView.rowCount;
      for (let i = 0; i < rowCount; i++) {
        const row = itemsView.getRow(i) as any;
        if (row?.ref?.isRegularItem()) {
          this.checkedItems.add(row.ref.id);
        }
      }
      this.refreshItemTree();
    } catch (error) {
      ztoolkit.log("Error checking all items:", error);
    }
  }

  static uncheckAll() {
    this.checkedItems.clear();
    this.refreshItemTree();
  }

  static registerContextMenu() {
    ztoolkit.Menu.register("item", {
      tag: "menuseparator",
    });

    ztoolkit.Menu.register("item", {
      tag: "menuitem",
      id: "zotero-one-check-selected",
      label: getString("menuitem-check-selected"),
      commandListener: () => {
        const pane = Zotero.getActiveZoteroPane();
        if (!pane) return;
        const items = pane.getSelectedItems();
        for (const item of items) {
          if (item.isRegularItem()) {
            this.checkedItems.add(item.id);
          }
        }
        this.refreshItemTree();
      },
    });

    ztoolkit.Menu.register("item", {
      tag: "menuitem",
      id: "zotero-one-uncheck-selected",
      label: getString("menuitem-uncheck-selected"),
      commandListener: () => {
        const pane = Zotero.getActiveZoteroPane();
        if (!pane) return;
        const items = pane.getSelectedItems();
        for (const item of items) {
          this.checkedItems.delete(item.id);
        }
        this.refreshItemTree();
      },
    });

    ztoolkit.Menu.register("item", {
      tag: "menuitem",
      id: "zotero-one-check-all",
      label: getString("menuitem-check-all"),
      commandListener: () => this.checkAll(),
    });

    ztoolkit.Menu.register("item", {
      tag: "menuitem",
      id: "zotero-one-uncheck-all",
      label: getString("menuitem-uncheck-all"),
      commandListener: () => this.uncheckAll(),
    });
  }

  private static isColumnRegistered(): boolean {
    try {
      const pane = Zotero.getActiveZoteroPane();
      const itemsView = pane?.itemsView as any;
      if (!itemsView?.tree?.columns) return false;

      const tree = itemsView.tree;
      for (let i = 0; i < tree.columns.length; i++) {
        const column = tree.columns.getColumnAt(i);
        if (
          column &&
          (column.id === "zotero-items-column-itemCheckbox" ||
            column.element?.getAttribute("data-key") === "itemCheckbox")
        ) {
          return true;
        }
      }
      return false;
    } catch {
      return false;
    }
  }

  private static refreshItemTree() {
    try {
      const pane = Zotero.getActiveZoteroPane();
      if (!pane) return;

      const itemsView = pane.itemsView as any;
      if (!itemsView) return;

      if (typeof itemsView.refresh === "function") {
        itemsView.refresh();
      } else if (itemsView.tree?.invalidate) {
        itemsView.tree.invalidate();
      }
    } catch (error) {
      ztoolkit.log("Error refreshing item tree:", error);
    }
  }
}
