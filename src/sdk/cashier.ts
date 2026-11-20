import {mountModal} from "../ui/modal";
import {mountMobile} from "../ui/mobile";
import {mountInContainerWithId, mountHiddenIframe} from "../ui/container";
import {EventEmitter} from "../util/event-emitter";
import {
  CashierEmitEvent,
  type CashierEventMap,
  CashierMessageType,
  CashierParentMessageType,
  MerchantMessageType,
  type CashierProperties,
  DeviceType,
  KYCRequiredFieldErrorsData, KYCRequiredLevelErrorsData,
  type CustomRejectAcknowledgedData,
  type openCashierParameters,
  PaymentAction,
  type PaymentEmitEventData,
  type ResolvedCashierProperties,
  type HpfFieldName,
  type HpfStyles,
  type HpfHandle,
  type HpfSubmitOptions,
  type FieldValidityData,
  type FieldFocusData,
  type mountFieldsParameters
} from "./types";
import {CashierError, CashierErrorCode} from "../util/cashier-error";
import {DEFAULT_MOBILE_STYLES, DEFAULT_MODAL_STYLES} from "../ui/data";
import {buildCashierUrl, buildFieldUrl, buildCoordinatorUrl} from "./url";

// const TRACKING_BRIDGE_ID = "omno-tracking-bridge"; // TRACKING_BRIDGE: disabled

export class CashierSDK extends EventEmitter<CashierEventMap> {
  private iframe?: HTMLIFrameElement;
  private container?: HTMLElement;
  private loader?: HTMLElement;
  private isOpenedIn?: "Container" | "Modal";
  private currentPaymentAction?: PaymentAction;
  private currentLayout?: "single";
  private currentSessionId?: string;
  private currentToken?: string;
  private currentLanguage?: string;
  private cashierProperties: ResolvedCashierProperties;
  private readonly boundMessageHandler: (event: MessageEvent) => void;
  private readonly parentUrl: string | undefined = undefined;
  private readonly baseUrl: string;
  private readonly originBaseUrl: string;
  private fieldIframes: Map<HpfFieldName, HTMLIFrameElement> = new Map();
  private coordinatorIframe?: HTMLIFrameElement;
  private hpfStyles?: HpfStyles;
  private hpfSessionId?: string;
  // private trackingBridge?: HTMLIFrameElement; // TRACKING_BRIDGE: disabled
  // private readonly bridgeUrl: string; // TRACKING_BRIDGE: disabled

  constructor(options: CashierProperties) {
    super();
    this.currentPaymentAction = PaymentAction.DEPOSIT;
    this.cashierProperties = {
      device: options.device ?? this.detectDevice(),
      styles: {
        modal: { ...DEFAULT_MODAL_STYLES, ...options.styles?.modal },
        mobile: { ...DEFAULT_MOBILE_STYLES, ...options.styles?.mobile },
      },
    };

    if (options.device && options.device !== DeviceType.AUTO) {
      this.cashierProperties.device = options.device;
    } else {
      this.cashierProperties.device = this.detectDevice();
    }
    this.parentUrl = options.returnUrlAfterRedirection;
    this.originBaseUrl = `${options.baseUrl?.replace(/\/+$/, '')}`;
    this.baseUrl = `${this.originBaseUrl}/payments-v2/cashier`;

    // this.bridgeUrl = `${options.baseUrl?.replace(/\/+$/, '')}/tracking-bridge`; // TRACKING_BRIDGE: disabled

    this.boundMessageHandler = this.setupMessageListener.bind(this);
    window.addEventListener("message", this.boundMessageHandler);
    // this.injectTrackingBridge(); // TRACKING_BRIDGE: disabled
    window.addEventListener("load", () => {
      const params = new URLSearchParams(window.location.search);
      const sessionId = params.get("omCashierSessionIdNo");
      const token = params.get("omCashierToken") ?? undefined;
      if (sessionId) this.open({ sessionId, token });
    });
    window.addEventListener("pageshow", (event: PageTransitionEvent) => {
      if (!event.persisted || !this.isOpen() || !this.iframe) return;
      this.softRefreshIframe();
    });
  }

