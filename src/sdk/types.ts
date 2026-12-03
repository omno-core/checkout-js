// message given to cashierSdk
export enum CashierMessageType {
  CLOSE_IFRAME = "CLOSE_IFRAME",
  CASHIER_LOADED = "CASHIER_LOADED",
  LIVE_CHAT_CLICK = 'LIVE_CHAT_CLICK',
  KYC_REQUIRED_FIELD_ERRORS = 'KYC_REQUIRED_FIELD_ERRORS',
  KYC_REQUIRED_LEVEL_ERRORS = 'KYC_REQUIRED_LEVEL_ERRORS',

  PAYMENT_SUCCESS = "PAYMENT_SUCCESS",
  PAYMENT_FAILED = "PAYMENT_FAILED",
  PAYMENT_PENDING = "PAYMENT_PENDING",
  PAYMENT_CANCELED = "PAYMENT_CANCELED",

  DECLINED_RETRY_OPTION_AVAILABLE = "DECLINED_RETRY_OPTION_AVAILABLE",
  RETRY_REQUESTED = "RETRY_REQUESTED",

  MOBILE_OVERLAY_CLICKED = "MOBILE_OVERLAY_CLICKED",

  CUSTOM_REJECT_ACKNOWLEDGED = "CUSTOM_REJECT_ACKNOWLEDGED",

  FIELD_READY = "FIELD_READY",
  FIELD_VALIDITY_CHANGE = "FIELD_VALIDITY_CHANGE",
  FIELD_FOCUS = "FIELD_FOCUS",
  FIELD_BLUR = "FIELD_BLUR",
}

// message emitted by cashierSdk
export enum CashierEmitEvent {
  IFRAME_OPENED = "iframeOpened",
  IFRAME_CLOSED = "iframeClosed",
  IFRAME_DESTROYED = "iframeDestroyed",
  IFRAME_OPEN_REQUESTED = "iframeOpenRequested",
  IFRAME_CLOSE_REQUESTED = "iframeCloseRequested",
  CASHIER_LOADED = "cashierLoaded",
  LIVE_CHAT_CLICKED = "liveChatClicked",
  OVERLAY_CLICKED = "overlayClicked",

  PAYMENT_SUCCESS = "paymentSuccess",
  PAYMENT_FAILED = "paymentFailed",
  PAYMENT_PENDING = "paymentPending",
  PAYMENT_CANCELED = "paymentCanceled",

  DECLINED_RETRY_OPTION_AVAILABLE = "declinedRetryOptionAvailable",
  RETRY_REQUESTED = "retryRequested",

  KYC_REQUIRED_FIELD_ERRORS = 'kycRequiredFieldErrors',
  KYC_REQUIRED_LEVEL_ERRORS = 'kycRequiredLevelErrors',
  ANALYTICS_EVENT = "ANALYTICS_EVENT",

  CUSTOM_REJECT_ACKNOWLEDGED = "customRejectAcknowledged",

  FIELD_VALIDITY_CHANGE = "fieldValidityChange",
  FIELD_FOCUS = "fieldFocus",
  FIELD_BLUR = "fieldBlur",

  UNKNOWN = "unknown",
}

// types of what each emitted event returns
export type CashierEventMap = {
  [CashierEmitEvent.IFRAME_OPENED]: { sessionId: string };
  [CashierEmitEvent.IFRAME_CLOSED]: void;
  [CashierEmitEvent.IFRAME_DESTROYED]: void;
  [CashierEmitEvent.IFRAME_OPEN_REQUESTED]: void;
  [CashierEmitEvent.IFRAME_CLOSE_REQUESTED]: void;
  [CashierEmitEvent.CASHIER_LOADED]: void;
  [CashierEmitEvent.LIVE_CHAT_CLICKED]: void;
  [CashierEmitEvent.OVERLAY_CLICKED]: void;

  [CashierEmitEvent.PAYMENT_SUCCESS]: PaymentEmitEventData;
  [CashierEmitEvent.PAYMENT_FAILED]: PaymentEmitEventData;
  [CashierEmitEvent.PAYMENT_PENDING]: PaymentEmitEventData;
  [CashierEmitEvent.PAYMENT_CANCELED]: PaymentEmitEventData;

  [CashierEmitEvent.DECLINED_RETRY_OPTION_AVAILABLE]: RetryEmitEventData;
  [CashierEmitEvent.RETRY_REQUESTED]: RetryEmitEventData;

  [CashierEmitEvent.KYC_REQUIRED_FIELD_ERRORS]: KYCRequiredFieldErrorsData[];
  [CashierEmitEvent.KYC_REQUIRED_LEVEL_ERRORS]: KYCRequiredLevelErrorsData[];
  [CashierEmitEvent.ANALYTICS_EVENT]: PaymentEmitEventData;
  [CashierEmitEvent.CUSTOM_REJECT_ACKNOWLEDGED]: CustomRejectAcknowledgedData;

  [CashierEmitEvent.FIELD_VALIDITY_CHANGE]: FieldValidityData;
  [CashierEmitEvent.FIELD_FOCUS]: FieldFocusData;
  [CashierEmitEvent.FIELD_BLUR]: FieldFocusData;

  [CashierEmitEvent.UNKNOWN]: { type: string; data: any };
};

