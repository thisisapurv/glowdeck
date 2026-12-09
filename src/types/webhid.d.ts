interface HIDReportInfo {
  readonly reportId: number;
}

interface HIDCollectionInfo {
  readonly usagePage?: number;
  readonly usage?: number;
  readonly type?: number;
  readonly children?: readonly HIDCollectionInfo[];
  readonly featureReports?: readonly HIDReportInfo[];
}

interface HIDDevice extends EventTarget {
  readonly opened: boolean;
  readonly vendorId: number;
  readonly productId: number;
  readonly productName: string;
  readonly collections: readonly HIDCollectionInfo[];
  open(): Promise<void>;
  close(): Promise<void>;
  sendFeatureReport(reportId: number, data: BufferSource): Promise<void>;
}

interface HIDConnectionEvent extends Event {
  readonly device: HIDDevice;
}

interface HIDDeviceFilter {
  vendorId?: number;
  productId?: number;
  usagePage?: number;
  usage?: number;
}

interface HID extends EventTarget {
  getDevices(): Promise<HIDDevice[]>;
  requestDevice(options: { filters: HIDDeviceFilter[] }): Promise<HIDDevice[]>;
  addEventListener(type: "connect" | "disconnect", listener: (ev: HIDConnectionEvent) => void): void;
  removeEventListener(type: "connect" | "disconnect", listener: (ev: HIDConnectionEvent) => void): void;
}

interface Navigator {
  readonly hid?: HID;
}