  private softRefreshIframe(): void {
    if (!this.iframe) return;
    if (this.loader) {
      this.iframe.parentElement?.appendChild(this.loader);
      this.iframe.style.opacity = "0";
    }
    this.iframe.src = this.iframe.src;
  }

  // TRACKING_BRIDGE: disabled — uncomment to re-enable
  // private injectTrackingBridge(): void {
  //   if (document.getElementById(TRACKING_BRIDGE_ID)) {
  //     this.trackingBridge = document.getElementById(TRACKING_BRIDGE_ID) as HTMLIFrameElement;
  //     return;
  //   }
  //   const iframe = document.createElement("iframe");
  //   iframe.id = TRACKING_BRIDGE_ID;
  //   iframe.style.cssText =
  //       "display:none;width:0;height:0;border:none;position:absolute;pointer-events:none;";
  //   iframe.setAttribute("aria-hidden", "true");
  //   iframe.setAttribute("tabindex", "-1");
  //   document.body.appendChild(iframe);
  //   this.trackingBridge = iframe;
  // }

  // private updateTrackingBridgeSession(): void {
  //   if (!this.trackingBridge || !this.currentSessionId) return;
  //   const bridgeUrlWithSession = `${this.bridgeUrl}?sessionId=${encodeURIComponent(this.currentSessionId)}`;
  //   if (this.trackingBridge.src !== bridgeUrlWithSession) {
  //     this.trackingBridge.src = bridgeUrlWithSession;
  //   }
  // }

  // private forwardToTrackingBridge(type: string, data: PaymentEmitEventData): void {
  //   if (!this.trackingBridge?.contentWindow) return;
  //   this.trackingBridge.contentWindow.postMessage({ type, data }, "*");
  // }