export type PaymentEmitEventData = {
  transactionId: string,
  status: string,
  currency: string,
  orderId?: string,
  amount?: number,
  merchantTransactionId?: string,
  timestamp?: string
}

export type RetryType = "standard" | "lowerAmount";

/**
 * Payload of the declined-retry events. For retryType "lowerAmount"
 * (insufficient-funds declines), `transactionId` is the original declined
 * transaction, `amount` on declinedRetryOptionAvailable is the original amount
 * and on retryRequested the customer's chosen lower amount.
 */
export type RetryEmitEventData = PaymentEmitEventData & {
  retryType?: RetryType,
}

export type KYCRequiredFieldErrorsData = {
  fieldName: string,
  issue: 'MISSING' | 'INVALID',
  errorMessage: string
}

export type KYCRequiredLevelErrorsData = {
  level: string,
  description: string,
}

export type CustomRejectAcknowledgedData = {
  messageName: string,
}

// cashierSdk to iframe message
export enum CashierParentMessageType {
  SET_DEVICE = "SET_DEVICE",
  SET_OPENED_IN = "SET_OPENED_IN",
  SET_PARENT_URL = "SET_PARENT_URL",
  SET_LANGUAGE = "SET_LANGUAGE",

  SET_FIELD_STYLE = "SET_FIELD_STYLE",
  SUBMIT = "SUBMIT",
}

export enum MerchantMessageType {
  SET_LANGUAGE = "SET_LANGUAGE",
}

// cashierSdk Properties
export interface CashierProperties {
  device?: DeviceType;
  styles?: CashierStyles;
  returnUrlAfterRedirection?: string;
  baseUrl?: string;
}

export interface ResolvedCashierProperties {
  device: DeviceType;
  styles: CashierStyles;
}

export enum DeviceType {
  DESKTOP = 'DESKTOP',
  MOBILE = 'MOBILE',
  AUTO = 'AUTO'
}

export enum PaymentAction {
  DEPOSIT = 'DEPOSIT',
  WITHDRAW = 'WITHDRAW',
}

// styles
export interface ModalStyles {
  backgroundColor?: string;
  width?: string;
  height?: string;
  borderRadius?: string;
  zIndex?: number;
}

export interface MobileStyles {
  backgroundColor?: string;
  zIndex?: number;
  height?: 'full' | 'auto' | (string & {});
}

export interface CashierStyles {
  modal?: ModalStyles;
  mobile?: MobileStyles;
}

// event properties
export type openCashierParameters = {
  sessionId: string;
  containerId?: string;
  paymentAction?: PaymentAction | undefined;
  layout?: 'single';
  token?: string;
}

export type HpfFieldName = 'cardNumber' | 'expiry' | 'cvv' | 'cardholder';

export interface HpfFieldConfig {
  containerId: string;
}

export interface HpfBaseStyle {
  color?: string;
  fontFamily?: string;
  fontSize?: string;
  fontWeight?: string;
  lineHeight?: string;
  letterSpacing?: string;
  textAlign?: string;
  '::placeholder'?: { color?: string };
}

export interface HpfStyles {
  base?: HpfBaseStyle;
  invalid?: { color?: string };
  placeholder?: Partial<Record<HpfFieldName, string>>;
}

export interface mountFieldsParameters {
  sessionId: string;
  fields: Partial<Record<HpfFieldName, HpfFieldConfig>>;
  styles?: HpfStyles;
}

export interface HpfSubmitOptions {
  saveCard?: boolean;
  amount?: number | string;
}

export interface HpfHandle {
  submit: (options?: HpfSubmitOptions) => void;
  destroy: () => void;
}

export type FieldValidityData = {
  field: HpfFieldName;
  valid: boolean;
  error?: string;
};

export type FieldFocusData = {
  field: HpfFieldName;
};
