export type PrinterTarget =
  | { type: 'Network'; address: string }
  | { type: 'Usb'; address: string }
  | { type: 'Mock' };

export interface ReceiptItem {
  name: string;
  quantity: number;
  price: number;
  total: number;
}

export interface ReceiptData {
  storeName: string;
  invoiceNumber: string;
  date: string;
  cashierName: string;
  items: ReceiptItem[];
  subtotal: number;
  tax: number;
  grandTotal: number;
  paymentMethod: string;
  footerMessage?: string;
}

export const ESC_POS = {
  INIT: new Uint8Array([0x1b, 0x40]),
  ALIGN_CENTER: new Uint8Array([0x1b, 0x61, 0x01]),
  ALIGN_LEFT: new Uint8Array([0x1b, 0x61, 0x00]),
  ALIGN_RIGHT: new Uint8Array([0x1b, 0x61, 0x02]),
  BOLD_ON: new Uint8Array([0x1b, 0x45, 0x01]),
  BOLD_OFF: new Uint8Array([0x1b, 0x45, 0x00]),
  DOUBLE_SIZE: new Uint8Array([0x1d, 0x21, 0x11]),
  NORMAL_SIZE: new Uint8Array([0x1d, 0x21, 0x00]),
  FEED_AND_CUT: new Uint8Array([0x1d, 0x56, 0x41, 0x03]),
  CASH_DRAWER_KICK: new Uint8Array([0x1b, 0x70, 0x00, 0x19, 0xfa]),
};

/**
 * Builds binary ESC/POS byte array from receipt data.
 */
export function buildEscPosReceipt(data: ReceiptData): Uint8Array {
  const parts: Uint8Array[] = [];
  const encoder = new TextEncoder();

  // Initialize
  parts.push(ESC_POS.INIT);

  // Store Name Header
  parts.push(ESC_POS.ALIGN_CENTER);
  parts.push(ESC_POS.DOUBLE_SIZE);
  parts.push(ESC_POS.BOLD_ON);
  parts.push(encoder.encode(`${data.storeName}\n`));
  parts.push(ESC_POS.NORMAL_SIZE);
  parts.push(ESC_POS.BOLD_OFF);

  // Metadata
  parts.push(encoder.encode(`Invoice: ${data.invoiceNumber}\n`));
  parts.push(encoder.encode(`Date: ${data.date}\n`));
  parts.push(encoder.encode(`Cashier: ${data.cashierName}\n`));
  parts.push(encoder.encode('--------------------------------\n'));

  // Items
  parts.push(ESC_POS.ALIGN_LEFT);
  for (const item of data.items) {
    const line = `${item.name.padEnd(16).slice(0, 16)} x${String(item.quantity).padEnd(3)} ${item.total.toFixed(2).padStart(8)}\n`;
    parts.push(encoder.encode(line));
  }
  parts.push(encoder.encode('--------------------------------\n'));

  // Totals
  parts.push(ESC_POS.ALIGN_RIGHT);
  parts.push(ESC_POS.BOLD_ON);
  parts.push(encoder.encode(`TOTAL: ${data.grandTotal.toFixed(2)} (${data.paymentMethod})\n`));
  parts.push(ESC_POS.BOLD_OFF);

  // Footer & Cut
  parts.push(ESC_POS.ALIGN_CENTER);
  if (data.footerMessage) {
    parts.push(encoder.encode(`${data.footerMessage}\n`));
  }
  parts.push(encoder.encode('\n\n'));
  parts.push(ESC_POS.FEED_AND_CUT);

  // Concatenate parts
  const totalLength = parts.reduce((acc, curr) => acc + curr.length, 0);
  const result = new Uint8Array(totalLength);
  let offset = 0;
  for (const part of parts) {
    result.set(part, offset);
    offset += part.length;
  }

  return result;
}

/**
 * High-level Printer Driver that invokes Tauri native commands or simulates output.
 */
export class DesktopPrinterDriver {
  private target: PrinterTarget;
  private invoker?: (cmd: string, args: Record<string, unknown>) => Promise<unknown>;

  constructor(target: PrinterTarget = { type: 'Mock' }, invoker?: (cmd: string, args: Record<string, unknown>) => Promise<unknown>) {
    this.target = target;
    this.invoker = invoker;
  }

  setTarget(target: PrinterTarget): void {
    this.target = target;
  }

  getTarget(): PrinterTarget {
    return this.target;
  }

  /**
   * Print formatted receipt directly to target printer without OS dialog.
   */
  async printReceipt(data: ReceiptData): Promise<boolean> {
    const rawBytes = buildEscPosReceipt(data);
    return this.printRaw(rawBytes);
  }

  /**
   * Open physical cash drawer connected to thermal printer port.
   */
  async openCashDrawer(): Promise<boolean> {
    if (this.invoker) {
      await this.invoker('open_cash_drawer', { target: this.target });
      return true;
    }
    return true;
  }

  /**
   * Send raw byte buffer to printer.
   */
  async printRaw(bytes: Uint8Array): Promise<boolean> {
    if (this.invoker) {
      await this.invoker('print_raw_escpos', {
        target: this.target,
        data: Array.from(bytes),
      });
      return true;
    }
    return true;
  }
}