  private setupMessageListener(event: MessageEvent): void {
    const { type, data } = event.data ?? {};

    // TRACKING_BRIDGE: disabled
    // if (type === "OMNO_BRIDGE_READY" || type === "OMNO_TRACKING_EVENT") {
    //   this.handleBridgeMessage(type, data);
    //   return;
    // }

    if (type === MerchantMessageType.SET_LANGUAGE) {
      this.currentLanguage = data?.language;
      if (this.iframe?.contentWindow && this.currentLanguage) {
        this.iframe.contentWindow.postMessage(
            { type: CashierParentMessageType.SET_LANGUAGE, data: { language: this.currentLanguage } },
            "*"
        );
      }
      return;
    }

    if (this.handleFieldMessage(event)) return;

    if (!this.iframe?.contentWindow) return;
    // TRACKING_BRIDGE: disabled
    // if (!Object.values(CashierMessageType).includes(type as CashierMessageType)) {
    //   this.handleBridgeMessage(type, data);
    //   return;
    // }

    if (!this.isValidOrigin(event.origin)) {
      throw new CashierError(
          CashierErrorCode.INVALID_ORIGIN,
          "Message from untrusted origin",
          { origin: event.origin }
      );
    }

    switch (type) {
      case CashierMessageType.CLOSE_IFRAME:
        this.emit(CashierEmitEvent.IFRAME_CLOSE_REQUESTED, data);
        this.close();
        break;

      case CashierMessageType.CASHIER_LOADED:
        if (!this.iframe?.contentWindow) {
          return;
        }
        this.iframe.contentWindow.postMessage(
            {
              type: CashierParentMessageType.SET_DEVICE,
              data: { device: this.cashierProperties.device }
            },
            "*"
        );
        this.iframe.contentWindow.postMessage(
            {
              type: CashierParentMessageType.SET_OPENED_IN,
              data: { openedIn: this.isOpenedIn }
            },
            "*"
        );
        if (this.parentUrl) {
          this.iframe.contentWindow.postMessage(
              {
                type: CashierParentMessageType.SET_PARENT_URL,
                data: { parentUrl: this.parentUrl }
              },
              "*"
          );
        }
        if (this.currentLanguage) {
          this.iframe.contentWindow.postMessage(
              {
                type: CashierParentMessageType.SET_LANGUAGE,
                data: { language: this.currentLanguage }
              },
              "*"
          );
        }

        setTimeout(() => {
          if (this.iframe) {
            this.loader?.remove();
            this.iframe.style.opacity = "1";
          }
        }, 10);

        this.emit(CashierEmitEvent.CASHIER_LOADED, data);
        break;

      case CashierMessageType.LIVE_CHAT_CLICK:
        this.emit(CashierEmitEvent.LIVE_CHAT_CLICKED, data);
        break;

      case CashierMessageType.CUSTOM_REJECT_ACKNOWLEDGED:
        this.emit(CashierEmitEvent.CUSTOM_REJECT_ACKNOWLEDGED, data as CustomRejectAcknowledgedData);
        break;

      case CashierMessageType.KYC_REQUIRED_FIELD_ERRORS:
        this.emit(CashierEmitEvent.KYC_REQUIRED_FIELD_ERRORS, data as KYCRequiredFieldErrorsData[]);
        break;

      case CashierMessageType.KYC_REQUIRED_LEVEL_ERRORS:
        this.emit(CashierEmitEvent.KYC_REQUIRED_LEVEL_ERRORS, data as KYCRequiredLevelErrorsData[]);
        break;

      case CashierMessageType.PAYMENT_SUCCESS:
        this.emit(CashierEmitEvent.PAYMENT_SUCCESS, data as PaymentEmitEventData);
        // this.forwardToTrackingBridge("PAYMENT_SUCCESS", data as PaymentEmitEventData); // TRACKING_BRIDGE: disabled
        break;

      case CashierMessageType.PAYMENT_FAILED:
        this.emit(CashierEmitEvent.PAYMENT_FAILED, data as PaymentEmitEventData);
        // this.forwardToTrackingBridge("PAYMENT_FAILED", data as PaymentEmitEventData); // TRACKING_BRIDGE: disabled
        break;

      case CashierMessageType.PAYMENT_PENDING:
        this.emit(CashierEmitEvent.PAYMENT_PENDING, data as PaymentEmitEventData);
        // this.forwardToTrackingBridge("PAYMENT_PENDING", data as PaymentEmitEventData); // TRACKING_BRIDGE: disabled
        break;

      case CashierMessageType.PAYMENT_CANCELED:
        this.emit(CashierEmitEvent.PAYMENT_CANCELED, data as PaymentEmitEventData);
        // this.forwardToTrackingBridge("PAYMENT_CANCELED", data as PaymentEmitEventData); // TRACKING_BRIDGE: disabled
        break;

      case CashierMessageType.DECLINED_RETRY_OPTION_AVAILABLE:
        this.emit(CashierEmitEvent.DECLINED_RETRY_OPTION_AVAILABLE, data as PaymentEmitEventData);
        break;

      case CashierMessageType.RETRY_REQUESTED:
        this.emit(CashierEmitEvent.RETRY_REQUESTED, data as PaymentEmitEventData);
        break;

      case CashierMessageType.MOBILE_OVERLAY_CLICKED:
        this.emit(CashierEmitEvent.OVERLAY_CLICKED, undefined);
        this.close();
        break;

      default:
        this.emit(CashierEmitEvent.UNKNOWN, { type, data });
        break;
    }
  }

  mountFields({ sessionId, fields, styles }: mountFieldsParameters): HpfHandle {
    this.destroyFields();
    this.hpfSessionId = sessionId;
    this.hpfStyles = styles;

    (Object.keys(fields) as HpfFieldName[]).forEach((field) => {
      const config = fields[field];
      if (!config) return;
      const url = buildFieldUrl(this.originBaseUrl, field, sessionId);
      const iframe = mountInContainerWithId(url, config.containerId);
      this.fieldIframes.set(field, iframe);
    });

    this.coordinatorIframe = mountHiddenIframe(
      buildCoordinatorUrl(this.originBaseUrl, sessionId)
    );

    this.emit(CashierEmitEvent.IFRAME_OPENED, { sessionId });

    return {
      submit: (options?: HpfSubmitOptions) => this.submit(options),
      destroy: () => this.destroyFields(),
    };
  }

  submit(options?: HpfSubmitOptions): void {
    if (!this.coordinatorIframe?.contentWindow) {
      throw new CashierError(
        CashierErrorCode.UNKNOWN,
        "No hosted fields mounted; call mountFields() before submit()"
      );
    }
    this.coordinatorIframe.contentWindow.postMessage(
      {
        type: CashierParentMessageType.SUBMIT,
        data: { saveCard: options?.saveCard ?? false, amount: options?.amount },
      },
      "*"
    );
  }

  /** Removes all mounted field iframes and the coordinator. */
  destroyFields(): void {
    this.fieldIframes.forEach((iframe) => iframe.remove());
    this.fieldIframes.clear();
    this.coordinatorIframe?.remove();
    this.coordinatorIframe = undefined;
    this.hpfStyles = undefined;
    this.hpfSessionId = undefined;
  }

  private handleFieldMessage(event: MessageEvent): boolean {
    if (this.fieldIframes.size === 0 && !this.coordinatorIframe) return false;
    if (!this.isValidOrigin(event.origin)) return false;

    const { type, data } = event.data ?? {};
    switch (type) {
      case CashierMessageType.FIELD_READY: {
        const field = data?.field as HpfFieldName;
        const iframe = this.fieldIframes.get(field);
        if (iframe?.contentWindow) {
          if (this.hpfStyles) {
            iframe.contentWindow.postMessage(
              {
                type: CashierParentMessageType.SET_FIELD_STYLE,
                data: { field, styles: this.hpfStyles },
              },
              "*"
            );
          }
          if (this.currentLanguage) {
            iframe.contentWindow.postMessage(
              {
                type: CashierParentMessageType.SET_LANGUAGE,
                data: { language: this.currentLanguage },
              },
              "*"
            );
          }
        }
        return true;
      }

      case CashierMessageType.FIELD_VALIDITY_CHANGE:
        this.emit(CashierEmitEvent.FIELD_VALIDITY_CHANGE, data as FieldValidityData);
        return true;

      case CashierMessageType.FIELD_FOCUS:
        this.emit(CashierEmitEvent.FIELD_FOCUS, data as FieldFocusData);
        return true;

      case CashierMessageType.FIELD_BLUR:
        this.emit(CashierEmitEvent.FIELD_BLUR, data as FieldFocusData);
        return true;

      case CashierMessageType.PAYMENT_SUCCESS:
        this.emit(CashierEmitEvent.PAYMENT_SUCCESS, data as PaymentEmitEventData);
        return true;

      case CashierMessageType.PAYMENT_FAILED:
        this.emit(CashierEmitEvent.PAYMENT_FAILED, data as PaymentEmitEventData);
        return true;

      case CashierMessageType.PAYMENT_PENDING:
        this.emit(CashierEmitEvent.PAYMENT_PENDING, data as PaymentEmitEventData);
        return true;

      case CashierMessageType.PAYMENT_CANCELED:
        this.emit(CashierEmitEvent.PAYMENT_CANCELED, data as PaymentEmitEventData);
        return true;

      default:
        return false;
    }
  }

  // TRACKING_BRIDGE: disabled — uncomment to re-enable
  // private handleBridgeMessage(type: string, data: unknown): void {
  //   switch (type) {
  //     case "OMNO_BRIDGE_READY":
  //       break;
  //     case "OMNO_TRACKING_EVENT":
  //       this.emit(CashierEmitEvent.ANALYTICS_EVENT, data as PaymentEmitEventData);
  //       break;
  //   }
  // }

  private isValidOrigin(origin: string): boolean {
    try {
      return __DEV__ ? true : new URL(this.baseUrl).origin === origin;
    } catch {
      return false;
    }
  }

  private detectDevice(): DeviceType {
    if (typeof window === "undefined") return DeviceType.DESKTOP;
    const isMobile =
        /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(
            navigator.userAgent
        ) || window.innerWidth <= 768;
    return isMobile ? DeviceType.MOBILE : DeviceType.DESKTOP;
  }

  private buildUrl(
    sessionId: string,
    paymentAction: PaymentAction | undefined,
    layout?: "single",
    token?: string
  ): string {
    const height = this.cashierProperties.styles?.mobile?.height;
    const mobileHeight =
      this.cashierProperties.device === DeviceType.MOBILE && height && height !== "auto"
        ? height
        : undefined;
    return buildCashierUrl(this.baseUrl, sessionId, paymentAction, layout, mobileHeight, token);
  }

  open({ sessionId, containerId, paymentAction, layout, token }: openCashierParameters) {
    this.emit(CashierEmitEvent.IFRAME_OPEN_REQUESTED, undefined);
    if (this.isOpen() && this.currentSessionId === sessionId) return;
    if (this.isOpen()) this.close();

    if (paymentAction) this.currentPaymentAction = paymentAction;
    this.currentLayout = layout;
    this.currentToken = token;
    const url = this.buildUrl(sessionId, paymentAction, layout, token);

    if (containerId) this.isOpenedIn = "Container";
    else this.isOpenedIn = "Modal";

    try {
      if (containerId) {
        this.iframe = mountInContainerWithId(url, containerId);
        this.container = document.getElementById(containerId) ?? undefined;
      } else if (this.cashierProperties.device === DeviceType.MOBILE) {
        const { overlay, loader, iframe } = mountMobile(url, this.cashierProperties.styles?.mobile);
        this.container = overlay;
        this.iframe = iframe;
        this.loader = loader;
      } else {
        const { overlay, loader, iframe } = mountModal(url, this.cashierProperties.styles?.modal);
        this.container = overlay;
        this.iframe = iframe;
        this.loader = loader;
      }

      if (
        this.container?.classList.contains("cashier-modal-overlay") ||
        this.container?.classList.contains("cashier-mobile-overlay")
      ) {
        this.container.addEventListener("click", (e) => {
          if (e.target === this.container) {
            this.emit(CashierEmitEvent.OVERLAY_CLICKED, undefined);
            this.close();
          }
        });
      }

      this.currentSessionId = sessionId;
      // this.updateTrackingBridgeSession(); // TRACKING_BRIDGE: disabled
      this.emit(CashierEmitEvent.IFRAME_OPENED, { sessionId });
    } catch (err) {
      throw err instanceof CashierError
          ? err
          : new CashierError(CashierErrorCode.UNKNOWN, "Failed to open cashier", err);
    }
  }

  close() {
    if (this.container) {
      if (
          this.container.classList.contains("cashier-modal-overlay") ||
          this.container.classList.contains("cashier-mobile-overlay")
      ) {
        this.container.remove();
      } else if (this.container === document.body && this.iframe) {
        this.iframe.remove();
      } else {
        this.container.innerHTML = "";
      }
    }
    this.iframe = undefined;
    this.container = undefined;
    this.currentSessionId = undefined;
    this.currentToken = undefined;
    this.emit(CashierEmitEvent.IFRAME_CLOSED, undefined);
  }

  reload() {
    if (!this.currentSessionId) {
      throw new CashierError(
          CashierErrorCode.UNKNOWN,
          "Cannot reload cashier: no active session"
      );
    }

    const params: openCashierParameters = {
      sessionId: this.currentSessionId,
      containerId: this.container?.id,
      paymentAction: this.currentPaymentAction,
      layout: this.currentLayout,
      token: this.currentToken,
    };

    this.close();
    this.open(params);
  }

  destroy() {
    window.removeEventListener("message", this.boundMessageHandler);
    // document.getElementById(TRACKING_BRIDGE_ID)?.remove(); // TRACKING_BRIDGE: disabled
    // this.trackingBridge = undefined; // TRACKING_BRIDGE: disabled
    this.close();
    this.emit(CashierEmitEvent.IFRAME_DESTROYED, undefined);
  }

  isOpen(): boolean {
    return !!this.iframe;
  }

  getSessionId(): string | undefined {
    return this.currentSessionId;
  }

  getDeviceType(): DeviceType {
    return this.cashierProperties.device;
  }
}