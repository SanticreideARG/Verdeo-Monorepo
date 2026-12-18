import { parsePastedCoordinates } from '@verdeo/geocoding';
import { createHmac, timingSafeEqual } from 'node:crypto';
import { cors } from 'hono/cors';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import { Hono, type Context } from 'hono';
import { z } from 'zod';

import type { AuthenticatedSession, SessionSummary, UserDirectoryPage } from '@verdeo/auth';
import { argentinePhoneKey, splitAddressDetail } from '@verdeo/customers';
import {
  AIExecutionListResponseSchema,
  AuditEventListResponseSchema,
  AuditEventQuerySchema,
  AuditFacetsResponseSchema,
  AIProviderConfigListResponseSchema,
  AIProviderTestResponseSchema,
  EmailTestRequestSchema,
  EmailTestResponseSchema,
  IntegrationCredentialListResponseSchema,
  IntegrationCredentialUpsertRequestSchema,
  AIProviderConfigUpsertRequestSchema,
  AIPromptSummaryListResponseSchema,
  AIPromptDetailSchema,
  AIPromptVersionActivateRequestSchema,
  AIPromptVersionCreateRequestSchema,
  AIAssistantMessageRequestSchema,
  AIAssistantMessageResponseSchema,
  AITaskRunRequestSchema,
  AITaskRunResponseSchema,
  AddressGeocodingConfirmRequestSchema,
  AddressGeocodingCreateRequestSchema,
  AddressGeocodingParamSchema,
  AddressGeocodingRejectRequestSchema,
  AddressGeocodingRequestSchema,
  AppearanceSchema,
  AppearanceUpdateRequestSchema,
  PasswordChangeRequestSchema,
  PasswordResetConfirmRequestSchema,
  PasswordResetRequestResponseSchema,
  PasswordResetRequestSchema,
  ChatContactListResponseSchema,
  ChatConversationListResponseSchema,
  ChatConversationOpenRequestSchema,
  ChatConversationParamSchema,
  ChatLinksResponseSchema,
  ChatLocationCreateRequestSchema,
  ChatMessageCreateRequestSchema,
  ChatMessageListResponseSchema,
  ChatMessageQuerySchema,
  ChatHeartbeatRequestSchema,
  ChatMessageSchema,
  ChatPresenceEntrySchema,
  ChatReferenceCreateRequestSchema,
  ChatPresenceListResponseSchema,
  ChatPresenceStatusListResponseSchema,
  ChatPurgeResponseSchema,
  ChatRoleLinkRequestSchema,
  ChatUserLinkRequestSchema,
  CustomerAddressParamSchema,
  CustomerAddressCreateRequestSchema,
  CustomerAddressSchema,
  CustomerAddressUpdateRequestSchema,
  CustomerCreateRequestSchema,
  CustomerDetailSchema,
  CustomerIdentityCreateRequestSchema,
  CustomerIdentitySchema,
  CustomerIdentityUpdateRequestSchema,
  CustomerImportPreviewResponseSchema,
  DuplicateOrdersResponseSchema,
  CustomerImportResponseSchema,
  CustomerDeleteResponseSchema,
  CustomerListResponseSchema,
  CustomerMergeRequestSchema,
  CustomerMergeResultSchema,
  CustomerSelfAddressSchema,
  CustomerSelfAddressUpdateSchema,
  CustomerSelfAddressWriteSchema,
  CustomerSelfServiceSchema,
  CustomerExportQuerySchema,
  CustomerListQuerySchema,
  CustomerPreferenceCreateRequestSchema,
  CustomerPreferenceSchema,
  CustomerPreferenceUpdateRequestSchema,
  CustomerRelationParamSchema,
  CustomerRestrictionCreateRequestSchema,
  CustomerRestrictionSchema,
  CustomerRestrictionUpdateRequestSchema,
  CustomerUpdateRequestSchema,
  CashCollectionListResponseSchema,
  CashCollectionRequestSchema,
  CashCollectionSchema,
  CashSettlementRequestSchema,
  DeliveryRouteCreateRequestSchema,
  DeliveryRouteLinkRequestSchema,
  DeliveryRouteLinkResponseSchema,
  DeliveryRouteProgressSchema,
  DeliveryRouteSheetSchema,
  DeliveryStopFailedRequestSchema,
  DeliverySheetTriggerRequestSchema,
  DeliverySheetConfirmRequestSchema,
  DeliveryRouteDetailSchema,
  DeliveryRouteListResponseSchema,
  DeliveryStopReorderRequestSchema,
  DeliveryAddStopsRequestSchema,
  DeliveryAvailableOrdersResponseSchema,
  DeliveryTriggerRequestSchema,
  DeliveryTriggerResponseSchema,
  HealthResponseSchema,
  CycleIdParamSchema,
  FeedPostCreateRequestSchema,
  FeedPostListResponseSchema,
  FeedPostPinRequestSchema,
  FeedPostReadRequestSchema,
  FeedPostReadersResponseSchema,
  FeedPostUpdateRequestSchema,
  FeedCardStateRequestSchema,
  FeedHiddenCardsResponseSchema,
  FeedReactionRequestSchema,
  FeedReplyCreateRequestSchema,
  FeedReplyListResponseSchema,
  FeedUnreadResponseSchema,
  FeedTipListResponseSchema,
  type FeedTag,
  GeographicZoneCreateRequestSchema,
  GeographicZoneListResponseSchema,
  GeographicZoneSchema,
  UserSitesSchema,
  UserSitesUpdateRequestSchema,
  GeographicZoneUpdateRequestSchema,
  IdParamSchema,
  OperatingSiteCreateRequestSchema,
  OperatingSiteListResponseSchema,
  OperatingSiteSchema,
  OperatingSiteUpdateRequestSchema,
  HelpArticleListResponseSchema,
  HelpArticleSchema,
  HelpArticleUpsertRequestSchema,
  KitchenSummaryResponseSchema,
  LabelBackgroundListResponseSchema,
  LabelListResponseSchema,
  LabelSettingsSchema,
  SetTagsRequestSchema,
  OrderItemNameLabelRequestSchema,
  SetTagsResponseSchema,
  TagCreateRequestSchema,
  TagListResponseSchema,
  TagSchema,
  TagUpdateRequestSchema,
  type TagUpdateRequest,
  LabelSettingsUpdateRequestSchema,
  LoginRequestSchema,
  LoginResponseSchema,
  MenuCatalogSettingsListResponseSchema,
  MenuCatalogSettingsUpdateRequestSchema,
  MenuCreateRequestSchema,
  MenuDistributeRequestSchema,
  MenuDistributionResponseSchema,
  MenuListResponseSchema,
  MenuPricesUpdateRequestSchema,
  MergeCandidateListResponseSchema,
  ManualNoticeListResponseSchema,
  ManualNoticeMarkRequestSchema,
  MessageTemplateListResponseSchema,
  MessageTemplateSchema,
  MessageTemplateUpsertRequestSchema,
  MessagingAccountCreateRequestSchema,
  MessagingAccountListResponseSchema,
  MessagingAccountSchema,
  MessagingAccountUpdateRequestSchema,
  MessagingConversationListResponseSchema,
  MessagingMessageListResponseSchema,
  MessagingSendRequestSchema,
  AccountSummaryResponseSchema,
  MeResponseSchema,
  CycleClosedRequestSchema,
  CycleClosedResponseSchema,
  OrderCreateRequestSchema,
  OrderNewRequestSchema,
  OrderNewResponseSchema,
  OrderPaidRequestSchema,
  CustomerOrderCreateRequestSchema,
  OrderListQuerySchema,
  OrderPageResponseSchema,
  OrderRevisionListResponseSchema,
  OrderBulkDeleteRequestSchema,
  OrderBulkDeleteResponseSchema,
  OrderDeleteRequestSchema,
  OrderDeleteResponseSchema,
  ReceivablesExportQuerySchema,
  ReceivablesResponseSchema,
  ReceivableSettingsRequestSchema,
  ReceivableSettingsSchema,
  ReceivableWriteoffListSchema,
  ReceivableWriteoffReasonListSchema,
  ReceivableWriteoffReasonRequestSchema,
  ReceivableWriteoffReasonSchema,
  ReceivableWriteoffRequestSchema,
  ReceivableWriteoffResultSchema,
  StockLotListResponseSchema,
  StockLotCreateRequestSchema,
  KitchenSheetListResponseSchema,
  OrderKitchenStatusResponseSchema,
  StockLotUpdateRequestSchema,
  PrintedLabelsRequestSchema,
  PrintedLabelsResponseSchema,
  OrderMovePeriodRequestSchema,
  OrderMoveToPeriodRequestSchema,
  OrderMovePeriodResponseSchema,
  OrderMoveSiteRequestSchema,
  OrderMoveSiteResponseSchema,
  CustomerMoveSiteRequestSchema,
  CustomerMoveSiteResponseSchema,
  OrderImportConfirmRequestSchema,
  OrderImportEmailPreviewRequestSchema,
  GeocodingMetricsSchema,
  DeliveryOptionsResponseSchema,
  DeliveryRunConsolidateResponseSchema,
  DeliveryRunCreateRequestSchema,
  DeliveryRunDetailSchema,
  DeliveryRunMoveRequestSchema,
  DeliveryRunMoveResponseSchema,
  DeliveryRunOrderSchema,
  DeliveryRunRoutesRequestSchema,
  DeliveryRunRoutesResponseSchema,
  DeliveryRunListResponseSchema,
  DeliveryRunUpdateRequestSchema,
  DeliveryRunUpdateResponseSchema,
  DeliverySettingsSchema,
  DeliverySettingsUpdateSchema,
  RouteEndpointsUpdateSchema,
  DispatchSummarySchema,
  GeocodingSettingsSchema,
  OrderExtractRequestSchema,
  OrderExtractResponseSchema,
  InboundEmailDetailSchema,
  InboundEmailIngestSchema,
  InboundEmailListResponseSchema,
  KitchenLabelListResponseSchema,
  OrderImportConfirmResponseSchema,
  OrderImportPreviewResponseSchema,
  OrderSchema,
  OrderStatusHistoryResponseSchema,
  CalendarEventListResponseSchema,
  DashboardLayoutSchema,
  type CalendarReminderCreateRequest,
  CalendarReminderCreateRequestSchema,
  CalendarReminderDoneRequestSchema,
  CancellationReasonListResponseSchema,
  CancellationReasonsUpdateRequestSchema,
  OrderTransitionRequestSchema,
  OrderUpdateRequestSchema,
  CustomerLoginConsumeRequestSchema,
  CustomerLoginRequestResponseSchema,
  CustomerLoginRequestSchema,
  OAuthExchangeRequestSchema,
  ProfileUpdateRequestSchema,
  ProductionActualListResponseSchema,
  ProductionReportRequestSchema,
  ProductionStockListResponseSchema,
  ProductionStockRequestSchema,
  ProductionSnapshotListResponseSchema,
  ProductionSnapshotRequestSchema,
  ProductionSnapshotSchema,
  PublicOperatingSiteListResponseSchema,
  PublicOrderCreateRequestSchema,
  PublicOrderTrackRequestSchema,
  PublicOrderTrackResponseSchema,
  PaymentListResponseSchema,
  PaymentMethodListResponseSchema,
  PaymentMethodsUpdateRequestSchema,
  PaymentsDashboardSchema,
  TransferReconciliationListResponseSchema,
  TransferReconciliationRequestSchema,
  TransferReconciliationSchema,
  ScopeResponseSchema,
  SessionIdParamSchema,
  SessionListResponseSchema,
  SurplusConfigSchema,
  SurplusConfigUpdateRequestSchema,
  SurplusReportResponseSchema,
  SurplusWriteoffRequestSchema,
  SurveyCreateRequestSchema,
  SurveyListResponseSchema,
  SurveyPublicSchema,
  SurveyResultsSchema,
  SurveySchema,
  SurveySendRequestSchema,
  AssistantFlowDetailSchema,
  AssistantFlowUpdateRequestSchema,
  AssistantHitRequestSchema,
  AssistantPublicSchema,
  AssistantStatsResponseSchema,
  SurveyDeleteResponseSchema,
  SurveyPublicLinkRequestSchema,
  SurveyPublicLinkResponseSchema,
  SurveySendResponseSchema,
  SurveySubmitRequestSchema,
  SurveyUpdateRequestSchema,
  AccessTokenIssueRequestSchema,
  AccessTokenIssuedResponseSchema,
  AccessTokenListResponseSchema,
  AccessTokenRedeemRequestSchema,
  MediaAssetListResponseSchema,
  MediaAssetSchema,
  PageCreateRequestSchema,
  PageDetailSchema,
  PageDraftUpdateRequestSchema,
  PageListResponseSchema,
  PagePublicResponseSchema,
  PagePublishRequestSchema,
  PageRevisionListResponseSchema,
  PageRevisionSchema,
  PermissionCatalogResponseSchema,
  RoleListResponseSchema,
  StatsEventsResponseSchema,
  StatsOverviewSchema,
  StatsPeriodsQuerySchema,
  StatsPeriodsResponseSchema,
  StatsQuerySchema,
  StatsReportRequestSchema,
  StatsReportResponseSchema,
  UserAdminDetailSchema,
  UserListQuerySchema,
  UserListResponseSchema,
  UserPasswordResetRequestSchema,
  UserPasswordResetLinkResponseSchema,
  UserPasswordResetResponseSchema,
  UserProvisionRequestSchema,
  UserProvisionResponseSchema,
  UserPermissionOverridesUpdateRequestSchema,
  UserRolesUpdateRequestSchema,
  UserStatusUpdateRequestSchema,
  type ApiErrorCode,
  type AIProviderConfigUpsertRequest,
  type IntegrationCredentialUpsertRequest,
  type AddressGeocodingConfirmRequest,
  type AddressGeocodingCreateRequest,
  type ChatLocationCreateRequest,
  type ChatMessageQuery,
  type ChatReferenceCreateRequest,
  type ChatRoleLinkRequest,
  type ChatUserLinkRequest,
  type CustomerCreateRequest,
  type CustomerAddressCreateRequest,
  type CustomerAddressUpdateRequest,
  type CustomerIdentityCreateRequest,
  type CustomerIdentityUpdateRequest,
  type CustomerListQuery,
  type CustomerPreferenceCreateRequest,
  type CustomerPreferenceUpdateRequest,
  type CustomerRestrictionCreateRequest,
  type CustomerRestrictionUpdateRequest,
  type CustomerUpdateRequest,
  type GeographicZoneCreateRequest,
  type GeographicZoneUpdateRequest,
  type HelpArticleUpsertRequest,
  type LabelSettingsUpdateRequest,
  type MessageTemplateUpsertRequest,
  type OperatingSiteCreateRequest,
  type OperatingSiteUpdateRequest,
  type MenuCreateRequest,
  type MenuDistributeRequest,
  type MenuPricesUpdateRequest,
  type OrderCreateRequest,
  type OrderListQuery,
  type OrderTransitionRequest,
  type OrderUpdateRequest,
  type AccessTokenIssueRequest,
  type PageCreateRequest,
  type PageSection,
  type ProductionReportRequest,
  type ProductionSnapshotRequest,
  type PublicOrderCreateRequest,
  type SurplusWriteoffRequest,
  type SurveyCreateRequest,
  type SurveySubmitRequest,
  type SurveyUpdateRequest,
  type UserPermissionOverridesUpdateRequest,
  InboundEmailRunReportSchema,
  SystemStatusResponseSchema,
  SystemTableMapResponseSchema,
  type DeliverySettings,
  type DeliverySettingsUpdate,
  type GeocodingSettings,
} from '@verdeo/contracts';
import { createRequestId, type Logger } from '@verdeo/observability';

import {
  buildCustomersExcel,
  CUSTOMER_EXPORT_COLUMN_CATALOG,
  DEFAULT_CUSTOMER_EXPORT_COLUMNS,
  type CustomerExportRow,
} from './customer-export.js';
import { renderEmail, type EmailSender } from '@verdeo/email';

import { ContactImportError, parseContactImportRows } from './integrations/contact-import.js';
import {
  matchLocalityToSite,
  subjectLocality,
  parseOrderEmails,
  type OrderInquiry,
} from './integrations/order-email.js';
import {
  OrderImportError,
  parseOrderImport,
  type OrderImportRow,
} from './integrations/order-import.js';
import { ASSISTANT_MODES, BUHO_BASE_PROMPT, findAssistantMode } from '@verdeo/ai';
import { buildAssistantContext, type DispatchMoney } from './assistant-context.js';
import { buildKitchenLabelsPrintHtml } from './kitchen-labels-export.js';
import { renderLabelDocument } from '@verdeo/labels';
import { RequestStats } from './request-stats.js';
import {
  buildStatsReportData,
  buildStatsReportPrompt,
  precedingWindow,
} from './stats-smart-report.js';
import { buildOrdersExcel } from './orders-excel.js';
import {
  buildReceivablesExcel,
  DEFAULT_RECEIVABLES_EXPORT_COLUMNS,
  receivableExportRows,
  RECEIVABLES_EXPORT_CATALOG,
  type ExportReceivable,
} from './receivables-export.js';
import { buildPeriodReportExcel } from './orders-period-report.js';
import {
  buildOrdersCsv,
  deliveryDateFor,
  maskSurname,
  isNoCharge,
  matchPaymentMethod,
  type OrderExportRow,
  buildPeriodReport,
  type PeriodReportOrder,
} from '@verdeo/orders';
import {
  buildProductionExcel,
  type PreviousStock,
  kitchenSheets,
  buildProductionPrintHtml,
  buildProductionWhatsAppText,
  productionSnapshotFilenameBase,
  reportFromSnapshot,
} from './production-export.js';
import { buildCycleReportExcel, type CycleReport } from './cycle-report.js';
import { buildStatsPeriodsExcel } from './stats-report.js';
import { requirePermission } from './middleware/authorization.js';

interface AppVariables {
  logger: Logger;
  requestId: string;
  scope: ScopeSelection;
  session: AuthenticatedSession;
}

// `operatingSiteId: null` is the consolidated global view, never a persisted operation (ADR-028).
interface ScopeSelection {
  operatingSiteId: string | null;
}

interface SessionAuthenticator {
  authenticate(token: string): Promise<AuthenticatedSession | null>;
  listForUser(userId: string): Promise<readonly SessionSummary[]>;
  revoke(session: AuthenticatedSession, requestId: string): Promise<void>;
  revokeOwned(
    session: AuthenticatedSession,
    targetSessionId: string,
    requestId: string,
  ): Promise<boolean>;
}

interface UserProfile {
  avatarUrl: string | null;
  displayName: string;
  email: string | null;
  id: string;
}

// Wider than ProfileUpdateRequest (the PATCH /me contract) on purpose: avatarUrl is set only by
// the upload endpoint after a Blob write succeeds, never accepted directly as client JSON input.
interface UserProfileUpdateInput {
  avatarUrl?: string;
  displayName?: string;
}

interface UserDirectory {
  findById(id: string): Promise<{ displayName: string; id: string } | null>;
  findProfileById(id: string): Promise<UserProfile | null>;
  list(afterId: string | undefined, limit: number): Promise<UserDirectoryPage>;
  updateProfile(id: string, input: UserProfileUpdateInput): Promise<UserProfile>;
}

type ScopedInput<T> = T & { operatingSiteId: string | null };

interface ChatEngine {
  listContacts(userId: string): Promise<unknown>;
  listConversations(userId: string): Promise<unknown>;
  listLinks(): Promise<unknown>;
  listMessages(conversationId: string, userId: string, input: ChatMessageQuery): Promise<unknown>;
  heartbeat(userId: string, status: string | undefined): Promise<unknown>;
  listPresence(userId: string): Promise<unknown>;
  listPresenceStatuses(): Promise<unknown>;
  markRead(conversationId: string, userId: string): Promise<void>;
  archiveConversation(conversationId: string, userId: string): Promise<void>;
  openDirectConversation(otherUserId: string, context: ChatContext): Promise<unknown>;
  removeUserLink(linkId: string, context: ChatContext): Promise<void>;
  sendLocation(
    conversationId: string,
    input: ChatLocationCreateRequest,
    context: ChatContext,
  ): Promise<unknown>;
  sendMessage(conversationId: string, body: string, context: ChatContext): Promise<unknown>;
  sendReference(
    conversationId: string,
    input: ChatReferenceCreateRequest,
    context: ChatContext,
  ): Promise<unknown>;
  setRoleLink(input: ChatRoleLinkRequest, context: ChatContext): Promise<unknown>;
  purgeExpiredMessages(
    retentionDays: number,
    context: ChatContext,
  ): Promise<{ cutoff: Date; removed: number }>;
  setUserLink(input: ChatUserLinkRequest, context: ChatContext): Promise<unknown>;
}

interface ChatContext {
  actorUserId: string;
  correlationId: string;
  requestId: string;
  source: string;
}

interface ResolvedScope {
  canSelectGlobal: boolean;
  defaultSiteId: string | null;
  sites: readonly { displayName?: string; id: string }[];
}

interface GeographyEngine {
  createSite(input: OperatingSiteCreateRequest, context: GeographyContext): Promise<unknown>;
  createZone(input: GeographicZoneCreateRequest, context: GeographyContext): Promise<unknown>;
  listSites(): Promise<unknown>;
  listActiveZones(operatingSiteId: string | null): Promise<unknown>;
  listZones(operatingSiteId: string): Promise<unknown>;
  resolveScope(userId: string, canAccessAllSites: boolean): Promise<ResolvedScope>;
  /** Las ciudades de una persona (2026-12-08). Opcionales: los tests de otras pantallas no las usan. */
  listUserSites?(
    userId: string,
  ): Promise<{ defaultSiteId: string | null; operatingSiteIds: string[] }>;
  setUserSites?(
    userId: string,
    operatingSiteIds: readonly string[],
    defaultSiteId: string | null,
    context: GeographyContext,
  ): Promise<{ defaultSiteId: string | null; operatingSiteIds: string[] }>;
  updateSite(
    id: string,
    input: OperatingSiteUpdateRequest,
    context: GeographyContext,
  ): Promise<unknown>;
  updateZone(
    id: string,
    input: GeographicZoneUpdateRequest,
    context: GeographyContext,
  ): Promise<unknown>;
  deleteZone(
    id: string,
    moveToZoneId: string | undefined,
    context: GeographyContext,
  ): Promise<{ movedAddresses: number; movedOrders: number }>;
}

interface GeographyContext {
  actorUserId?: string | undefined;
  correlationId: string;
  requestId: string;
  source: string;
}

interface LoginResult {
  expiresAt: Date;
  sessionId: string;
  token: string;
}

interface CredentialLogin {
  login(email: string, password: string, requestId: string): Promise<LoginResult | null>;
}

interface OAuthLogin {
  exchange(accessToken: string, requestId: string): Promise<LoginResult | null>;
}

interface OperationsEngine {
  addCustomerAddress(
    customerId: string,
    input: CustomerAddressCreateRequest,
    context: OperationsContext,
  ): Promise<unknown>;
  addCustomerIdentity(
    customerId: string,
    input: CustomerIdentityCreateRequest,
    context: OperationsContext,
  ): Promise<unknown>;
  addCustomerPreference(
    customerId: string,
    input: CustomerPreferenceCreateRequest,
    context: OperationsContext,
  ): Promise<unknown>;
  addCustomerRestriction(
    customerId: string,
    input: CustomerRestrictionCreateRequest,
    context: OperationsContext,
  ): Promise<unknown>;
  createCustomer(
    input: ScopedInput<CustomerCreateRequest>,
    context: OperationsContext,
  ): Promise<unknown>;
  deleteOrder(orderId: string, reason: string, context: OperationsContext): Promise<unknown>;
  deleteOrders(
    orderIds: readonly string[],
    reason: string,
    context: OperationsContext,
  ): Promise<unknown>;
  listManualNotices(input: {
    cycleId?: string | undefined;
    operatingSiteId?: string | null | undefined;
    templateKey: string;
    zone?: string | undefined;
  }): Promise<unknown>;
  markManualNotice(
    input: {
      body: string;
      note?: string | null | undefined;
      orderId: string;
      status: 'sent' | 'skipped';
      templateKey: string;
    },
    context: OperationsContext,
  ): Promise<unknown>;
  previewOrderImport(
    rows: readonly {
      customerName: string;
      email: string | null;
      items: readonly {
        quantityUnits: number;
        size: string | null;
        variety: string | null;
      }[];
      kind?: 'email' | 'spreadsheet_import';
      phone: string | null;
      rowNumber: number;
    }[],
    operatingSiteId?: string | null,
  ): Promise<unknown>;
  findDuplicateOrders?(operatingSiteId: string | null): Promise<unknown[]>;
  ordersByImportKeys?(
    keys: readonly string[],
  ): Promise<readonly { id: string; importKey: string | null; publicNumber: string }[]>;
  importCustomers?(
    inputs: readonly ScopedInput<CustomerCreateRequest>[],
    context: OperationsContext,
  ): Promise<readonly unknown[]>;
  reconcileCustomerImport?(inputs: readonly ScopedInput<CustomerCreateRequest>[]): Promise<
    readonly {
      match: {
        customerId: string;
        displayName: string;
        matchedBy: 'address' | 'email' | 'name' | 'phone' | 'whatsapp';
        status: string;
      } | null;
      repeatedOf: number | null;
      status: 'existing' | 'new' | 'repeated';
    }[]
  >;
  createMenu(input: MenuCreateRequest, context: OperationsContext): Promise<unknown>;
  updateMenu(
    menuId: string,
    input: MenuCreateRequest,
    context: OperationsContext,
  ): Promise<unknown>;
  updateMenuPrices(
    menuId: string,
    prices: MenuPricesUpdateRequest['prices'],
    context: OperationsContext,
  ): Promise<unknown>;
  deleteMenu(menuId: string, context: OperationsContext): Promise<void>;
  distributeMenu(
    menuId: string,
    input: MenuDistributeRequest,
    context: OperationsContext,
  ): Promise<unknown>;
  createOrder(
    input: ScopedInput<Omit<OrderCreateRequest, 'confirm'>> & {
      initialStatus?: 'CONFIRMED' | 'DRAFT';
    },
    context: OperationsContext,
  ): Promise<unknown>;
  setOrderPaid(
    orderId: string,
    paid: boolean,
    context: OperationsContext & { actorUserId: string },
    part?: number,
  ): Promise<unknown>;
  setOrderNew(orderId: string, isNew: boolean, context: OperationsContext): Promise<unknown>;
  // Tags personalizables (2026-11-28).
  listTags?(): Promise<unknown>;
  setItemNameLabel?(
    orderId: string,
    itemId: string,
    nameLabel: boolean,
    context: OperationsContext,
  ): Promise<unknown>;
  saveTag?(
    id: string | null,
    input: TagUpdateRequest,
    context: OperationsContext,
  ): Promise<unknown>;
  setTags?(
    target: { customerId: string } | { orderId: string },
    tagIds: readonly string[],
    context: OperationsContext,
  ): Promise<unknown>;
  setCycleClosed(
    cycleId: string,
    closed: boolean,
    context: OperationsContext,
    operatingSiteId?: string | null,
  ): Promise<unknown>;
  listStockLots(input: {
    onlyAvailable?: boolean | undefined;
    operatingSiteId?: string | null | undefined;
  }): Promise<unknown>;
  previousStock(cycleId: string, operatingSiteId?: string | null): Promise<PreviousStock[]>;
  createIntuitivoLot(
    input: {
      dishes: readonly { dishName: string; familyName: string | null; slot: number | null }[];
      name: string;
      operatingSiteId: string;
      quantityUnits: number;
      salesCycleId: string;
      variantName: string;
    },
    context: OperationsContext,
  ): Promise<{ id: string }>;
  updateStockLot(
    lotId: string,
    input: {
      operatingSiteId?: string | undefined;
      quantityUnits?: number | undefined;
      writeOffRemaining?: boolean | undefined;
    },
    context: OperationsContext,
  ): Promise<unknown>;
  listPrintedLabels(cycleId: string): Promise<unknown>;
  recordPrintedLabels(
    cycleId: string,
    labels: readonly { key: string; kind: 'menu' | 'plato' }[],
    context: OperationsContext,
  ): Promise<unknown>;
  createPublicOrder(input: PublicOrderCreateRequest, context: OperationsContext): Promise<unknown>;
  trackPublicOrder(publicNumber: string, contact: string): Promise<unknown>;
  /** Ubica la dirección de un pedido: la ordena, la busca y, si es seguro, la confirma. */
  locateOrderAddress(
    orderId: string,
    rules: { radiusKm: number; threshold: number },
    context: OperationsContext,
    retry?: {
      address?: string | undefined;
      geographicZoneId?: string | undefined;
      locationUrl?: string | undefined;
    },
  ): Promise<{
    addressId: string | null;
    candidates: { confidence: number; formattedAddress: string; id: string }[];
    customerId: string;
    reason?: string;
    requestId: string | null;
    status: string;
  }>;
  /** El asistente de ubicaciones: ubicar un domicilio de cliente sin pasar por un pedido. */
  locateCustomerAddress?(
    customerId: string,
    addressId: string,
    rules: { radiusKm: number; threshold: number },
    context: OperationsContext,
    retry?: { address?: string | undefined; locationUrl?: string | undefined },
  ): Promise<unknown>;
  listUnlocatedAddresses?(operatingSiteId: string | null): Promise<unknown>;
  listAddressDetailProposals?(operatingSiteId: string | null): Promise<unknown>;
  applyAddressDetailSplit?(
    addressIds: readonly string[],
    context: OperationsContext,
  ): Promise<{ addresses: number; orders: number }>;
  cycleKitchenLabels(
    cycleId: string,
    operatingSiteId?: string | null,
    zone?: string,
    deliveryRunId?: string,
    options?: { showSize?: boolean },
  ): Promise<unknown[]>;
  getGeocodingSettings(operatingSiteId: string): Promise<GeocodingSettings>;
  getDeliverySettings?(operatingSiteId: string): Promise<DeliverySettings>;
  updateDeliverySettings?(
    operatingSiteId: string,
    input: DeliverySettingsUpdate,
    context: OperationsContext,
  ): Promise<DeliverySettings>;
  locatePlace?(
    text: string,
    operatingSiteId: string,
  ): Promise<{ address: string; latitude: number; longitude: number }>;
  deliveryOptionsForMenu?(
    menuId: string,
    operatingSiteId: string,
  ): Promise<{ defaultDate: string; options: { date: string; weekday: number }[] }>;
  dispatchSummary?(date: string, operatingSiteId: string | null): Promise<unknown>;
  dispatchMoney?(date: string, operatingSiteId: string | null): Promise<DispatchMoney>;
  listDeliveryRuns?(operatingSiteId: string | null, fromDate: string): Promise<unknown>;
  createDeliveryRun?(
    operatingSiteId: string,
    input: z.infer<typeof DeliveryRunCreateRequestSchema>,
    context: OperationsContext,
  ): Promise<{ id: string }>;
  updateDeliveryRun?(
    runId: string,
    input: z.infer<typeof DeliveryRunUpdateRequestSchema>,
    context: OperationsContext,
  ): Promise<unknown>;
  deleteDeliveryRun?(runId: string, context: OperationsContext): Promise<void>;
  getDeliveryRun?(runId: string): Promise<unknown>;
  listUnassignedOrders?(operatingSiteId: string | null, fromDate: string): Promise<unknown[]>;
  moveOrdersToRun?(
    runId: string,
    orderIds: readonly string[],
    context: OperationsContext,
  ): Promise<unknown>;
  setDeliveryRunConsolidated?(
    runId: string,
    consolidated: boolean,
    context: OperationsContext,
  ): Promise<unknown>;
  updateGeocodingSettings(
    operatingSiteId: string,
    input: GeocodingSettings,
    context: OperationsContext,
  ): Promise<GeocodingSettings>;
  geocodingMetrics(operatingSiteId: string, days: number): Promise<unknown>;
  /** Los pedidos de un día que no entran en una hoja de ruta por no tener ubicación. */
  unlocatedOrders(
    operatingSiteId: string,
    deliveryDate: string,
  ): Promise<
    {
      address: string;
      customerName: string;
      hasAddress: boolean;
      id: string;
      publicNumber: string;
      status: string;
    }[]
  >;
  confirmAddressGeocoding(
    customerId: string,
    addressId: string,
    requestId: string,
    input: AddressGeocodingConfirmRequest,
    context: OperationsContext,
  ): Promise<unknown>;
  currentPublishedMenu(operatingSiteId: string | null): Promise<unknown>;
  /** El abierto o, entre un período y otro, el próximo publicado. */
  menuForOrders?(operatingSiteId: string | null): Promise<unknown>;
  exportCustomers(
    input: ScopedInput<Omit<CustomerListQuery, 'cursor' | 'limit'>>,
    context: OperationsContext,
  ): Promise<CustomerExportRow[]>;
  periodOrdersReport(input: {
    cycleId: string;
    operatingSiteId: string | null;
    runId?: string | undefined;
    zone?: string | undefined;
  }): Promise<{ cycleAlias: string | null; orders: PeriodReportOrder[] }>;
  exportOrders(
    input: ScopedInput<Omit<OrderListQuery, 'cursor' | 'limit'>>,
    context: OperationsContext,
    format: 'csv' | 'xlsx',
  ): Promise<{ cycleAlias: string | null; rows: OrderExportRow[] }>;
  deleteCustomer(
    customerId: string,
    context: OperationsContext,
  ): Promise<{ orderCount: number; outcome: 'ARCHIVED' | 'DELETED' }>;
  getCustomer(customerId: string, includeSensitive: boolean): Promise<unknown>;
  customerHistory(customerId: string): Promise<{
    items: { action: string; actorDisplayName: string | null; occurredAt: Date }[];
  }>;
  getAddressGeocodingRequest(
    customerId: string,
    addressId: string,
    requestId: string,
  ): Promise<unknown>;
  getOrder(orderId: string): Promise<unknown>;
  getStatsOverview(filters: {
    from?: string | undefined;
    operatingSiteId?: string | undefined;
    to?: string | undefined;
  }): Promise<unknown>;
  getStatsPeriods(filters: {
    from?: string | undefined;
    operatingSiteId?: string | undefined;
    to?: string | undefined;
  }): Promise<unknown>;
  getStatsEvents(filters: { operatingSiteId?: string | undefined }): Promise<unknown>;
  cycleLabels(
    cycleId: string,
    operatingSiteId: string | null,
    zone?: string,
    deliveryRunId?: string,
  ): Promise<unknown>;
  getLabelSettings(): Promise<unknown>;
  listLabelBackgrounds(): Promise<unknown>;
  addLabelBackground(input: {
    createdByUserId?: string | undefined;
    displayName: string;
    imageUrl: string;
  }): Promise<unknown>;
  deleteLabelBackground(id: string): Promise<unknown>;
  kitchenSummary(
    cycleId: string,
    operatingSiteId: string | null,
    deliveryRunId?: string,
  ): Promise<unknown>;
  listCustomers(input: ScopedInput<CustomerListQuery>, includeSensitive: boolean): Promise<unknown>;
  browseCustomers(
    input: ScopedInput<CustomerListQuery>,
    includeSensitive: boolean,
  ): Promise<unknown>;
  listMessageTemplates(): Promise<unknown>;
  listMenus(onlyPublished?: boolean): Promise<unknown>;
  listOrders(input: ScopedInput<OrderListQuery>): Promise<unknown>;
  moveOrderToSite(
    orderId: string,
    input: { addressId?: string | undefined; targetSiteId: string; zoneId?: string | undefined },
    context: OperationsContext,
    preview?: boolean,
  ): Promise<unknown>;
  moveOrderToPreviousPeriod(
    orderId: string,
    context: OperationsContext,
    preview?: boolean,
  ): Promise<unknown>;
  moveOrderToPeriod?(
    orderId: string,
    cycleId: string,
    context: OperationsContext,
    preview?: boolean,
  ): Promise<unknown>;
  moveCustomerToSite(
    customerId: string,
    input: {
      addressZones?: Readonly<Record<string, string>> | undefined;
      fromSiteId: string;
      preferredZoneId: string;
      targetSiteId: string;
    },
    context: OperationsContext,
    preview?: boolean,
  ): Promise<unknown>;
  cycleReport(cycleId: string, operatingSiteId?: string | null): Promise<unknown>;
  recordKitchenSheet(
    cycleId: string,
    operatingSiteId: string | null,
    format: string,
    report: Record<string, unknown>,
    context: OperationsContext,
  ): Promise<unknown>;
  listKitchenSheets(cycleId: string, operatingSiteId: string | null): Promise<unknown>;
  kitchenSheetReport(
    sheetId: string,
  ): Promise<{ createdAt: Date; report: Record<string, unknown>; salesCycleId: string }>;
  orderKitchenStatus(orderId: string): Promise<unknown>;
  cancelledOrderToStockLater(orderId: string, context: OperationsContext): Promise<unknown>;
  listReceivables(input: {
    stage?: 'due' | 'upcoming' | undefined;
    customerId?: string | undefined;
    cycleId?: string | undefined;
    operatingSiteId?: string | null | undefined;
  }): Promise<unknown>;
  writeOffReceivables?(
    input: {
      customerId?: string | undefined;
      cycleId?: string | undefined;
      note?: string | undefined;
      operatingSiteId?: string | null | undefined;
      orderIds?: readonly string[] | undefined;
      preview?: boolean | undefined;
      reasonId: string;
      upToCycleId?: string | undefined;
    },
    context: OperationsContext,
  ): Promise<unknown>;
  restoreReceivable?(orderId: string, context: OperationsContext): Promise<void>;
  listReceivableWriteoffs?(input: {
    operatingSiteId?: string | null | undefined;
  }): Promise<unknown>;
  listReceivableWriteoffReasons?(input?: { all?: boolean }): Promise<unknown>;
  saveReceivableWriteoffReason?(
    id: string | null,
    input: { active?: boolean | undefined; label: string },
    context: OperationsContext,
  ): Promise<unknown>;
  receivableSettings?(operatingSiteId: string): Promise<unknown>;
  saveReceivableSettings?(
    sites: readonly string[] | 'all',
    input: {
      alertDaysBeforeClose: number;
      alertIncludesCash: boolean;
      countFromCycleId: string | null;
      debtAfterDays: number | null;
      oldDebtWeeks: number;
      reminderTemplate: string | null;
    },
    context: OperationsContext,
  ): Promise<void>;
  orderHistory(orderId: string): Promise<unknown>;
  orderLabels(orderId: string): Promise<unknown>;
  orderRevisionHistory(orderId: string): Promise<unknown>;
  publishMenu(menuId: string, context: OperationsContext): Promise<unknown>;
  rejectAddressGeocoding(
    customerId: string,
    addressId: string,
    requestId: string,
    reason: string,
    context: OperationsContext,
  ): Promise<unknown>;
  requestAddressGeocoding(
    customerId: string,
    addressId: string,
    input: AddressGeocodingCreateRequest,
    context: OperationsContext,
  ): Promise<unknown>;
  listCancellationReasons(onlyActive?: boolean): Promise<unknown>;
  replaceCancellationReasons(
    reasons: readonly {
      active: boolean;
      code: string;
      countsAsFailedDelivery: boolean;
      displayName: string;
    }[],
    context: OperationsContext,
  ): Promise<unknown>;
  transitionOrder(
    orderId: string,
    status: OrderTransitionRequest['status'],
    reason: string | undefined,
    confirmedReversal: boolean,
    allowCycleOverride: boolean,
    context: OperationsContext,
    cancellation?: {
      notes?: string | undefined;
      reasonId?: string | undefined;
      toStock?: boolean | undefined;
    },
  ): Promise<unknown>;
  updateCustomer(
    customerId: string,
    input: CustomerUpdateRequest,
    includeSensitive: boolean,
    context: OperationsContext,
  ): Promise<unknown>;
  updateCustomerAddress(
    customerId: string,
    addressId: string,
    input: CustomerAddressUpdateRequest,
    context: OperationsContext,
  ): Promise<unknown>;
  listMergeCandidates(limit: number): Promise<unknown>;
  mergeCustomers(
    input: { mergedId: string; survivorId: string },
    context: OperationsContext,
  ): Promise<unknown>;
  updateCustomerIdentity(
    customerId: string,
    identityId: string,
    input: CustomerIdentityUpdateRequest,
    context: OperationsContext,
  ): Promise<unknown>;
  updateCustomerRestriction(
    customerId: string,
    restrictionId: string,
    input: CustomerRestrictionUpdateRequest,
    context: OperationsContext,
  ): Promise<unknown>;
  updateOrder(
    orderId: string,
    input: OrderUpdateRequest,
    allowCycleOverride: boolean,
    context: OperationsContext,
  ): Promise<unknown>;
  updateCustomerPreference(
    customerId: string,
    preferenceId: string,
    input: CustomerPreferenceUpdateRequest,
    context: OperationsContext,
  ): Promise<unknown>;
  upsertMessageTemplate(
    input: MessageTemplateUpsertRequest,
    context: OperationsContext,
  ): Promise<unknown>;
  generateProductionSnapshot(
    cycleId: string,
    kind: ProductionSnapshotRequest['kind'],
    operatingSiteId: string | null | undefined,
    context: OperationsContext,
  ): Promise<unknown>;
  getSurplusConfig(): Promise<unknown>;
  listMenuCatalogSettings(): Promise<unknown>;
  listProductionActuals(cycleId: string): Promise<unknown>;
  listProductionSnapshots(cycleId: string): Promise<unknown>;
  reportProduction(
    cycleId: string,
    entries: ProductionReportRequest['entries'],
    context: OperationsContext,
  ): Promise<unknown>;
  setMenuCatalogSettings(
    operatingSiteId: string,
    changes: {
      dietaryInstructionsEnabled?: boolean | undefined;
      intuitivoEnabled?: boolean | undefined;
    },
    context: OperationsContext,
  ): Promise<unknown>;
  setLabelSettings(input: LabelSettingsUpdateRequest, context: OperationsContext): Promise<unknown>;
  setSurplusConfig(coefficientPercent: number, context: OperationsContext): Promise<unknown>;
  surplusReport(cycleId: string, operatingSiteId?: string | null): Promise<unknown>;
  listProductionStock(cycleId: string, operatingSiteId?: string | null): Promise<unknown[]>;
  setProductionStock(
    cycleId: string,
    operatingSiteId: string,
    entries: readonly { familyName: string; quantityUnits: number; variantName: string }[],
    context: OperationsContext,
  ): Promise<unknown>;
  writeOffSurplus(
    cycleId: string,
    operatingSiteId: string,
    entries: SurplusWriteoffRequest['entries'],
    context: OperationsContext,
  ): Promise<unknown>;
}

interface OperationsContext {
  actorUserId?: string;
  correlationId: string;
  requestId: string;
  source: string;
}

interface AIConfigurationEngine {
  list(): Promise<unknown>;
  upsert(input: AIProviderConfigUpsertRequest, context: AIConfigurationContext): Promise<unknown>;
}

/** Cuántas preguntas al búho puede hacer cada persona por día (BUHO_WORKBENCH_PLAN.md). */
const ASSISTANT_DAILY_LIMIT = 150;

interface AIConfigurationContext {
  actorUserId: string;
  correlationId: string;
  requestId: string;
  source: string;
}

/** Non-AI third-party keys (maps/geocoding). Same shape as AIConfigurationEngine by design. */
interface IntegrationCredentialsEngine {
  list(): Promise<unknown>;
  upsert(
    input: IntegrationCredentialUpsertRequest,
    context: AIConfigurationContext,
  ): Promise<unknown>;
}

interface AuditQueryEngine {
  listEvents(query: {
    action?: string | undefined;
    actorUserId?: string | undefined;
    before?: string | undefined;
    entityId?: string | undefined;
    entityType?: string | undefined;
    limit: number;
  }): Promise<unknown>;
  listFacets(): Promise<unknown>;
}

/**
 * El asistente de la landing. Un árbol de opciones con revisiones, más un contador anónimo por
 * opción: las conversaciones no se guardan, pero qué se pregunta sí se puede saber.
 */
interface AssistantEngine {
  getEditableFlow(): Promise<unknown>;
  getPublishedFlow(): Promise<unknown>;
  getStats(): Promise<{ items: { hits: number; optionKey: string }[] }>;
  publish(context: AssistantContext): Promise<unknown>;
  recordHit(optionKey: string): Promise<void>;
  saveDraft(
    input: { greeting: string; options: unknown[] },
    context: AssistantContext,
  ): Promise<unknown>;
}

interface SurveyEngine {
  createSurvey(input: SurveyCreateRequest, context: SurveyContext): Promise<unknown>;
  getPublicSurvey(token: string): Promise<unknown>;
  getSurvey(surveyId: string): Promise<unknown>;
  getSurveyResults(surveyId: string): Promise<unknown>;
  listSurveys(): Promise<unknown>;
  deleteSurvey(
    surveyId: string,
    context: SurveyContext,
  ): Promise<{ deleted: boolean; responseCount: number }>;
  getSurveyByPublicLink(publicToken: string): Promise<unknown>;
  sendSurvey(surveyId: string, customerId: string, context: SurveyContext): Promise<unknown>;
  setPublicLink(surveyId: string, enabled: boolean, context: SurveyContext): Promise<unknown>;
  submitPublicResponse(
    publicToken: string,
    answers: readonly { questionId: string; value: string | readonly string[] }[],
  ): Promise<unknown>;
  submitSurveyResponse(token: string, answers: SurveySubmitRequest['answers']): Promise<unknown>;
  updateSurvey(
    surveyId: string,
    input: SurveyUpdateRequest,
    context: SurveyContext,
  ): Promise<unknown>;
}

interface SurveyContext {
  actorUserId?: string | undefined;
  correlationId: string;
  requestId: string;
  source: string;
}

interface AssistantContext {
  actorUserId?: string | undefined;
  correlationId: string;
  requestId: string;
  source: string;
}

interface HelpEngine {
  createArticle(input: HelpArticleUpsertRequest, context: HelpContext): Promise<unknown>;
  deleteArticle(id: string, context: HelpContext): Promise<unknown>;
  listAll(): Promise<unknown>;
  listVisible(permissions: readonly string[]): Promise<unknown>;
  updateArticle(
    id: string,
    input: HelpArticleUpsertRequest,
    context: HelpContext,
  ): Promise<unknown>;
}

interface HelpContext {
  actorUserId?: string | undefined;
  correlationId: string;
  requestId: string;
  source: string;
}

interface AIPromptEngine {
  activateVersion(
    taskKey: string,
    versionId: string,
    context: AIConfigurationContext,
  ): Promise<unknown>;
  createVersion(
    taskKey: string,
    input: {
      maxTokens: number;
      preferredProviderKey?: string | undefined;
      systemPrompt: string;
      temperature: number;
    },
    context: AIConfigurationContext,
  ): Promise<unknown>;
  getPromptDetail(taskKey: string): Promise<unknown>;
  listPrompts(): Promise<unknown>;
}

interface AIConversationEngine {
  append(exchange: {
    conversationId?: string | undefined;
    footnote: string;
    message: string;
    pasted?: string | undefined;
    reply: string;
    title: string;
    userId: string;
  }): Promise<string | null>;
  get(userId: string, id: string): Promise<unknown>;
  list(userId: string): Promise<unknown>;
  remove(userId: string, id: string): Promise<boolean>;
}

interface AITaskEngine {
  testProvider(providerKey: string): Promise<unknown>;
  listExecutions(taskKey?: string): Promise<unknown>;
  runTask(
    taskKey: string,
    variables: Record<string, string>,
    context: AIConfigurationContext,
    options?: {
      dailyLimit?: { max: number; taskPrefix: string } | undefined;
      history?: readonly { content: string; role: 'assistant' | 'user' }[] | undefined;
      systemPrefix?: string | undefined;
      systemSuffix?: string | undefined;
      userPrompt?: string | undefined;
    },
  ): Promise<{
    model: string;
    output: unknown;
    promptVersion: number;
    providerKey: string;
    usage: unknown;
  }>;
}

// Doubles as the CMS media upload adapter: same Blob store, same trust boundary (staff-only,
// content-type/size checked before this is ever called), just a different path prefix.
interface AvatarStorageEngine {
  upload(userId: string, bytes: Uint8Array, contentType: string): Promise<{ url: string }>;
  uploadMedia(bytes: Uint8Array, contentType: string): Promise<{ url: string }>;
}

interface UserAdminEngine {
  getDetail(id: string): Promise<unknown>;
  listPermissionsCatalog(): Promise<unknown>;
  listRoles(): Promise<unknown>;
  setPermissionOverrides(
    id: string,
    overrides: UserPermissionOverridesUpdateRequest['overrides'],
    actorUserId: string | undefined,
  ): Promise<unknown>;
  setRoles(
    id: string,
    roleIds: readonly string[],
    actorUserId: string | undefined,
  ): Promise<unknown>;
  setStatus(id: string, active: boolean): Promise<unknown>;
}

interface AccessTokenRedeemOutcome {
  ok: boolean;
  reason?: string;
  session?: LoginResult;
}

interface AccessTokenEngine {
  issue(
    input: AccessTokenIssueRequest,
    createdByUserId: string | undefined,
  ): Promise<{ expiresAt: Date; id: string; token: string }>;
  list(operatingSiteId: string | undefined): Promise<unknown>;
  redeem(token: string, displayName: string | undefined): Promise<AccessTokenRedeemOutcome>;
  revoke(id: string): Promise<void>;
}

interface CmsContext {
  actorUserId?: string | undefined;
  correlationId: string;
  requestId: string;
  source: string;
}

interface CmsEngine {
  createPage(input: PageCreateRequest, context: CmsContext): Promise<unknown>;
  getPageDetail(slug: string): Promise<unknown>;
  getPublicPage(slug: string): Promise<unknown>;
  listMediaAssets(): Promise<unknown>;
  listPages(): Promise<unknown>;
  listRevisions(slug: string): Promise<unknown>;
  publish(slug: string, revisionId: string, context: CmsContext): Promise<unknown>;
  recordMediaAsset(
    input: { contentType: string; label: string | undefined; url: string },
    uploadedByUserId: string | undefined,
  ): Promise<unknown>;
  saveDraft(slug: string, sections: PageSection[], context: CmsContext): Promise<unknown>;
}

interface MessagingContext {
  actorUserId?: string | undefined;
  correlationId: string;
  requestId: string;
  source: string;
}

interface MessagingEngine {
  createAccount(
    input: { label: string; phoneNumberId: string; [key: string]: unknown },
    context: MessagingContext,
  ): Promise<unknown>;
  getConversationMessages(conversationId: string): Promise<unknown>;
  handleInboundEvent(
    payload: Record<string, unknown>,
  ): Promise<{ deduped: boolean; routed?: boolean }>;
  listAccounts(): Promise<unknown>;
  listConversations(): Promise<unknown>;
  sendMessage(conversationId: string, body: string, context: MessagingContext): Promise<unknown>;
  updateAccount(
    id: string,
    input: Record<string, unknown>,
    context: MessagingContext,
  ): Promise<unknown>;
  verifyChallenge(
    mode: string | null,
    token: string | null,
    challenge: string | null,
  ): string | null;
  verifySignature(rawBody: string, signatureHeader: string | null): boolean;
}

interface CalendarContext {
  actorUserId?: string | undefined;
  correlationId: string;
  requestId: string;
  source: string;
}

interface FeedContext {
  actorUserId?: string | undefined;
  canModerate: boolean;
  correlationId: string;
  requestId: string;
  source: string;
}

interface DeliveryContext {
  actorUserId?: string | undefined;
  correlationId: string;
  requestId: string;
  source: string;
}

interface DeliveryEngine {
  createRoute(
    operatingSiteId: string,
    deliveryDate: string,
    label: string | undefined,
    context: DeliveryContext,
    geographicZoneId?: string | readonly string[],
  ): Promise<unknown>;
  deleteRoute(routeId: string, context: DeliveryContext): Promise<unknown>;
  createRoutesFromRun?(
    runId: string,
    input: { count?: number | undefined; mode: 'by_zone' | 'single' | 'split' },
    context: DeliveryContext,
  ): Promise<unknown>;
  routableDates(
    operatingSiteId: string,
    geographicZoneId?: string | readonly string[],
  ): Promise<{ deliveryDate: string; geocoded: number; routed: number; total: number }[]>;
  getRouteDetail(routeId: string): Promise<unknown>;
  listRoutes(operatingSiteId?: string, range?: { from?: string; to?: string }): Promise<unknown>;
  publishRoute(routeId: string, context: DeliveryContext): Promise<unknown>;
  issueRouteLink(
    routeId: string,
    ttlHours: number,
    context: DeliveryContext,
  ): Promise<{ expiresAt: Date; token: string }>;
  revokeRouteLink(routeId: string, context: DeliveryContext): Promise<unknown>;
  routeSheetByToken(token: string): Promise<unknown>;
  routeProgress(routeId: string): Promise<unknown>;
  reportFailedByToken(
    token: string,
    stopId: string,
    cancellationReasonId: string,
    context: DeliveryContext,
  ): Promise<unknown>;
  triggerMessageByToken(
    token: string,
    stopId: string,
    action: 'ON_MY_WAY' | 'AT_ADDRESS' | 'DELIVERED_THANKS',
    context: DeliveryContext,
  ): Promise<{ reason?: string; sent: boolean }>;
  confirmStopByToken(
    token: string,
    stopId: string,
    input: { collected: boolean; note?: string | undefined },
    context: DeliveryContext,
  ): Promise<unknown>;
  reorderStops(routeId: string, orderedStopIds: readonly string[]): Promise<unknown>;
  availableOrders?(routeId: string): Promise<unknown>;
  addStops?(
    routeId: string,
    orderIds: readonly string[],
    context: DeliveryContext,
  ): Promise<unknown>;
  removeStop?(routeId: string, stopId: string, context: DeliveryContext): Promise<unknown>;
  routeSite?(routeId: string): Promise<string>;
  setRouteEndpoints?(
    routeId: string,
    input: {
      departureTime?: string | null | undefined;
      end?: { address: string; latitude: number; longitude: number } | null | undefined;
      start?: { address: string; latitude: number; longitude: number } | null | undefined;
    },
  ): Promise<unknown>;
  triggerMessage(
    stopId: string,
    action: 'ON_MY_WAY' | 'AT_ADDRESS' | 'DELIVERED_THANKS',
    context: DeliveryContext,
  ): Promise<{ reason?: string; sent: boolean }>;
  reportFailedDelivery(
    stopId: string,
    cancellationReasonId: string,
    actorUserId: string | undefined,
    context: DeliveryContext,
  ): Promise<unknown>;
  updateStopStatus(
    stopId: string,
    status: 'pending' | 'en_route' | 'at_address' | 'delivered' | 'skipped',
    actorUserId: string | undefined,
    context: DeliveryContext,
  ): Promise<unknown>;
}

interface PaymentsContext {
  actorUserId?: string | undefined;
  correlationId: string;
  requestId: string;
  source: string;
}

interface PaymentsEngine {
  dashboard(operatingSiteId?: string): Promise<unknown>;
  listByStatus(status?: string): Promise<unknown>;
  listPaymentMethods(): Promise<unknown>;
  listUnsettledCollections(collectedByUserId?: string): Promise<unknown>;
  updatePaymentMethods(
    methods: readonly { active: boolean; code: string; displayName: string; isCash: boolean }[],
    context: PaymentsContext,
  ): Promise<unknown>;
  listTransferReconciliations(orderId: string): Promise<unknown>;
  reconcileTransfer(
    input: {
      amountMinor: number;
      notes?: string | undefined;
      operationCode: string;
      orderId: string;
      receiptExpiresAt?: Date | undefined;
      receiptUrl?: string | undefined;
    },
    context: PaymentsContext,
  ): Promise<unknown>;
  recordCollection(
    orderId: string,
    amountMinor: number,
    method: string,
    context: PaymentsContext,
  ): Promise<unknown>;
  settleCollection(
    collectionId: string,
    receivedByUserId: string,
    context: PaymentsContext,
  ): Promise<unknown>;
}

interface BackupEngine {
  exportBackup(options: {
    cycleId?: string | undefined;
    operatingSiteId?: string | undefined;
    parts: readonly string[];
  }): Promise<{ data: Record<string, unknown[]>; manifest: unknown }>;
  restoreBackup(
    paquete: {
      data: Record<string, unknown[]>;
      manifest: { appVersion: string; generatedAt: string; schemaVersion: string };
    },
    options: { dryRun: boolean; mode: 'faltantes' | 'reemplazar' },
    context: {
      actorUserId?: string | undefined;
      correlationId: string;
      requestId: string;
      source: string;
    },
  ): Promise<unknown>;
}

interface CreateAppOptions {
  aiConfiguration?: AIConfigurationEngine;
  aiConversations?: AIConversationEngine;
  aiPrompts?: AIPromptEngine;
  aiTasks?: AITaskEngine;
  appOrigin: string;
  accessTokens?: AccessTokenEngine;
  auditQuery?: AuditQueryEngine;
  /** Descarga del respaldo en JSON. Opcional: sin esto configurado el endpoint responde 500. */
  backups?: BackupEngine;
  assistant?: AssistantEngine;
  surveys?: SurveyEngine;
  help?: HelpEngine;
  avatarStorage?: AvatarStorageEngine;
  cookieSameSite: 'Lax' | 'None';
  chat?: ChatEngine;
  chatRetentionDays?: number | undefined;
  cms?: CmsEngine;
  cronSecret?: string | undefined;
  /** Secreto con el que firma el Google Apps Script los mails que manda. */
  inboundEmailSecret?: string | undefined;
  /** Los mails de pedidos que llegan solos, pendientes de revisión. */
  inboundEmails?:
    | {
        claim: (id: string) => Promise<void>;
        get: (id: string) => Promise<{
          body: string;
          fromAddress: string;
          id: string;
          orderIds: unknown;
          parsed: unknown;
          receivedAt: string;
          status: string;
          subject: string;
        } | null>;
        list: (
          statuses: readonly (
            'approved' | 'discarded' | 'inquiry' | 'pending' | 'processing' | 'unreadable'
          )[],
          limit: number,
        ) => Promise<
          {
            fromAddress: string;
            id: string;
            parsed: unknown;
            receivedAt: string;
            status: string;
            subject: string;
          }[]
        >;
        overview: () => Promise<{ lastReceivedAt: string | null; pending: number }>;
        /** El seguimiento del script de Gmail (2026-11-11). Opcionales: los tests viejos no los traen. */
        recordRejection?: (reason: 'firma' | 'formato') => Promise<void>;
        recordRun?: (input: {
          durationMs: number;
          duplicates: number;
          error: string | null;
          failed: number;
          found: number;
          quietRuns: number;
          ranAt: Date;
          scriptVersion: string;
          sentNew: number;
        }) => Promise<void>;
        tracking?: () => Promise<z.infer<typeof SystemStatusResponseSchema>['inbound']>;
        release: (id: string) => Promise<void>;
        resolve: (
          id: string,
          status: 'approved' | 'discarded',
          orderIds: readonly string[],
          actorUserId: string,
        ) => Promise<void>;
        store: (
          input: {
            body: string;
            fromAddress: string;
            gmailMessageId: string;
            receivedAt: Date;
            subject: string;
          },
          parsed: unknown,
          status: 'inquiry' | 'pending' | 'unreadable',
        ) => Promise<{ id: string | null; stored: boolean }>;
      }
    | undefined;
  /** Un `select 1` contra la base, para que el cron diario sirva también de canario. */
  databasePing?: (() => Promise<void>) | undefined;
  /** Una petición al proyecto de Supabase: dice si responde, no evita que lo pausen. */
  supabasePing?: (() => Promise<{ detail: string; ok: boolean }>) | undefined;
  /** Copia a la base paralela los eventos de auditoría pendientes y dice cuántos copió. */
  auditMirror?:
    | {
        lastMirroredAt: () => Promise<{ at: Date | null; detail: string; ok: boolean }>;
        sync: () => Promise<{ copied: number; detail: string; ok: boolean }>;
      }
    | undefined;
  /** "Mi perfil": desde cuándo, roles, formas de entrar y actividad de la cuenta (2026-12-05). */
  accountSummary?: { forUser: (userId: string) => Promise<unknown> } | undefined;
  /** Errores del servidor y mapa de tablas, para el panel de estado. */
  system?:
    | {
        countErrorsSince: (since: Date) => Promise<number>;
        listErrors: (limit: number) => Promise<unknown[]>;
        recordError: (input: {
          errorName: string;
          message: string;
          method: string;
          path: string;
          requestId: string;
          status: number;
        }) => Promise<void>;
        tableMap: () => Promise<unknown[]>;
      }
    | undefined;
  /** Una escritura contra la base de Supabase, que es lo único que cuenta como actividad. */
  supabaseTouch?: (() => Promise<{ detail: string; ok: boolean }>) | undefined;
  credentials: CredentialLogin;
  delivery?: DeliveryEngine;
  geography?: GeographyEngine;
  emailSender?: EmailSender | undefined;
  integrationCredentials?: IntegrationCredentialsEngine;
  logger: Logger;
  messaging?: MessagingEngine;
  oauth?: OAuthLogin;
  userProvisioner?: {
    provision(input: {
      actorUserId?: string | undefined;
      displayName: string;
      email: string;
      operatingSiteId?: string | undefined;
      password?: string | undefined;
      roleKey: string;
      source?: string | undefined;
    }): Promise<unknown>;
    resetPassword(input: {
      actorUserId?: string | undefined;
      password?: string | undefined;
      source?: string | undefined;
      userId: string;
    }): Promise<{ password: string }>;
  };
  passwordReset?: {
    changeOwn(input: {
      currentPassword: string;
      exceptSessionId: string;
      newPassword: string;
      userId: string;
    }): Promise<void>;
    consume(token: string, newPassword: string): Promise<{ userId: string }>;
    issueForUser(
      userId: string,
      context: { actorUserId: string; correlationId: string; requestId: string; source: string },
    ): Promise<{ displayName: string; expiresAt: Date; token: string }>;
    request(email: string): Promise<{
      displayName: string;
      email: string;
      expiresAt: Date;
      token: string;
    } | null>;
  };
  appearance?: {
    get(userId: string): Promise<{
      fontKey: string | null;
      newCustomerIsNew: boolean | null;
      textScale: string | null;
      theme: string | null;
    }>;
    save(
      userId: string,
      input: {
        fontKey?: string | null | undefined;
        newCustomerIsNew?: boolean | null | undefined;
        textScale?: string | null | undefined;
        theme?: string | null | undefined;
      },
    ): Promise<{
      fontKey: string | null;
      newCustomerIsNew: boolean | null;
      textScale: string | null;
      theme: string | null;
    }>;
  };
  dashboardLayout?: {
    get(userId: string): Promise<string[] | null>;
    reset(userId: string): Promise<void>;
    save(userId: string, widgets: readonly string[]): Promise<string[]>;
  };
  feed?: {
    createPost(
      input: {
        body: string;
        operatingSiteId?: string | null | undefined;
        pinnedUntil?: Date | null | undefined;
        tag: FeedTag;
      },
      context: FeedContext,
    ): Promise<{ id: string }>;
    deletePost(postId: string, context: FeedContext): Promise<void>;
    listPosts(input: {
      before?: Date | undefined;
      limit?: number | undefined;
      operatingSiteId?: string | null | undefined;
      viewerUserId: string;
    }): Promise<unknown[]>;
    markRead(postId: string, userId: string, acknowledge: boolean): Promise<void>;
    readers(postId: string): Promise<unknown>;
    setPinned(postId: string, pinnedUntil: Date | null, context: FeedContext): Promise<void>;
    unreadCount(viewerUserId: string, operatingSiteId?: string | null): Promise<number>;
    listReplies(postId: string): Promise<unknown[]>;
    addReply(postId: string, body: string, context: FeedContext): Promise<{ id: string }>;
    deleteReply(replyId: string, context: FeedContext): Promise<void>;
    setReaction(postId: string, userId: string, on: boolean): Promise<void>;
    hiddenCards(userId: string): Promise<string[]>;
    tips(input: {
      operatingSiteId?: string | null;
      permissions: readonly string[];
    }): Promise<{ href: string; key: string; text: string }[]>;
    setCardHidden(userId: string, cardKey: string, hiddenUntil: Date | null): Promise<void>;
    updatePost(
      postId: string,
      input: { body?: string | undefined; tag?: FeedTag | undefined },
      context: FeedContext,
    ): Promise<void>;
  };
  calendar?: {
    createReminder(
      input: CalendarReminderCreateRequest,
      context: CalendarContext,
    ): Promise<unknown>;
    deleteReminder(reminderId: string, context: CalendarContext): Promise<void>;
    listEvents(input: {
      from: string;
      operatingSiteId?: string | null | undefined;
      to: string;
      viewerUserId: string;
    }): Promise<unknown>;
    setReminderDone(reminderId: string, done: boolean, context: CalendarContext): Promise<void>;
  };
  customerOAuth?: OAuthLogin;
  /** Issues and consumes the email sign-in links. */
  customerLogin?: {
    consume(token: string): Promise<{ emailNormalized: string } | null>;
    requestLogin(email: string): Promise<{ expiresAt: Date; token: string } | null>;
  };
  /** Turns a proven address into a customer session, provisioning the customer if new. */
  customerEmailLogin?: (emailNormalized: string, requestId: string) => Promise<LoginResult>;
  operations?: OperationsEngine;
  payments?: PaymentsEngine;
  sessions: SessionAuthenticator;
  secureCookies: boolean;
  userAdmin?: UserAdminEngine;
  users: UserDirectory;
  version: string;
}

export const SESSION_COOKIE_NAME = 'verdeo_session';
export const SITE_SCOPE_HEADER = 'x-verdeo-site';
// Messages live 30 days (ADR-032); the runtime overrides this from configuration.
const DEFAULT_CHAT_RETENTION_DAYS = 30;

function statusForCode(code: ApiErrorCode): 400 | 401 | 403 | 404 | 409 | 429 | 500 | 503 {
  const statuses: Record<ApiErrorCode, 400 | 401 | 403 | 404 | 409 | 429 | 500 | 503> = {
    BAD_REQUEST: 400,
    UNAUTHENTICATED: 401,
    FORBIDDEN: 403,
    NOT_FOUND: 404,
    CONFLICT: 409,
    RATE_LIMITED: 429,
    SERVICE_UNAVAILABLE: 503,
    INTERNAL_ERROR: 500,
  };
  return statuses[code];
}

/** Cuánto guarda el navegador el permiso de CORS: dos horas, el máximo que respeta Chrome. */
export const CORS_PREFLIGHT_MAX_AGE_S = 7200;

export function createApp(options: CreateAppOptions) {
  const requestStats = new RequestStats();
  const processStartedAt = new Date().toISOString();
  const app = new Hono<{ Variables: AppVariables }>();
  const operations = options.operations;

  const requireOperations = () => {
    if (!operations) throw new Error('Operations engine is not configured');
    return operations;
  };

  const chat = options.chat;

  const requireChat = () => {
    if (!chat) throw new Error('Chat engine is not configured');
    return chat;
  };

  const chatContext = (context: Context<{ Variables: AppVariables }>): ChatContext => ({
    actorUserId: context.get('session').userId,
    correlationId: context.get('requestId'),
    requestId: context.get('requestId'),
    source: 'api',
  });

  const geography = options.geography;

  const requireGeography = () => {
    if (!geography) throw new Error('Geography engine is not configured');
    return geography;
  };

  const avatarStorage = options.avatarStorage;

  const requireAvatarStorage = () => {
    if (!avatarStorage) throw new Error('Avatar storage is not configured');
    return avatarStorage;
  };

  const userAdmin = options.userAdmin;

  const requireUserAdmin = () => {
    if (!userAdmin) throw new Error('User admin engine is not configured');
    return userAdmin;
  };

  const accessTokens = options.accessTokens;

  const requireAccessTokens = () => {
    if (!accessTokens) throw new Error('Access token engine is not configured');
    return accessTokens;
  };

  const cms = options.cms;

  const requireCms = () => {
    if (!cms) throw new Error('CMS engine is not configured');
    return cms;
  };

  const messaging = options.messaging;

  const requireMessaging = () => {
    if (!messaging) throw new Error('Messaging engine is not configured');
    return messaging;
  };

  const messagingContext = (context: Context<{ Variables: AppVariables }>): MessagingContext => ({
    actorUserId: context.get('session')?.userId,
    correlationId: context.get('requestId'),
    requestId: context.get('requestId'),
    source: 'api',
  });

  const delivery = options.delivery;

  const requireDelivery = () => {
    if (!delivery) throw new Error('Delivery engine is not configured');
    return delivery;
  };

  const deliveryContext = (context: Context<{ Variables: AppVariables }>): DeliveryContext => ({
    actorUserId: context.get('session')?.userId,
    correlationId: context.get('requestId'),
    requestId: context.get('requestId'),
    source: 'api',
  });

  const feedContext = (context: Context<{ Variables: AppVariables }>): FeedContext => ({
    actorUserId: context.get('session')?.userId,
    canModerate: context.get('session')?.permissions.includes('feed.moderate') ?? false,
    correlationId: context.get('requestId'),
    requestId: context.get('requestId'),
    source: 'api',
  });

  const requireFeed = () => {
    if (!options.feed) throw new Error('Feed engine is not configured');
    return options.feed;
  };

  const calendarContext = (context: Context<{ Variables: AppVariables }>): CalendarContext => ({
    actorUserId: context.get('session')?.userId,
    correlationId: context.get('requestId'),
    requestId: context.get('requestId'),
    source: 'api',
  });

  const payments = options.payments;

  const requirePayments = () => {
    if (!payments) throw new Error('Payments engine is not configured');
    return payments;
  };

  /**
   * Los medios de pago configurados y activos, para normalizar lo que llega escrito a mano.
   * Sin motor de pagos (algunas pruebas) no hay contra qué normalizar y se deja pasar.
   */
  const activePaymentMethods = async (): Promise<
    readonly { code: string; displayName: string }[] | null
  > => {
    if (!payments) return null;
    const items = (await payments.listPaymentMethods()) as readonly {
      active: boolean;
      code: string;
      displayName: string;
    }[];
    // Una importación no regala pedidos: "Sin pago" se elige a mano, con su motivo.
    return items.filter((method) => method.active && !isNoCharge(method.code));
  };

  const paymentsContext = (context: Context<{ Variables: AppVariables }>): PaymentsContext => ({
    actorUserId: context.get('session')?.userId,
    correlationId: context.get('requestId'),
    requestId: context.get('requestId'),
    source: 'api',
  });

  const auditQuery = options.auditQuery;

  const requireAuditQuery = () => {
    if (!auditQuery) throw new Error('Audit query engine is not configured');
    return auditQuery;
  };

  const surveys = options.surveys;

  const requireSurveys = () => {
    if (!surveys) throw new Error('Survey engine is not configured');
    return surveys;
  };

  const requireAssistant = () => {
    if (!options.assistant) throw new Error('Assistant engine is not configured');
    return options.assistant;
  };

  const assistantContext = (context: Context<{ Variables: AppVariables }>): AssistantContext => ({
    actorUserId: context.get('session')?.userId,
    correlationId: context.get('requestId'),
    requestId: context.get('requestId'),
    source: 'api',
  });

  const surveyContext = (context: Context<{ Variables: AppVariables }>): SurveyContext => ({
    actorUserId: context.get('session')?.userId,
    correlationId: context.get('requestId'),
    requestId: context.get('requestId'),
    source: 'api',
  });

  const help = options.help;

  const requireHelp = () => {
    if (!help) throw new Error('Help engine is not configured');
    return help;
  };

  const helpContext = (context: Context<{ Variables: AppVariables }>): HelpContext => ({
    actorUserId: context.get('session')?.userId,
    correlationId: context.get('requestId'),
    requestId: context.get('requestId'),
    source: 'api',
  });

  const aiPrompts = options.aiPrompts;

  const requireAiPrompts = () => {
    if (!aiPrompts) throw new Error('AI prompt engine is not configured');
    return aiPrompts;
  };

  const aiTasks = options.aiTasks;

  const requireAiTasks = () => {
    if (!aiTasks) throw new Error('AI task engine is not configured');
    return aiTasks;
  };

  const aiEngineContext = (
    context: Context<{ Variables: AppVariables }>,
  ): AIConfigurationContext => ({
    actorUserId: context.get('session').userId,
    correlationId: context.get('requestId'),
    requestId: context.get('requestId'),
    source: 'api',
  });

  // The client sends its selected operation, but membership is resolved server-side and intersected
  // with it. An operation the session cannot reach answers 403, never an empty list (ADR-031).
  const resolveScopeSelection = async (
    context: Context<{ Variables: AppVariables }>,
    next: () => Promise<void>,
  ) => {
    const session = context.get('session');
    const scope = await requireGeography().resolveScope(
      session.userId,
      session.permissions.includes('sites.access_all'),
    );
    const requested = context.req.header(SITE_SCOPE_HEADER)?.trim();

    if (!requested || requested.toLowerCase() === 'global') {
      /*
       * Sin ninguna ciudad asignada y sin poder ver todas, no hay operación que usar (2026-12-08).
       *
       * El "default" de una cuenta así es null, y null es justamente "todas las ciudades": las
       * cuentas de operador sin ciudad veían los datos de todas, sin selector. Se corta con un
       * mensaje que dice qué hacer, en vez de abrir lo que no le corresponde.
       */
      if (!scope.canSelectGlobal && !scope.defaultSiteId) {
        const code: ApiErrorCode = 'FORBIDDEN';
        return context.json(
          {
            error: {
              code,
              message:
                'Tu usuario no tiene ninguna ciudad asignada. Pedile a un administrador que te asigne una en Panel de control → Usuarios.',
              requestId: context.get('requestId'),
            },
          },
          statusForCode(code),
        );
      }
      // No explicit selection never widens access: global only for sessions allowed to use it,
      // otherwise the session's own default operation.
      context.set('scope', {
        operatingSiteId: scope.canSelectGlobal ? null : scope.defaultSiteId,
      });
      await next();
      return;
    }

    if (!scope.sites.some((site) => site.id === requested)) return forbidden(context);

    context.set('scope', { operatingSiteId: requested });
    await next();
  };

  /**
   * La ciudad efectiva de una consulta que la recibe por parámetro, cruzada con las del usuario.
   *
   * El middleware de arriba resuelve esto para pedidos, clientes, producción y zonas. Cinco
   * endpoints quedaban afuera y tomaban `operatingSiteId` tal como venía del navegador: alguien con
   * permiso de lectura y acceso a una sola ciudad podía leer las otras cambiando un parámetro.
   *
   * Sin ciudad pedida vale lo mismo que en el middleware: global sólo para quien puede, y si no, su
   * ciudad por defecto. Una ciudad que la sesión no alcanza responde 403 y no una lista vacía: la
   * lista vacía se lee como "no hay datos" y esconde que faltaba permiso.
   */
  const resolveSiteQuery = async (
    context: Context<{ Variables: AppVariables }>,
    requested?: string,
  ): Promise<{ operatingSiteId: string | null } | null> => {
    const session = context.get('session');
    const scope = await requireGeography().resolveScope(
      session.userId,
      session.permissions.includes('sites.access_all'),
    );
    const wanted = (requested ?? context.req.header(SITE_SCOPE_HEADER))?.trim();
    if (!wanted || wanted.toLowerCase() === 'global') {
      return { operatingSiteId: scope.canSelectGlobal ? null : scope.defaultSiteId };
    }
    if (!scope.sites.some((site) => site.id === wanted)) return null;
    return { operatingSiteId: wanted };
  };

  const scoped = <T>(context: Context<{ Variables: AppVariables }>, input: T): ScopedInput<T> => ({
    ...input,
    operatingSiteId: context.get('scope')?.operatingSiteId ?? null,
  });

  const geographyContext = (context: Context<{ Variables: AppVariables }>): GeographyContext => ({
    actorUserId: context.get('session')?.userId,
    correlationId: context.get('requestId'),
    requestId: context.get('requestId'),
    source: 'api',
  });

  const cmsContext = (context: Context<{ Variables: AppVariables }>): CmsContext => ({
    actorUserId: context.get('session')?.userId,
    correlationId: context.get('requestId'),
    requestId: context.get('requestId'),
    source: 'api',
  });

  const operationsContext = (context: Context<{ Variables: AppVariables }>): OperationsContext => ({
    actorUserId: context.get('session')?.userId,
    correlationId: context.get('requestId'),
    requestId: context.get('requestId'),
    source: 'api',
  });

  const contractValue = (value: unknown): unknown => JSON.parse(JSON.stringify(value)) as unknown;

  const setSessionCookie = (context: Context, login: LoginResult) => {
    setCookie(context, SESSION_COOKIE_NAME, login.token, {
      expires: login.expiresAt,
      httpOnly: true,
      path: '/',
      sameSite: options.cookieSameSite,
      secure: options.secureCookies || options.cookieSameSite === 'None',
    });
  };

  const forbidden = (context: Context<{ Variables: AppVariables }>) => {
    const code: ApiErrorCode = 'FORBIDDEN';
    return context.json(
      {
        error: {
          code,
          message: 'No tenés permiso para realizar esta acción.',
          requestId: context.get('requestId'),
        },
      },
      statusForCode(code),
    );
  };

  const badRequest = (
    context: Context<{ Variables: AppVariables }>,
    message: string,
    details?: unknown,
  ) => {
    const code: ApiErrorCode = 'BAD_REQUEST';
    return context.json(
      {
        error: {
          code,
          ...(details === undefined ? {} : { details }),
          message,
          requestId: context.get('requestId'),
        },
      },
      statusForCode(code),
    );
  };

  const requireAuthentication = async (
    context: Context<{ Variables: AppVariables }>,
    next: () => Promise<void>,
  ) => {
    const token = getCookie(context as Context, SESSION_COOKIE_NAME);
    const session = token ? await options.sessions.authenticate(token) : null;

    if (!session) {
      const code: ApiErrorCode = 'UNAUTHENTICATED';
      return context.json(
        {
          error: {
            code,
            message: 'Necesitás iniciar sesión.',
            requestId: context.get('requestId'),
          },
        },
        statusForCode(code),
      );
    }

    context.set('session', session);
    await next();
  };

  app.use('*', async (context, next) => {
    const startedAt = performance.now();
    const requestId = createRequestId(context.req.header('x-request-id'));
    const logger = options.logger.child({ requestId });

    context.set('requestId', requestId);
    context.set('logger', logger);
    context.header('x-request-id', requestId);

    await next();

    const duration = Math.round(performance.now() - startedAt);
    requestStats.record(duration);
    logger.info({
      duration,
      event: 'http.request.completed',
      method: context.req.method,
      path: context.req.path,
      status: context.res.status,
    });
  });
  /*
   * La web y la API están en dominios distintos y cada consulta lleva `x-verdeo-site`, así que el
   * navegador pregunta antes con un OPTIONS, y cada OPTIONS es una invocación que se paga. Sin
   * `maxAge` Chrome guarda la respuesta cinco segundos: casi cada consulta costaba dos. Con dos
   * horas (el tope de Chrome) se pregunta una vez por dirección (2026-11-20).
   */
  app.use(
    '*',
    cors({ credentials: true, maxAge: CORS_PREFLIGHT_MAX_AGE_S, origin: options.appOrigin }),
  );

  app.get('/health', (context) => {
    const payload = HealthResponseSchema.parse({
      service: 'verdeo-api',
      status: 'ok',
      timestamp: new Date().toISOString(),
      version: options.version,
    });
    return context.json(payload);
  });

  app.get('/api/v1/config/public', (context) =>
    context.json({ locale: 'es-AR', productName: 'Verdeo SCA' }),
  );

  // Public site directory for the guest city selector. Names and slugs only: no contact data,
  // no counts, nothing an operator configured as internal.
  app.get('/api/v1/public/operating-sites', async (context) => {
    const sites = await requireGeography().listSites();
    const items = (sites as readonly { active: boolean; displayName: string; slug: string }[])
      .filter((site) => site.active)
      .map((site) => ({ displayName: site.displayName, slug: site.slug }));
    return context.json(PublicOperatingSiteListResponseSchema.parse({ items }));
  });

  // Zone picker for the "mi cuenta" saved-address form — a customer needs to name the same
  // mandatory operational anchor (ADR-031) staff addresses carry, without ever seeing the
  // staff-only fields (manager name, WhatsApp/phone overrides) a zone otherwise carries.
  app.get('/api/v1/public/operating-sites/:slug/zones', async (context) => {
    const slug = context.req.param('slug');
    const sites = (await requireGeography().listSites()) as readonly {
      active: boolean;
      id: string;
      slug: string;
    }[];
    const site = sites.find((candidate) => candidate.active && candidate.slug === slug);
    if (!site) {
      const code: ApiErrorCode = 'NOT_FOUND';
      return context.json(
        {
          error: { code, message: 'Operación no encontrada.', requestId: context.get('requestId') },
        },
        statusForCode(code),
      );
    }
    const zones = (await requireGeography().listZones(site.id)) as readonly {
      active: boolean;
      displayName: string;
      id: string;
    }[];
    return context.json({
      items: zones
        .filter((zone) => zone.active)
        .map((zone) => ({ displayName: zone.displayName, id: zone.id })),
    });
  });

  app.get('/api/v1/public/menu/current', async (context) => {
    // A visitor's city selects which published revision they see; without one, the global master.
    const requestedSlug = context.req.query('site')?.trim();
    const sites = requestedSlug
      ? ((await requireGeography().listSites()) as readonly {
          active: boolean;
          id: string;
          slug: string;
        }[])
      : [];
    const site = sites.find((candidate) => candidate.active && candidate.slug === requestedSlug);
    const menu = await requireOperations().currentPublishedMenu(site?.id ?? null);
    if (!menu) {
      const code: ApiErrorCode = 'NOT_FOUND';
      return context.json(
        {
          error: {
            code,
            message: 'Todavía no hay un menú semanal publicado.',
            requestId: context.get('requestId'),
          },
        },
        statusForCode(code),
      );
    }
    return context.json(MenuListResponseSchema.parse({ items: [contractValue(menu)] }).items[0]);
  });

  /*
   * Los métodos de pago que el formulario público ofrece.
   *
   * Sin esto, "Medio de pago" era un campo de texto libre y cada quien escribía lo que quería:
   * "transf", "Transferencia", "efvo". Después eso hay que conciliarlo a mano, y el mismo pedido
   * dice una cosa distinta según quién lo cargó. Público a propósito —quien pide no tiene sesión— y
   * sólo los activos, con lo que hace falta para mostrarlos: acá no hay nada sensible.
   */
  // "Sin pago" es del equipo: la página pública y el asistente no lo ofrecen. El panel lo pide.
  app.get('/api/v1/public/payment-methods', async (context) => {
    const withInternal = context.req.query('internos') === '1';
    const items = (await requirePayments().listPaymentMethods()) as readonly {
      active: boolean;
      code: string;
      displayName: string;
      isCash: boolean;
      sortOrder: number;
    }[];
    return context.json({
      items: items
        .filter((method) => method.active && (withInternal || !isNoCharge(method.code)))
        .map(({ code, displayName, isCash, sortOrder }) => ({
          code,
          displayName,
          isCash,
          sortOrder,
        })),
    });
  });

  /*
   * Qué campos pide el formulario de pedidos, para la ciudad que se esté usando.
   *
   * Público porque el formulario público no tiene sesión, y sin permiso porque no hay nada que
   * proteger: dice si se pregunta o no por indicaciones alimentarias. Lo consultan también las
   * pantallas internas, que no siempre tienen `production.read` para leer la pantalla de Ajustes.
   *
   * Sin ciudad —o con una que no existe— responde que no se piden. Es lo mismo que hace el ajuste
   * por defecto, y ante la duda es preferible no pedir un dato de más.
   */
  app.get('/api/v1/public/order-form-settings', async (context) => {
    const slug = context.req.query('site')?.trim();
    const siteId = context.req.query('siteId')?.trim();
    const sites = (await requireGeography().listSites()) as readonly {
      active: boolean;
      id: string;
      slug: string;
    }[];
    const site = sites.find(
      (candidate) =>
        candidate.active && (siteId ? candidate.id === siteId : candidate.slug === slug),
    );
    const settings = (await requireOperations().listMenuCatalogSettings()) as readonly {
      dietaryInstructionsEnabled: boolean;
      operatingSiteId: string;
    }[];
    const found = site
      ? settings.find((row) => row.operatingSiteId === site.id)?.dietaryInstructionsEnabled
      : undefined;
    return context.json({ dietaryInstructionsEnabled: found ?? false });
  });

  app.get('/api/v1/public/pages/:slug', async (context) => {
    const slug = context.req.param('slug');
    const page = await requireCms().getPublicPage(slug);
    if (!page) {
      const code: ApiErrorCode = 'NOT_FOUND';
      return context.json(
        { error: { code, message: 'Página no encontrada.', requestId: context.get('requestId') } },
        statusForCode(code),
      );
    }
    return context.json(PagePublicResponseSchema.parse(contractValue(page)));
  });

  app.post('/api/v1/public/orders', async (context) => {
    const input = PublicOrderCreateRequestSchema.safeParse(
      await context.req.json().catch(() => null),
    );
    if (!input.success) {
      const code: ApiErrorCode = 'BAD_REQUEST';
      return context.json(
        {
          error: {
            code,
            details: input.error.issues,
            message: 'Revisá los datos del pedido.',
            requestId: context.get('requestId'),
          },
        },
        statusForCode(code),
      );
    }
    const requestId = context.get('requestId');
    const order = await requireOperations().createPublicOrder(input.data, {
      correlationId: requestId,
      requestId,
      source: 'public-web',
    });
    return context.json(OrderSchema.parse(contractValue(order)), 201);
  });

  // Public order tracking ("seguimiento" — CMS_AND_PUBLIC_WEB.md). A generic 404 covers both "no
  // such order" and "contact doesn't match", same anti-enumeration posture as the login endpoints.
  app.post('/api/v1/public/orders/track', async (context) => {
    const input = PublicOrderTrackRequestSchema.safeParse(
      await context.req.json().catch(() => null),
    );
    if (!input.success) {
      const code: ApiErrorCode = 'BAD_REQUEST';
      return context.json(
        {
          error: {
            code,
            details: input.error.issues,
            message: 'Ingresá el número de pedido y el contacto usado al pedir.',
            requestId: context.get('requestId'),
          },
        },
        statusForCode(code),
      );
    }
    const found = (await requireOperations().trackPublicOrder(
      input.data.publicNumber,
      input.data.contact,
    )) as {
      history: { createdAt: Date; toStatus: string }[];
      order: Record<string, unknown>;
    } | null;
    if (!found) {
      const code: ApiErrorCode = 'NOT_FOUND';
      return context.json(
        {
          error: {
            code,
            message: 'No encontramos un pedido con esos datos.',
            requestId: context.get('requestId'),
          },
        },
        statusForCode(code),
      );
    }
    const payload = PublicOrderTrackResponseSchema.parse(
      contractValue({
        currency: found.order.currency,
        deliveryAddress: found.order.deliveryAddress,
        deliveryDate: found.order.deliveryDate,
        history: found.history.map((entry) => ({ at: entry.createdAt, status: entry.toStatus })),
        items: found.order.items,
        notes: found.order.notes,
        publicNumber: found.order.publicNumber,
        status: found.order.status,
        totalMinor: found.order.totalMinor,
      }),
    );
    return context.json(payload);
  });

  // Public survey, token-gated — an unknown token 404s, an already-used or deactivated one 409s
  // (SurveyNotFoundError / SurveyConflictError, translated by the shared error handler below).
  /*
   * El minisitio del enlace compartido.
   *
   * Registrado antes de `/public/surveys/:token` a propósito: "link" es un segmento literal y no
   * puede leerse como un token. Los dos caminos existen y responden preguntas distintas — uno sabe
   * a quién le mandó la encuesta, el otro no sabe ni quiere saber quién contestó.
   */
  /*
   * El asistente de la landing, tal como lo ve un visitante: sólo lo publicado.
   *
   * Público y sin sesión, como todo lo que la landing necesita. Un borrador a medio armar no llega
   * nunca acá: la lectura pública mira la revisión publicada y ninguna otra.
   */
  app.get('/api/v1/public/assistant', async (context) => {
    const flow = await requireAssistant().getPublishedFlow();
    return context.json(AssistantPublicSchema.parse(contractValue(flow)));
  });

  /*
   * Un toque en una opción.
   *
   * Sin sesión, sin identificador y sin cuerpo más allá de cuál fue la opción: no registra quién,
   * ni cuándo por evento, ni desde dónde. Contesta "qué le falta a la landing", no "quién la
   * visitó", y esa pregunta se contesta con un número.
   *
   * Responde 204 haga lo que haga: una métrica que rompe la interacción de un visitante estaría
   * cobrando demasiado por un contador.
   */
  app.post('/api/v1/public/assistant/hit', async (context) => {
    const input = AssistantHitRequestSchema.safeParse(await context.req.json().catch(() => null));
    if (input.success) {
      await requireAssistant()
        .recordHit(input.data.optionKey)
        .catch(() => undefined);
    }
    return context.body(null, 204);
  });

  /**
   * La hoja de reparto, sin sesión.
   *
   * El enlace es la credencial, así que no hay login: quien reparte abre el mensaje de WhatsApp y
   * trabaja. Un enlace vencido, revocado o inventado responde 404 sin decir cuál de las tres cosas
   * pasó — a quien lo tiene le sirve lo mismo "pedí uno nuevo".
   */
  app.get('/api/v1/public/delivery/:token', async (context) => {
    const sheet = await requireDelivery().routeSheetByToken(context.req.param('token'));
    if (!sheet)
      return context.json({ error: { code: 'NOT_FOUND', message: 'Enlace no válido.' } }, 404);
    return context.json(DeliveryRouteSheetSchema.parse(contractValue(sheet)));
  });

  app.post('/api/v1/public/delivery/:token/stops/:stopId/confirm', async (context) => {
    const input = DeliverySheetConfirmRequestSchema.safeParse(
      await context.req.json().catch(() => null),
    );
    if (!input.success) return badRequest(context, 'Revisá la confirmación.', input.error.issues);
    try {
      await requireDelivery().confirmStopByToken(
        context.req.param('token'),
        context.req.param('stopId'),
        { collected: input.data.collected, ...(input.data.note ? { note: input.data.note } : {}) },
        {
          correlationId: context.get('requestId'),
          requestId: context.get('requestId'),
          source: 'reparto-link',
        },
      );
    } catch (error) {
      if (error instanceof Error && error.name === 'DeliveryNotFoundError') {
        return context.json({ error: { code: 'NOT_FOUND', message: 'Enlace no válido.' } }, 404);
      }
      if (error instanceof Error && error.name === 'DeliveryConflictError') {
        return context.json({ error: { code: 'CONFLICT', message: error.message } }, 409);
      }
      throw error;
    }
    const sheet = await requireDelivery().routeSheetByToken(context.req.param('token'));
    return context.json(DeliveryRouteSheetSchema.parse(contractValue(sheet)));
  });

  /**
   * "No se pudo entregar", desde el enlace.
   *
   * Quien está en la puerta es quien sabe que la entrega falló. Sin esto, la parada que no se pudo
   * entregar quedaba pendiente para siempre o se marcaba entregada, que es peor. El motivo sale de
   * la lista cerrada que viaja en la hoja, porque después se cuenta cuántas fallaron y por qué.
   */
  app.post('/api/v1/public/delivery/:token/stops/:stopId/failed', async (context) => {
    const input = DeliveryStopFailedRequestSchema.safeParse(
      await context.req.json().catch(() => null),
    );
    if (!input.success) return badRequest(context, 'Elegí un motivo.', input.error.issues);
    try {
      await requireDelivery().reportFailedByToken(
        context.req.param('token'),
        context.req.param('stopId'),
        input.data.cancellationReasonId,
        {
          correlationId: context.get('requestId'),
          requestId: context.get('requestId'),
          source: 'reparto-link',
        },
      );
    } catch (error) {
      if (error instanceof Error && error.name === 'DeliveryNotFoundError') {
        return context.json({ error: { code: 'NOT_FOUND', message: 'Enlace no válido.' } }, 404);
      }
      throw error;
    }
    const sheet = await requireDelivery().routeSheetByToken(context.req.param('token'));
    return context.json(DeliveryRouteSheetSchema.parse(contractValue(sheet)));
  });

  /** Los tres avisos al cliente, desde el enlace: voy en camino, llegué, entregado. */
  app.post('/api/v1/public/delivery/:token/stops/:stopId/trigger', async (context) => {
    const input = DeliverySheetTriggerRequestSchema.safeParse(
      await context.req.json().catch(() => null),
    );
    if (!input.success) return badRequest(context, 'Aviso inválido.', input.error.issues);
    try {
      const result = await requireDelivery().triggerMessageByToken(
        context.req.param('token'),
        context.req.param('stopId'),
        input.data.action,
        {
          correlationId: context.get('requestId'),
          requestId: context.get('requestId'),
          source: 'reparto-link',
        },
      );
      return context.json(DeliveryTriggerResponseSchema.parse(result));
    } catch (error) {
      if (error instanceof Error && error.name === 'DeliveryNotFoundError') {
        return context.json({ error: { code: 'NOT_FOUND', message: 'Enlace no válido.' } }, 404);
      }
      throw error;
    }
  });

  app.get('/api/v1/public/surveys/link/:token', async (context) => {
    const survey = await requireSurveys().getSurveyByPublicLink(context.req.param('token'));
    return context.json(SurveyPublicSchema.parse(contractValue(survey)));
  });

  app.post('/api/v1/public/surveys/link/:token/submit', async (context) => {
    const input = SurveySubmitRequestSchema.safeParse(await context.req.json().catch(() => null));
    if (!input.success) return badRequest(context, 'Revisá las respuestas.', input.error.issues);
    await requireSurveys().submitPublicResponse(context.req.param('token'), input.data.answers);
    return context.json({ ok: true }, 201);
  });

  app.get('/api/v1/public/surveys/:token', async (context) => {
    const token = context.req.param('token');
    const survey = await requireSurveys().getPublicSurvey(token);
    return context.json(SurveyPublicSchema.parse(contractValue(survey)));
  });

  app.post('/api/v1/public/surveys/:token/submit', async (context) => {
    const token = context.req.param('token');
    const input = SurveySubmitRequestSchema.safeParse(await context.req.json().catch(() => null));
    if (!input.success) return badRequest(context, 'Revisá las respuestas.', input.error.issues);
    const response = await requireSurveys().submitSurveyResponse(token, input.data.answers);
    return context.json({ ok: Boolean(response) }, 201);
  });

  // Public customer OAuth: never shares a handler with the staff exchange below — this one
  // auto-provisions a customer account + CRM record on a first-time identity, the staff one
  // requires a pre-existing user and rejects everyone else.
  /**
   * Asks for a sign-in link.
   *
   * Always answers the same thing. Whether the address is new, known, or has asked five times in
   * the last quarter hour, the visitor is told to check their mail — anything else turns this into
   * a way to enumerate who has an account.
   */
  /**
   * "Olvidé mi contraseña" del personal. Público y sin sesión, por definición.
   *
   * Contesta lo mismo siempre — exista la cuenta, esté dada de baja o haya pedido demasiadas veces.
   * Un endpoint que contestara distinto sería una forma de averiguar quién trabaja acá.
   */
  app.post('/api/v1/public/auth/password/request', async (context) => {
    const input = PasswordResetRequestSchema.safeParse(await context.req.json().catch(() => null));
    if (!input.success) return badRequest(context, 'Ingresá un email válido.', input.error.issues);

    const sameAnswer = () =>
      context.json(
        PasswordResetRequestResponseSchema.parse({
          message: 'Si la dirección tiene una cuenta, te enviamos un enlace para recuperarla.',
        }),
      );

    // Sin correo configurado tampoco se delata nada: emitir el enlace y no poder mandarlo sería
    // peor que no emitirlo.
    if (!options.passwordReset || !options.emailSender) return sameAnswer();

    /**
     * Cualquier fallo de acá para abajo también contesta lo mismo.
     *
     * No es exceso de cuidado: una dirección sin cuenta corta antes de tocar la base de tokens, así
     * que un fallo que sólo alcanza a las que sí existen — la tabla todavía sin migrar, un problema
     * de conexión, un rebote del correo — hace que el código de estado distinga un caso del otro, y
     * la enumeración que todo este diseño evita vuelve por la puerta de atrás. Se registra, no se
     * contesta.
     */
    try {
      const issued = await options.passwordReset.request(input.data.email);
      if (issued) {
        const link = `${options.appOrigin}/recuperar?token=${encodeURIComponent(issued.token)}`;
        const body = renderEmail({
          action: { href: link, label: 'Elegir una contraseña nueva' },
          bodyHtml:
            `<p>Hola ${issued.displayName}: recibimos un pedido para recuperar tu cuenta.</p>` +
            '<p>El enlace vence en 30 minutos y sirve una sola vez. Al usarlo se cierran las demás ' +
            'sesiones abiertas de tu cuenta.</p>' +
            '<p>Si no pediste esto, ignorá este correo: tu contraseña sigue igual.</p>',
          bodyText:
            `Hola ${issued.displayName}: recibimos un pedido para recuperar tu cuenta. ` +
            'El enlace de abajo vence en 30 minutos y sirve una sola vez. Si no pediste esto, ' +
            'ignorá este correo: tu contraseña sigue igual.',
          heading: 'Recuperar tu cuenta de Verdeo',
        });
        const result = await options.emailSender.send({
          html: body.html,
          subject: 'Recuperar tu cuenta de Verdeo',
          text: body.text,
          to: issued.email,
        });
        /*
         * El envío no puede cambiar la respuesta —contestar distinto cuando rebota delata que la
         * cuenta existe— pero sí tiene que dejar rastro. Sin esto, un remitente sin dominio
         * verificado se ve exactamente igual que un correo entregado: el token se emite, la
         * pantalla dice "te enviamos un enlace" y no llega nada, sin una sola línea en ningún lado.
         */
        if (!result.sent) {
          (context.get('logger') ?? options.logger).error({
            event: 'auth.password_reset.email_not_sent',
            reason: result.reason,
          });
        }
      }
    } catch (error) {
      (context.get('logger') ?? options.logger).error({
        error,
        event: 'auth.password_reset.request_failed',
      });
    }

    return sameAnswer();
  });

  /** Sigue el enlace y deja la contraseña nueva. Público: quien llega acá no puede entrar. */
  app.post('/api/v1/public/auth/password/confirm', async (context) => {
    const input = PasswordResetConfirmRequestSchema.safeParse(
      await context.req.json().catch(() => null),
    );
    if (!input.success) {
      return badRequest(
        context,
        'Revisá el enlace y la contraseña nueva (mínimo 12 caracteres).',
        input.error.issues,
      );
    }
    if (!options.passwordReset) throw new Error('Password reset engine is not configured');

    await options.passwordReset.consume(input.data.token, input.data.password);
    return context.json({ message: 'Listo. Ya podés entrar con tu contraseña nueva.' });
  });

  app.post('/api/v1/public/auth/email/request', async (context) => {
    const input = CustomerLoginRequestSchema.safeParse(await context.req.json().catch(() => null));
    if (!input.success) return badRequest(context, 'Ingresá un email válido.', input.error.issues);
    if (!options.customerLogin || !options.emailSender) {
      const code: ApiErrorCode = 'SERVICE_UNAVAILABLE';
      return context.json(
        {
          error: {
            code,
            message: 'El acceso por correo todavía no está disponible.',
            requestId: context.get('requestId'),
          },
        },
        statusForCode(code),
      );
    }

    const issued = await options.customerLogin.requestLogin(input.data.email);
    if (issued) {
      const link = `${options.appOrigin}/mi-cuenta?token=${encodeURIComponent(issued.token)}`;
      const body = renderEmail({
        action: { href: link, label: 'Entrar a mi cuenta' },
        bodyHtml:
          '<p>Tocá el botón para entrar. El enlace vence en 15 minutos y sirve una sola vez.</p>' +
          '<p>Si no pediste esto, podés ignorar este correo.</p>',
        bodyText:
          'Entrá con el enlace de abajo. Vence en 15 minutos y sirve una sola vez. ' +
          'Si no pediste esto, ignorá este correo.',
        heading: 'Tu acceso a Verdeo',
      });
      // El resultado se registra y no se contesta: un correo que rebota no puede delatarle a quien
      // pregunta que esa dirección existe.
      const result = await options.emailSender.send({
        html: body.html,
        subject: 'Tu acceso a Verdeo',
        text: body.text,
        to: input.data.email,
      });
      if (!result.sent) {
        (context.get('logger') ?? options.logger).error({
          event: 'auth.customer_login.email_not_sent',
          reason: result.reason,
        });
      }
    }

    return context.json(
      CustomerLoginRequestResponseSchema.parse({
        message: 'Si el correo es válido, te enviamos un enlace para entrar.',
      }),
    );
  });

  /** Follows the link: proves the address, resolves or creates the customer, opens a session. */
  app.post('/api/v1/public/auth/email/consume', async (context) => {
    const input = CustomerLoginConsumeRequestSchema.safeParse(
      await context.req.json().catch(() => null),
    );
    if (!input.success) return badRequest(context, 'El enlace no es válido.', input.error.issues);
    if (!options.customerLogin || !options.customerEmailLogin) {
      const code: ApiErrorCode = 'SERVICE_UNAVAILABLE';
      return context.json(
        {
          error: {
            code,
            message: 'El acceso por correo no está disponible.',
            requestId: context.get('requestId'),
          },
        },
        statusForCode(code),
      );
    }

    const consumed = await options.customerLogin.consume(input.data.token);
    if (!consumed) {
      const code: ApiErrorCode = 'UNAUTHENTICATED';
      return context.json(
        {
          error: {
            code,
            message: 'Ese enlace ya se usó o venció. Pedí uno nuevo.',
            requestId: context.get('requestId'),
          },
        },
        statusForCode(code),
      );
    }

    const login = await options.customerEmailLogin(
      consumed.emailNormalized,
      context.get('requestId'),
    );
    setSessionCookie(context, login);
    context.header('cache-control', 'no-store');
    return context.json(
      LoginResponseSchema.parse({
        expiresAt: login.expiresAt.toISOString(),
        sessionId: login.sessionId,
      }),
    );
  });

  app.post('/api/v1/public/auth/oauth/exchange', async (context) => {
    const input = OAuthExchangeRequestSchema.safeParse(await context.req.json().catch(() => null));
    if (!input.success) {
      const code: ApiErrorCode = 'BAD_REQUEST';
      return context.json(
        {
          error: {
            code,
            details: input.error.issues,
            message: 'La respuesta de autenticación no es válida.',
            requestId: context.get('requestId'),
          },
        },
        statusForCode(code),
      );
    }

    if (!options.customerOAuth) {
      const code: ApiErrorCode = 'SERVICE_UNAVAILABLE';
      return context.json(
        {
          error: {
            code,
            message: 'El acceso con Google todavía no está disponible.',
            requestId: context.get('requestId'),
          },
        },
        statusForCode(code),
      );
    }

    const login = await options.customerOAuth.exchange(
      input.data.accessToken,
      context.get('requestId'),
    );
    if (!login) {
      const code: ApiErrorCode = 'UNAUTHENTICATED';
      return context.json(
        {
          error: {
            code,
            message: 'No pudimos verificar tu cuenta de Google.',
            requestId: context.get('requestId'),
          },
        },
        statusForCode(code),
      );
    }

    setSessionCookie(context, login);
    context.header('cache-control', 'no-store');

    return context.json(
      LoginResponseSchema.parse({
        expiresAt: login.expiresAt.toISOString(),
        sessionId: login.sessionId,
      }),
    );
  });

  app.post('/api/v1/auth/login', async (context) => {
    const input = LoginRequestSchema.safeParse(await context.req.json().catch(() => null));
    if (!input.success) {
      const code: ApiErrorCode = 'BAD_REQUEST';
      return context.json(
        {
          error: {
            code,
            details: input.error.issues,
            message: 'Revisá el email y la contraseña.',
            requestId: context.get('requestId'),
          },
        },
        statusForCode(code),
      );
    }

    const login = await options.credentials.login(
      input.data.email,
      input.data.password,
      context.get('requestId'),
    );
    if (!login) {
      const code: ApiErrorCode = 'UNAUTHENTICATED';
      return context.json(
        {
          error: {
            code,
            message: 'El email o la contraseña no son válidos.',
            requestId: context.get('requestId'),
          },
        },
        statusForCode(code),
      );
    }

    setSessionCookie(context, login);

    const payload = LoginResponseSchema.parse({
      expiresAt: login.expiresAt.toISOString(),
      sessionId: login.sessionId,
    });
    return context.json(payload);
  });

  // "Acceder con token": no password, a repartidor pastes the token a superadmin generated for
  // them. A generic error covers every failure reason (invalid, expired, revoked, already used) —
  // same "don't help an attacker narrow it down" posture as the password login above.
  app.post('/api/v1/auth/token-login', async (context) => {
    const input = AccessTokenRedeemRequestSchema.safeParse(
      await context.req.json().catch(() => null),
    );
    if (!input.success) {
      const code: ApiErrorCode = 'BAD_REQUEST';
      return context.json(
        {
          error: {
            code,
            details: input.error.issues,
            message: 'Revisá el token ingresado.',
            requestId: context.get('requestId'),
          },
        },
        statusForCode(code),
      );
    }

    const outcome = await requireAccessTokens().redeem(input.data.token, input.data.displayName);
    if (!outcome.ok || !outcome.session) {
      const code: ApiErrorCode = 'UNAUTHENTICATED';
      return context.json(
        {
          error: {
            code,
            message:
              outcome.reason === 'display_name_required'
                ? 'Ingresá tu nombre para crear la cuenta.'
                : 'El token no es válido, expiró o ya fue usado.',
            requestId: context.get('requestId'),
          },
        },
        statusForCode(code),
      );
    }

    setSessionCookie(context, outcome.session);
    const payload = LoginResponseSchema.parse({
      expiresAt: outcome.session.expiresAt.toISOString(),
      sessionId: outcome.session.sessionId,
    });
    return context.json(payload);
  });

  app.post('/api/v1/auth/oauth/exchange', async (context) => {
    const input = OAuthExchangeRequestSchema.safeParse(await context.req.json().catch(() => null));
    if (!input.success) {
      const code: ApiErrorCode = 'BAD_REQUEST';
      return context.json(
        {
          error: {
            code,
            details: input.error.issues,
            message: 'La respuesta de autenticación no es válida.',
            requestId: context.get('requestId'),
          },
        },
        statusForCode(code),
      );
    }

    if (!options.oauth) {
      const code: ApiErrorCode = 'SERVICE_UNAVAILABLE';
      return context.json(
        {
          error: {
            code,
            message: 'El acceso con Google todavía no está disponible.',
            requestId: context.get('requestId'),
          },
        },
        statusForCode(code),
      );
    }

    const login = await options.oauth.exchange(input.data.accessToken, context.get('requestId'));
    if (!login) {
      const code: ApiErrorCode = 'UNAUTHENTICATED';
      return context.json(
        {
          error: {
            code,
            message: 'Esta cuenta no tiene acceso habilitado en Verdeo.',
            requestId: context.get('requestId'),
          },
        },
        statusForCode(code),
      );
    }

    setSessionCookie(context, login);
    context.header('cache-control', 'no-store');

    return context.json(
      LoginResponseSchema.parse({
        expiresAt: login.expiresAt.toISOString(),
        sessionId: login.sessionId,
      }),
    );
  });

  app.use('/api/v1/me', requireAuthentication);
  app.use('/api/v1/me/*', requireAuthentication);
  app.use('/api/v1/sessions', requireAuthentication);
  app.use('/api/v1/sessions/*', requireAuthentication);
  app.use('/api/v1/users', requireAuthentication, requirePermission('users.read'));
  app.use('/api/v1/users/*', requireAuthentication);
  app.use('/api/v1/roles', requireAuthentication);
  app.use('/api/v1/permissions', requireAuthentication);
  app.use('/api/v1/access-tokens', requireAuthentication);
  app.use('/api/v1/cms/*', requireAuthentication);
  app.use('/api/v1/messaging/*', requireAuthentication);
  /*
   * Sólo esta ruta resuelve el ámbito: las fechas que se pueden rutear son las de la ciudad que se
   * está mirando. Se registra antes del comodín porque el resto de `/delivery` no necesita el
   * ámbito, y pedirlo para todas ataría el módulo entero al servicio de geografía.
   */
  app.use('/api/v1/delivery/routable-dates', requireAuthentication, resolveScopeSelection);
  app.use('/api/v1/geocoding/*', requireAuthentication, resolveScopeSelection);
  app.use('/api/v1/inbound-emails', requireAuthentication, resolveScopeSelection);
  app.use('/api/v1/inbound-emails/*', requireAuthentication, resolveScopeSelection);
  app.use('/api/v1/delivery/unlocated', requireAuthentication, resolveScopeSelection);
  app.use('/api/v1/delivery/locate-missing', requireAuthentication, resolveScopeSelection);
  app.use('/api/v1/delivery/settings', requireAuthentication, resolveScopeSelection);
  app.use('/api/v1/stock-lots', requireAuthentication, resolveScopeSelection);
  app.use('/api/v1/stock-lots/*', requireAuthentication, resolveScopeSelection);
  app.use('/api/v1/delivery/options', requireAuthentication, resolveScopeSelection);
  app.use('/api/v1/delivery/runs', requireAuthentication, resolveScopeSelection);
  app.use('/api/v1/delivery/runs/*', requireAuthentication, resolveScopeSelection);
  app.use('/api/v1/delivery/*', requireAuthentication);
  app.use('/api/v1/payments/*', requireAuthentication);
  app.use('/api/v1/stats', requireAuthentication);
  app.use('/api/v1/stats/*', requireAuthentication);
  app.use('/api/v1/access-tokens/*', requireAuthentication);
  app.use('/api/v1/scope', requireAuthentication);
  app.use('/api/v1/operating-sites', requireAuthentication);
  app.use('/api/v1/operating-sites/*', requireAuthentication);
  app.use('/api/v1/zones', requireAuthentication, resolveScopeSelection);
  app.use('/api/v1/zones/*', requireAuthentication);
  app.use('/api/v1/chat', requireAuthentication);
  app.use('/api/v1/chat/*', requireAuthentication);
  app.use('/api/v1/assistant', requireAuthentication);
  app.use('/api/v1/assistant/*', requireAuthentication);
  app.use('/api/v1/customers', requireAuthentication, resolveScopeSelection);
  app.use('/api/v1/customers/*', requireAuthentication, resolveScopeSelection);
  app.use('/api/v1/notices/*', requireAuthentication);
  app.use('/api/v1/notices', requireAuthentication);
  app.use('/api/v1/message-templates', requireAuthentication);
  app.use('/api/v1/menus', requireAuthentication);
  app.use('/api/v1/menus/*', requireAuthentication);
  app.use('/api/v1/orders', requireAuthentication, resolveScopeSelection);
  app.use('/api/v1/orders/*', requireAuthentication, resolveScopeSelection);
  // Por cobrar: con sesión y con la ciudad elegida arriba.
  app.use('/api/v1/receivables', requireAuthentication, resolveScopeSelection);
  app.use('/api/v1/receivables/*', requireAuthentication, resolveScopeSelection);
  app.use('/api/v1/production/*', requireAuthentication, resolveScopeSelection);
  app.use('/api/v1/surplus/*', requireAuthentication);
  app.use('/api/v1/menu-catalog/*', requireAuthentication);
  app.use('/api/v1/ai/providers', requireAuthentication);
  app.use('/api/v1/integrations/credentials', requireAuthentication);
  app.use('/api/v1/ai/prompts', requireAuthentication);
  app.use('/api/v1/ai/prompts/*', requireAuthentication);
  app.use('/api/v1/system/*', requireAuthentication);
  app.use('/api/v1/audit', requireAuthentication);
  app.use('/api/v1/audit/*', requireAuthentication);
  /*
   * Faltaba, y por eso cancelar un pedido no funcionaba: el handler lee `session` para chequear el
   * permiso, sin este `use` la sesión nunca se resuelve y la lectura tiraba 500. Falla cerrado, así
   * que no filtró nada — simplemente nadie podía cancelar nada.
   */
  app.use('/api/v1/cancellation-reasons', requireAuthentication);
  app.use('/api/v1/label-settings', requireAuthentication);
  app.use('/api/v1/tags', requireAuthentication);
  app.use('/api/v1/tags/*', requireAuthentication);
  app.use('/api/v1/label-settings/*', requireAuthentication);
  app.use('/api/v1/surveys', requireAuthentication);
  app.use('/api/v1/surveys/*', requireAuthentication);
  app.use('/api/v1/help', requireAuthentication);
  app.use('/api/v1/help/*', requireAuthentication);
  app.use('/api/v1/ai/tasks/*', requireAuthentication);
  app.use('/api/v1/ai/assistant/*', requireAuthentication);
  app.use('/api/v1/ai/assistant/messages', resolveScopeSelection);
  /*
   * Rutas que leían la sesión sin que nadie la hubiera resuelto.
   *
   * Sin su `use`, `context.get('session')` es undefined y la primera lectura de `permissions` o
   * `userId` tira un TypeError: 500 en cada llamada. Fallaba cerrado —no filtraba nada— pero
   * dejaba sin funcionar el calendario, los fondos de etiquetas, el tablero personalizado, los
   * respaldos y las pruebas de IA y correo. `app.auth-coverage.test.ts` falla si vuelve a pasar.
   */
  app.use('/api/v1/dashboard/*', requireAuthentication);
  app.use('/api/v1/calendar', requireAuthentication);
  app.use('/api/v1/feed/*', requireAuthentication, resolveScopeSelection);
  app.use('/api/v1/address-locations/*', requireAuthentication, resolveScopeSelection);
  app.use('/api/v1/calendar/*', requireAuthentication);
  app.use('/api/v1/label-backgrounds', requireAuthentication);
  app.use('/api/v1/label-backgrounds/*', requireAuthentication);
  app.use('/api/v1/backups/*', requireAuthentication);
  app.use('/api/v1/ai/providers/*', requireAuthentication);
  app.use('/api/v1/ai/executions', requireAuthentication);
  app.use('/api/v1/integrations/email/*', requireAuthentication);

  app.get('/api/v1/me', async (context) => {
    const session = context.get('session');
    const user = await options.users.findProfileById(session.userId);
    if (!user) throw new Error(`Authenticated user not found: ${session.userId}`);
    const payload = MeResponseSchema.parse({
      permissions: [...session.permissions].sort(),
      session: {
        expiresAt: session.expiresAt.toISOString(),
        id: session.sessionId,
      },
      user: {
        avatarUrl: user.avatarUrl,
        displayName: user.displayName,
        email: user.email,
        id: session.userId,
      },
    });

    return context.json(payload);
  });

  // Self-service only: editing your own display name needs authentication, not a permission — it
  // is not the admin user-management surface (which does not exist yet).
  app.patch('/api/v1/me', async (context) => {
    const session = context.get('session');
    const input = ProfileUpdateRequestSchema.safeParse(await context.req.json().catch(() => null));
    if (!input.success)
      return badRequest(context, 'Revisá el nombre a mostrar.', input.error.issues);
    const user = await options.users.updateProfile(session.userId, input.data);
    const payload = MeResponseSchema.shape.user.parse({
      avatarUrl: user.avatarUrl,
      displayName: user.displayName,
      email: user.email,
      id: user.id,
    });
    return context.json(payload);
  });

  // Lo que se cuenta de la propia cuenta: sólo hace falta la sesión, como el resto de /me.
  app.get('/api/v1/me/summary', async (context) => {
    const session = context.get('session');
    const summary = options.accountSummary
      ? await options.accountSummary.forUser(session.userId)
      : null;
    if (!summary) {
      const code: ApiErrorCode = 'SERVICE_UNAVAILABLE';
      return context.json(
        {
          error: {
            code,
            message: 'El resumen de la cuenta no está disponible.',
            requestId: context.get('requestId'),
          },
        },
        statusForCode(code),
      );
    }
    return context.json(AccountSummaryResponseSchema.parse(contractValue(summary)));
  });

  const AVATAR_ALLOWED_CONTENT_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
  const AVATAR_MAX_BYTES = 5 * 1024 * 1024;

  app.post('/api/v1/me/avatar', async (context) => {
    const session = context.get('session');
    const contentType = context.req.header('content-type') ?? '';
    if (!AVATAR_ALLOWED_CONTENT_TYPES.has(contentType))
      return badRequest(context, 'La imagen debe ser JPEG, PNG o WebP.');
    const bytes = new Uint8Array(await context.req.arrayBuffer());
    if (bytes.byteLength === 0) return badRequest(context, 'El archivo está vacío.');
    if (bytes.byteLength > AVATAR_MAX_BYTES)
      return badRequest(context, 'La imagen no puede superar los 5 MB.');

    const { url } = await requireAvatarStorage().upload(session.userId, bytes, contentType);
    const user = await options.users.updateProfile(session.userId, { avatarUrl: url });
    const payload = MeResponseSchema.shape.user.parse({
      avatarUrl: user.avatarUrl,
      displayName: user.displayName,
      email: user.email,
      id: user.id,
    });
    return context.json(payload);
  });

  // Customer self-service ("mi cuenta"): gated by holding a customer-linked session
  // (session.customerId), never by an RBAC permission — a colaborador session has no
  // customerId and 403s here regardless of what staff permissions it holds, and a customer
  // session's `cliente` role permissions (if any) are irrelevant to these routes.
  const requireCustomerSession = (context: Context<{ Variables: AppVariables }>) => {
    const customerId = context.get('session').customerId;
    if (!customerId) return null;
    return customerId;
  };

  app.get('/api/v1/me/customer', async (context) => {
    const customerId = requireCustomerSession(context);
    if (!customerId) return forbidden(context);
    const customer = await requireOperations().getCustomer(customerId, true);
    return context.json(CustomerSelfServiceSchema.parse(contractValue(customer)));
  });

  /**
   * A signed-in customer placing an order.
   *
   * Enters as DRAFT — "pendientes de aprobación" — rather than CONFIRMED: production and the
   * kitchen cutoff both key off what is confirmed, so an order nobody has looked at yet must not
   * count as demand. An operator confirms it from Ver pedidos.
   *
   * The customer comes from the session, never from the body: accepting a customerId here would
   * let anyone order in someone else's name.
   */
  app.post('/api/v1/me/orders', async (context) => {
    const customerId = requireCustomerSession(context);
    if (!customerId) return forbidden(context);
    const input = CustomerOrderCreateRequestSchema.safeParse(
      await context.req.json().catch(() => null),
    );
    if (!input.success) return badRequest(context, 'Revisá tu pedido.', input.error.issues);

    const order = await requireOperations().createOrder(
      {
        customerId,
        deliveryAddress: input.data.deliveryAddress,
        ...(input.data.deliveryAddressLine2
          ? { deliveryAddressLine2: input.data.deliveryAddressLine2 }
          : {}),
        ...(input.data.deliveryAddressId
          ? { deliveryAddressId: input.data.deliveryAddressId }
          : {}),
        deliveryDate: input.data.deliveryDate,
        dietaryInstructions: input.data.dietaryInstructions,
        // No initialStatus: the service defaults to DRAFT, which is what we want here and what
        // the internal intake screen also gets.
        items: input.data.items,
        menuId: input.data.menuId,
        ...(input.data.notes ? { notes: input.data.notes } : {}),
        // Null on purpose: the operation is derived from the delivery address's zone, which is the
        // rule everywhere else (ADR-031). A customer never picks a city directly — their address
        // does it for them.
        operatingSiteId: null,
        paymentExpectation: input.data.paymentExpectation,
        source: 'web',
      },
      operationsContext(context),
    );
    return context.json(OrderSchema.parse(contractValue(order)), 201);
  });

  app.get('/api/v1/me/orders', async (context) => {
    const customerId = requireCustomerSession(context);
    if (!customerId) return forbidden(context);
    const query = OrderListQuerySchema.safeParse(context.req.query());
    if (!query.success)
      return badRequest(context, 'Los filtros de pedidos no son válidos.', query.error.issues);
    const page = await requireOperations().listOrders({
      ...query.data,
      customerId,
      operatingSiteId: null,
    });
    return context.json(OrderPageResponseSchema.parse(contractValue(page)));
  });

  app.post('/api/v1/me/addresses', async (context) => {
    const customerId = requireCustomerSession(context);
    if (!customerId) return forbidden(context);
    const input = CustomerSelfAddressWriteSchema.safeParse(
      await context.req.json().catch(() => null),
    );
    if (!input.success) return badRequest(context, 'Revisá el domicilio.', input.error.issues);
    const address = await requireOperations().addCustomerAddress(
      customerId,
      {
        // Nulls mean "not provided" on the wire but the engine's create input only takes
        // undefined, so they are dropped rather than passed through.
        ...(input.data.city ? { city: input.data.city } : {}),
        ...(input.data.locationUrl ? { locationUrl: input.data.locationUrl } : {}),
        ...(input.data.unit ? { unit: input.data.unit } : {}),
        geographicZoneId: input.data.geographicZoneId,
        label: input.data.label,
        writtenAddress: input.data.writtenAddress,
        // Needs a starting state; a customer-typed address has not been located yet, and only an
        // operator (or the geocoder) may move it past this.
        geocodingStatus: 'NEEDS_LOCATION',
        primary: input.data.primary ?? false,
        // Marks who wrote it, so the dashboard can tell a customer's own address from one an
        // operator typed on their behalf.
        source: 'customer',
      },
      operationsContext(context),
    );
    return context.json(CustomerSelfAddressSchema.parse(contractValue(address)), 201);
  });

  app.patch('/api/v1/me/addresses/:addressId', async (context) => {
    const customerId = requireCustomerSession(context);
    if (!customerId) return forbidden(context);
    const addressId = context.req.param('addressId');
    const input = CustomerSelfAddressUpdateSchema.safeParse(
      await context.req.json().catch(() => null),
    );
    if (!input.success)
      return badRequest(context, 'Revisá los cambios del domicilio.', input.error.issues);
    const address = await requireOperations().updateCustomerAddress(
      customerId,
      addressId,
      input.data,
      operationsContext(context),
    );
    return context.json(CustomerSelfAddressSchema.parse(contractValue(address)));
  });

  app.post('/api/v1/auth/logout', async (context) => {
    const token = getCookie(context as Context, SESSION_COOKIE_NAME);

    if (token) {
      const session = await options.sessions.authenticate(token);
      if (session) await options.sessions.revoke(session, context.get('requestId'));
    }

    deleteCookie(context, SESSION_COOKIE_NAME, {
      httpOnly: true,
      path: '/',
      sameSite: options.cookieSameSite,
      secure: options.secureCookies || options.cookieSameSite === 'None',
    });

    return context.body(null, 204);
  });

  app.get('/api/v1/sessions', async (context) => {
    const currentSession = context.get('session');
    const sessionRows = await options.sessions.listForUser(currentSession.userId);
    const payload = SessionListResponseSchema.parse({
      items: sessionRows.map((session) => ({
        createdAt: session.createdAt.toISOString(),
        current: session.id === currentSession.sessionId,
        expiresAt: session.expiresAt.toISOString(),
        id: session.id,
        lastSeenAt: session.lastSeenAt.toISOString(),
        revokedAt: session.revokedAt?.toISOString() ?? null,
      })),
    });

    return context.json(payload);
  });

  app.delete('/api/v1/sessions/:id', async (context) => {
    const params = SessionIdParamSchema.safeParse(context.req.param());
    if (!params.success) {
      const code: ApiErrorCode = 'BAD_REQUEST';
      return context.json(
        {
          error: {
            code,
            details: params.error.issues,
            message: 'El identificador de sesión no es válido.',
            requestId: context.get('requestId'),
          },
        },
        statusForCode(code),
      );
    }

    const currentSession = context.get('session');
    const revoked = await options.sessions.revokeOwned(
      currentSession,
      params.data.id,
      context.get('requestId'),
    );

    if (!revoked) {
      const code: ApiErrorCode = 'NOT_FOUND';
      return context.json(
        {
          error: {
            code,
            message: 'La sesión solicitada no existe.',
            requestId: context.get('requestId'),
          },
        },
        statusForCode(code),
      );
    }

    if (params.data.id === currentSession.sessionId) {
      deleteCookie(context, SESSION_COOKIE_NAME, {
        httpOnly: true,
        path: '/',
        sameSite: options.cookieSameSite,
        secure: options.secureCookies || options.cookieSameSite === 'None',
      });
    }

    return context.body(null, 204);
  });

  app.get('/api/v1/users', async (context) => {
    const query = UserListQuerySchema.safeParse(context.req.query());
    if (!query.success) {
      const code: ApiErrorCode = 'BAD_REQUEST';
      return context.json(
        {
          error: {
            code,
            details: query.error.issues,
            message: 'Los parámetros de paginación no son válidos.',
            requestId: context.get('requestId'),
          },
        },
        statusForCode(code),
      );
    }

    const page = await options.users.list(query.data.cursor, query.data.limit);
    const payload = UserListResponseSchema.parse({
      items: page.items.map((user) => ({
        ...user,
        createdAt: user.createdAt.toISOString(),
      })),
      nextCursor: page.nextCursor,
    });

    return context.json(payload);
  });

  app.get('/api/v1/users/:id', async (context) => {
    if (!context.get('session').permissions.includes('users.read')) return forbidden(context);
    const params = IdParamSchema.safeParse(context.req.param());
    if (!params.success) return badRequest(context, 'El usuario indicado no es válido.');
    const detail = await requireUserAdmin().getDetail(params.data.id);
    if (!detail) {
      const code: ApiErrorCode = 'NOT_FOUND';
      return context.json(
        { error: { code, message: 'Usuario no encontrado.', requestId: context.get('requestId') } },
        statusForCode(code),
      );
    }
    return context.json(UserAdminDetailSchema.parse(contractValue(detail)));
  });

  app.get('/api/v1/roles', async (context) => {
    if (!context.get('session').permissions.includes('users.read')) return forbidden(context);
    const items = await requireUserAdmin().listRoles();
    return context.json(RoleListResponseSchema.parse({ items: contractValue(items) }));
  });

  app.get('/api/v1/permissions', async (context) => {
    if (!context.get('session').permissions.includes('users.read')) return forbidden(context);
    const items = await requireUserAdmin().listPermissionsCatalog();
    return context.json(PermissionCatalogResponseSchema.parse({ items: contractValue(items) }));
  });

  /**
   * Creates a staff account with a working password, which until now only the CLI could do —
   * the app's only path was an invite token the person had to redeem.
   *
   * The password comes back exactly once. It is stored as a scrypt hash like every other, so there
   * is no way to look it up later: if it is lost, reset it.
   */
  app.post('/api/v1/users', async (context) => {
    const session = context.get('session');
    if (!session.permissions.includes('users.create')) return forbidden(context);
    if (!options.userProvisioner) throw new Error('User provisioner is not configured');
    const input = UserProvisionRequestSchema.safeParse(await context.req.json().catch(() => null));
    if (!input.success)
      return badRequest(context, 'Revisá los datos del usuario.', input.error.issues);

    try {
      const created = await options.userProvisioner.provision({
        actorUserId: session.userId,
        displayName: input.data.displayName,
        email: input.data.email,
        // Sin ciudad, quien no tenga `sites.access_all` entra y no ve nada: el alcance sale de
        // `user_operating_sites`. La pantalla lo pide salvo que el rol vea todas.
        ...(input.data.operatingSiteId ? { operatingSiteId: input.data.operatingSiteId } : {}),
        ...(input.data.password ? { password: input.data.password } : {}),
        roleKey: input.data.roleKey,
        source: 'api',
      });
      return context.json(UserProvisionResponseSchema.parse(contractValue(created)), 201);
    } catch (error) {
      if (error instanceof Error && error.name === 'UserAlreadyExistsError') {
        const code: ApiErrorCode = 'CONFLICT';
        return context.json(
          {
            error: {
              code,
              message:
                'Ya existe una cuenta con ese correo. Si perdió el acceso, reseteá su contraseña.',
              requestId: context.get('requestId'),
            },
          },
          statusForCode(code),
        );
      }
      throw error;
    }
  });

  /** The "somebody is locked out" path. Clears the lockout as well as setting the password. */
  app.post('/api/v1/users/:id/password', async (context) => {
    const session = context.get('session');
    if (!session.permissions.includes('users.edit')) return forbidden(context);
    if (!options.userProvisioner) throw new Error('User provisioner is not configured');
    const params = IdParamSchema.safeParse({ id: context.req.param('id') });
    const input = UserPasswordResetRequestSchema.safeParse(
      await context.req.json().catch(() => ({})),
    );
    if (!params.success || !input.success) return badRequest(context, 'Revisá la contraseña.');

    const result = await options.userProvisioner.resetPassword({
      actorUserId: session.userId,
      ...(input.data.password ? { password: input.data.password } : {}),
      source: 'api',
      userId: params.data.id,
    });
    return context.json(UserPasswordResetResponseSchema.parse(result));
  });

  /**
   * Un enlace de un solo uso para que la persona elija su propia contraseña.
   *
   * La alternativa a generarle una: nadie más que ella termina sabiéndola, y el administrador le
   * pasa el enlace por donde pueda —no depende del correo, que es justo lo que hace falta cuando el
   * correo no está andando o la cuenta no tiene dirección cargada—.
   *
   * Emitirlo es equivalente a poder entrar a esa cuenta, así que queda auditado con quién lo pidió.
   * El token no se registra: lo que se audita es el hecho, no la credencial.
   */
  app.post('/api/v1/users/:id/password-reset-link', async (context) => {
    const session = context.get('session');
    if (!session.permissions.includes('users.edit')) return forbidden(context);
    if (!options.passwordReset) throw new Error('Password reset engine is not configured');
    const params = IdParamSchema.safeParse({ id: context.req.param('id') });
    if (!params.success) return badRequest(context, 'Revisá el usuario.');

    const issued = await options.passwordReset.issueForUser(params.data.id, {
      actorUserId: session.userId,
      correlationId: context.get('requestId'),
      requestId: context.get('requestId'),
      source: 'api',
    });

    return context.json(
      UserPasswordResetLinkResponseSchema.parse({
        displayName: issued.displayName,
        expiresAt: issued.expiresAt.toISOString(),
        url: `${options.appOrigin}/recuperar?token=${encodeURIComponent(issued.token)}`,
      }),
    );
  });

  app.patch('/api/v1/users/:id/status', async (context) => {
    if (!context.get('session').permissions.includes('users.disable')) return forbidden(context);
    const params = IdParamSchema.safeParse(context.req.param());
    const input = UserStatusUpdateRequestSchema.safeParse(
      await context.req.json().catch(() => null),
    );
    if (!params.success || !input.success)
      return badRequest(context, 'Revisá el estado del usuario.');
    const detail = await requireUserAdmin().setStatus(params.data.id, input.data.active);
    return context.json(UserAdminDetailSchema.parse(contractValue(detail)));
  });

  /*
   * Las ciudades de una persona (2026-12-08). Sin una, una cuenta sin vista global no entra a los
   * datos; antes no había cómo asignarlas después de crear la cuenta.
   */
  app.get('/api/v1/users/:id/sites', async (context) => {
    if (!context.get('session').permissions.includes('users.read')) return forbidden(context);
    const params = IdParamSchema.safeParse(context.req.param());
    if (!params.success) return badRequest(context, 'La persona indicada no es válida.');
    const geography = requireGeography();
    if (!geography.listUserSites) throw new Error('User sites are not configured');
    return context.json(UserSitesSchema.parse(await geography.listUserSites(params.data.id)));
  });

  app.put('/api/v1/users/:id/sites', async (context) => {
    if (!context.get('session').permissions.includes('users.edit')) return forbidden(context);
    const params = IdParamSchema.safeParse(context.req.param());
    const input = UserSitesUpdateRequestSchema.safeParse(
      await context.req.json().catch(() => null),
    );
    if (!params.success || !input.success)
      return badRequest(context, 'Revisá las ciudades elegidas.');
    const geography = requireGeography();
    if (!geography.setUserSites) throw new Error('User sites are not configured');
    const saved = await geography.setUserSites(
      params.data.id,
      input.data.operatingSiteIds,
      input.data.defaultSiteId ?? null,
      geographyContext(context),
    );
    return context.json(UserSitesSchema.parse(saved));
  });

  app.put('/api/v1/users/:id/roles', async (context) => {
    if (!context.get('session').permissions.includes('roles.manage')) return forbidden(context);
    const params = IdParamSchema.safeParse(context.req.param());
    const input = UserRolesUpdateRequestSchema.safeParse(
      await context.req.json().catch(() => null),
    );
    if (!params.success || !input.success)
      return badRequest(context, 'Revisá los roles seleccionados.');
    const detail = await requireUserAdmin().setRoles(
      params.data.id,
      input.data.roleIds,
      context.get('session').userId,
    );
    return context.json(UserAdminDetailSchema.parse(contractValue(detail)));
  });

  app.put('/api/v1/users/:id/permissions', async (context) => {
    if (!context.get('session').permissions.includes('permissions.override'))
      return forbidden(context);
    const params = IdParamSchema.safeParse(context.req.param());
    const input = UserPermissionOverridesUpdateRequestSchema.safeParse(
      await context.req.json().catch(() => null),
    );
    if (!params.success || !input.success)
      return badRequest(context, 'Revisá las excepciones de permisos.');
    const detail = await requireUserAdmin().setPermissionOverrides(
      params.data.id,
      input.data.overrides,
      context.get('session').userId,
    );
    return context.json(UserAdminDetailSchema.parse(contractValue(detail)));
  });

  app.get('/api/v1/access-tokens', async (context) => {
    if (!context.get('session').permissions.includes('access_tokens.manage'))
      return forbidden(context);
    const operatingSiteId = context.req.query('operatingSiteId') ?? undefined;
    const items = await requireAccessTokens().list(operatingSiteId);
    return context.json(AccessTokenListResponseSchema.parse({ items: contractValue(items) }));
  });

  app.post('/api/v1/access-tokens', async (context) => {
    if (!context.get('session').permissions.includes('access_tokens.manage'))
      return forbidden(context);
    const input = AccessTokenIssueRequestSchema.safeParse(
      await context.req.json().catch(() => null),
    );
    if (!input.success)
      return badRequest(context, 'Revisá los datos del token.', input.error.issues);
    const issued = await requireAccessTokens().issue(input.data, context.get('session').userId);
    return context.json(AccessTokenIssuedResponseSchema.parse(contractValue(issued)), 201);
  });

  app.delete('/api/v1/access-tokens/:id', async (context) => {
    if (!context.get('session').permissions.includes('access_tokens.manage'))
      return forbidden(context);
    const params = IdParamSchema.safeParse(context.req.param());
    if (!params.success) return badRequest(context, 'El token indicado no es válido.');
    await requireAccessTokens().revoke(params.data.id);
    return context.body(null, 204);
  });

  app.get('/api/v1/cms/pages', async (context) => {
    if (!context.get('session').permissions.includes('cms.read')) return forbidden(context);
    const items = await requireCms().listPages();
    return context.json(PageListResponseSchema.parse({ items: contractValue(items) }));
  });

  app.post('/api/v1/cms/pages', async (context) => {
    if (!context.get('session').permissions.includes('cms.edit')) return forbidden(context);
    const input = PageCreateRequestSchema.safeParse(await context.req.json().catch(() => null));
    if (!input.success)
      return badRequest(context, 'Revisá el slug y el título de la página.', input.error.issues);
    try {
      const page = await requireCms().createPage(input.data, cmsContext(context));
      return context.json(PageDetailSchema.parse(contractValue(page)), 201);
    } catch (error) {
      if (error instanceof Error && error.name === 'CmsConflictError') {
        const code: ApiErrorCode = 'CONFLICT';
        return context.json(
          { error: { code, message: error.message, requestId: context.get('requestId') } },
          statusForCode(code),
        );
      }
      throw error;
    }
  });

  app.get('/api/v1/cms/pages/:slug', async (context) => {
    if (!context.get('session').permissions.includes('cms.read')) return forbidden(context);
    const slug = context.req.param('slug');
    const page = await requireCms().getPageDetail(slug);
    if (!page) {
      const code: ApiErrorCode = 'NOT_FOUND';
      return context.json(
        { error: { code, message: 'Página no encontrada.', requestId: context.get('requestId') } },
        statusForCode(code),
      );
    }
    return context.json(PageDetailSchema.parse(contractValue(page)));
  });

  app.get('/api/v1/cms/pages/:slug/revisions', async (context) => {
    if (!context.get('session').permissions.includes('cms.read')) return forbidden(context);
    const slug = context.req.param('slug');
    const items = await requireCms().listRevisions(slug);
    return context.json(PageRevisionListResponseSchema.parse({ items: contractValue(items) }));
  });

  app.put('/api/v1/cms/pages/:slug/draft', async (context) => {
    if (!context.get('session').permissions.includes('cms.edit')) return forbidden(context);
    const slug = context.req.param('slug');
    const input = PageDraftUpdateRequestSchema.safeParse(
      await context.req.json().catch(() => null),
    );
    if (!input.success)
      return badRequest(context, 'Revisá las secciones de la página.', input.error.issues);
    const revision = await requireCms().saveDraft(slug, input.data.sections, cmsContext(context));
    return context.json(PageRevisionSchema.parse(contractValue(revision)));
  });

  app.post('/api/v1/cms/pages/:slug/publish', async (context) => {
    if (!context.get('session').permissions.includes('cms.publish')) return forbidden(context);
    const slug = context.req.param('slug');
    const input = PagePublishRequestSchema.safeParse(await context.req.json().catch(() => null));
    if (!input.success) return badRequest(context, 'Indicá la revisión a publicar.');
    const page = await requireCms().publish(slug, input.data.revisionId, cmsContext(context));
    return context.json(PageDetailSchema.parse(contractValue(page)));
  });

  app.get('/api/v1/cms/media', async (context) => {
    if (!context.get('session').permissions.includes('cms.read')) return forbidden(context);
    const items = await requireCms().listMediaAssets();
    return context.json(MediaAssetListResponseSchema.parse({ items: contractValue(items) }));
  });

  const MEDIA_ALLOWED_CONTENT_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
  const MEDIA_MAX_BYTES = 8 * 1024 * 1024;

  app.post('/api/v1/cms/media', async (context) => {
    if (!context.get('session').permissions.includes('cms.edit')) return forbidden(context);
    const contentType = context.req.header('content-type') ?? '';
    if (!MEDIA_ALLOWED_CONTENT_TYPES.has(contentType))
      return badRequest(context, 'La imagen debe ser JPEG, PNG o WebP.');
    const bytes = new Uint8Array(await context.req.arrayBuffer());
    if (bytes.byteLength === 0) return badRequest(context, 'El archivo está vacío.');
    if (bytes.byteLength > MEDIA_MAX_BYTES)
      return badRequest(context, 'La imagen no puede superar los 8 MB.');

    const { url } = await requireAvatarStorage().uploadMedia(bytes, contentType);
    const asset = await requireCms().recordMediaAsset(
      { contentType, label: context.req.query('label'), url },
      context.get('session').userId,
    );
    return context.json(MediaAssetSchema.parse(contractValue(asset)), 201);
  });

  app.get('/api/v1/scope', async (context) => {
    const session = context.get('session');
    const scope = await requireGeography().resolveScope(
      session.userId,
      session.permissions.includes('sites.access_all'),
    );
    return context.json(ScopeResponseSchema.parse(contractValue(scope)));
  });

  // Zones of the active scope, for any screen that must attach an address to one.
  app.get('/api/v1/zones', async (context) => {
    const items = await requireGeography().listActiveZones(
      context.get('scope')?.operatingSiteId ?? null,
    );
    return context.json(GeographicZoneListResponseSchema.parse({ items: contractValue(items) }));
  });

  app.get('/api/v1/operating-sites', requirePermission('sites.read'), async (context) => {
    const items = await requireGeography().listSites();
    return context.json(OperatingSiteListResponseSchema.parse({ items: contractValue(items) }));
  });

  app.post('/api/v1/operating-sites', requirePermission('sites.manage'), async (context) => {
    const input = OperatingSiteCreateRequestSchema.safeParse(
      await context.req.json().catch(() => null),
    );
    if (!input.success)
      return badRequest(context, 'Revisá los datos de la operación.', input.error.issues);
    const site = await requireGeography().createSite(input.data, geographyContext(context));
    return context.json(OperatingSiteSchema.parse(contractValue(site)), 201);
  });

  app.patch('/api/v1/operating-sites/:id', requirePermission('sites.manage'), async (context) => {
    const params = IdParamSchema.safeParse(context.req.param());
    if (!params.success) return badRequest(context, 'Identificador inválido.', params.error.issues);
    const input = OperatingSiteUpdateRequestSchema.safeParse(
      await context.req.json().catch(() => null),
    );
    if (!input.success)
      return badRequest(context, 'Revisá los datos de la operación.', input.error.issues);
    const site = await requireGeography().updateSite(
      params.data.id,
      input.data,
      geographyContext(context),
    );
    return context.json(OperatingSiteSchema.parse(contractValue(site)));
  });

  app.get('/api/v1/operating-sites/:id/zones', requirePermission('sites.read'), async (context) => {
    const params = IdParamSchema.safeParse(context.req.param());
    if (!params.success) return badRequest(context, 'Identificador inválido.', params.error.issues);
    const items = await requireGeography().listZones(params.data.id);
    return context.json(GeographicZoneListResponseSchema.parse({ items: contractValue(items) }));
  });

  app.post(
    '/api/v1/operating-sites/:id/zones',
    requirePermission('zones.manage'),
    async (context) => {
      const params = IdParamSchema.safeParse(context.req.param());
      if (!params.success)
        return badRequest(context, 'Identificador inválido.', params.error.issues);
      const input = GeographicZoneCreateRequestSchema.safeParse({
        ...((await context.req.json().catch(() => null)) ?? {}),
        operatingSiteId: params.data.id,
      });
      if (!input.success)
        return badRequest(context, 'Revisá los datos de la zona.', input.error.issues);
      const zone = await requireGeography().createZone(input.data, geographyContext(context));
      return context.json(GeographicZoneSchema.parse(contractValue(zone)), 201);
    },
  );

  app.patch('/api/v1/zones/:id', requirePermission('zones.manage'), async (context) => {
    const params = IdParamSchema.safeParse(context.req.param());
    if (!params.success) return badRequest(context, 'Identificador inválido.', params.error.issues);
    const input = GeographicZoneUpdateRequestSchema.safeParse(
      await context.req.json().catch(() => null),
    );
    if (!input.success)
      return badRequest(context, 'Revisá los datos de la zona.', input.error.issues);
    const zone = await requireGeography().updateZone(
      params.data.id,
      input.data,
      geographyContext(context),
    );
    return context.json(GeographicZoneSchema.parse(contractValue(zone)));
  });

  /*
   * Eliminar una zona desactivada. Lo que tenga atado (domicilios, pedidos, zona preferida, barrios)
   * pasa a `moveToZoneId`, una zona activa de la misma operación.
   */
  app.delete('/api/v1/zones/:id', requirePermission('zones.manage'), async (context) => {
    const params = IdParamSchema.safeParse(context.req.param());
    if (!params.success) return badRequest(context, 'Identificador inválido.', params.error.issues);
    const body = (await context.req.json().catch(() => ({}))) as { moveToZoneId?: unknown };
    const moveTo =
      typeof body.moveToZoneId === 'string'
        ? IdParamSchema.safeParse({ id: body.moveToZoneId })
        : null;
    if (moveTo && !moveTo.success) return badRequest(context, 'Revisá la zona destino.');
    const result = await requireGeography().deleteZone(
      params.data.id,
      moveTo?.success ? moveTo.data.id : undefined,
      geographyContext(context),
    );
    return context.json(result);
  });

  // ---- Internal staff messaging (ADR-032). Separate from the customer channel above. ----

  app.get('/api/v1/chat/links', requirePermission('chat.links.manage'), async (context) => {
    const links = await requireChat().listLinks();
    return context.json(ChatLinksResponseSchema.parse(contractValue(links)));
  });

  app.put('/api/v1/chat/links/roles', requirePermission('chat.links.manage'), async (context) => {
    const input = ChatRoleLinkRequestSchema.safeParse(await context.req.json().catch(() => null));
    if (!input.success)
      return badRequest(context, 'Revisá el enlace de roles.', input.error.issues);
    await requireChat().setRoleLink(input.data, chatContext(context));
    return context.json(
      ChatLinksResponseSchema.parse(contractValue(await requireChat().listLinks())),
    );
  });

  app.put('/api/v1/chat/links/users', requirePermission('chat.links.manage'), async (context) => {
    const input = ChatUserLinkRequestSchema.safeParse(await context.req.json().catch(() => null));
    if (!input.success) return badRequest(context, 'Revisá la excepción.', input.error.issues);
    await requireChat().setUserLink(input.data, chatContext(context));
    return context.json(
      ChatLinksResponseSchema.parse(contractValue(await requireChat().listLinks())),
    );
  });

  app.delete(
    '/api/v1/chat/links/users/:id',
    requirePermission('chat.links.manage'),
    async (context) => {
      const params = IdParamSchema.safeParse(context.req.param());
      if (!params.success)
        return badRequest(context, 'Identificador inválido.', params.error.issues);
      await requireChat().removeUserLink(params.data.id, chatContext(context));
      return context.body(null, 204);
    },
  );

  app.get('/api/v1/chat/contacts', requirePermission('chat.use'), async (context) => {
    const items = await requireChat().listContacts(context.get('session').userId);
    return context.json(ChatContactListResponseSchema.parse({ items: contractValue(items) }));
  });

  app.get('/api/v1/chat/presence/statuses', requirePermission('chat.use'), async (context) => {
    const items = await requireChat().listPresenceStatuses();
    return context.json(
      ChatPresenceStatusListResponseSchema.parse({ items: contractValue(items) }),
    );
  });

  app.post('/api/v1/chat/presence/heartbeat', requirePermission('chat.use'), async (context) => {
    const input = ChatHeartbeatRequestSchema.safeParse(await context.req.json().catch(() => ({})));
    if (!input.success) return badRequest(context, 'Estado inválido.', input.error.issues);
    // The user is the session's: presence cannot be asserted on someone else's behalf.
    const presence = await requireChat().heartbeat(
      context.get('session').userId,
      input.data.status,
    );
    return context.json(ChatPresenceEntrySchema.parse(contractValue(presence)));
  });

  app.get('/api/v1/chat/presence', requirePermission('chat.presence.read'), async (context) => {
    const items = await requireChat().listPresence(context.get('session').userId);
    return context.json(ChatPresenceListResponseSchema.parse({ items: contractValue(items) }));
  });

  app.get('/api/v1/chat/conversations', requirePermission('chat.use'), async (context) => {
    const items = await requireChat().listConversations(context.get('session').userId);
    return context.json(ChatConversationListResponseSchema.parse({ items: contractValue(items) }));
  });

  app.post('/api/v1/chat/conversations', requirePermission('chat.use'), async (context) => {
    const input = ChatConversationOpenRequestSchema.safeParse(
      await context.req.json().catch(() => null),
    );
    if (!input.success) return badRequest(context, 'Elegí una persona válida.', input.error.issues);
    const conversation = await requireChat().openDirectConversation(
      input.data.userId,
      chatContext(context),
    );
    return context.json(contractValue(conversation), 201);
  });

  app.get(
    '/api/v1/chat/conversations/:conversationId/messages',
    requirePermission('chat.use'),
    async (context) => {
      const params = ChatConversationParamSchema.safeParse(context.req.param());
      if (!params.success)
        return badRequest(context, 'Conversación inválida.', params.error.issues);
      const query = ChatMessageQuerySchema.safeParse(context.req.query());
      if (!query.success) return badRequest(context, 'Filtros inválidos.', query.error.issues);
      const items = await requireChat().listMessages(
        params.data.conversationId,
        context.get('session').userId,
        query.data,
      );
      return context.json(ChatMessageListResponseSchema.parse({ items: contractValue(items) }));
    },
  );

  app.post(
    '/api/v1/chat/conversations/:conversationId/messages',
    requirePermission('chat.use'),
    async (context) => {
      const params = ChatConversationParamSchema.safeParse(context.req.param());
      if (!params.success)
        return badRequest(context, 'Conversación inválida.', params.error.issues);
      const input = ChatMessageCreateRequestSchema.safeParse(
        await context.req.json().catch(() => null),
      );
      if (!input.success) return badRequest(context, 'Escribí un mensaje.', input.error.issues);
      const message = await requireChat().sendMessage(
        params.data.conversationId,
        input.data.body,
        chatContext(context),
      );
      return context.json(ChatMessageSchema.parse(contractValue(message)), 201);
    },
  );

  app.post(
    '/api/v1/chat/conversations/:conversationId/locations',
    requirePermission('chat.use'),
    async (context) => {
      const params = ChatConversationParamSchema.safeParse(context.req.param());
      if (!params.success)
        return badRequest(context, 'Conversación inválida.', params.error.issues);
      const input = ChatLocationCreateRequestSchema.safeParse(
        await context.req.json().catch(() => null),
      );
      if (!input.success) return badRequest(context, 'Ubicación inválida.', input.error.issues);
      const message = await requireChat().sendLocation(
        params.data.conversationId,
        input.data,
        chatContext(context),
      );
      return context.json(ChatMessageSchema.parse(contractValue(message)), 201);
    },
  );

  // Sharing a customer or order reference needs its own grant: a user may hold chat.use without
  // being able to point colleagues at customer records (ADR-032).
  app.post(
    '/api/v1/chat/conversations/:conversationId/references',
    requirePermission('chat.share_reference'),
    async (context) => {
      const params = ChatConversationParamSchema.safeParse(context.req.param());
      if (!params.success)
        return badRequest(context, 'Conversación inválida.', params.error.issues);
      const input = ChatReferenceCreateRequestSchema.safeParse(
        await context.req.json().catch(() => null),
      );
      if (!input.success) return badRequest(context, 'Referencia inválida.', input.error.issues);
      const message = await requireChat().sendReference(
        params.data.conversationId,
        input.data,
        chatContext(context),
      );
      return context.json(ChatMessageSchema.parse(contractValue(message)), 201);
    },
  );

  app.post(
    '/api/v1/chat/conversations/:conversationId/read',
    requirePermission('chat.use'),
    async (context) => {
      const params = ChatConversationParamSchema.safeParse(context.req.param());
      if (!params.success)
        return badRequest(context, 'Conversación inválida.', params.error.issues);
      await requireChat().markRead(params.data.conversationId, context.get('session').userId);
      return context.body(null, 204);
    },
  );

  app.post(
    '/api/v1/chat/conversations/:conversationId/archive',
    requirePermission('chat.use'),
    async (context) => {
      const params = ChatConversationParamSchema.safeParse(context.req.param());
      if (!params.success)
        return badRequest(context, 'Conversación inválida.', params.error.issues);
      await requireChat().archiveConversation(
        params.data.conversationId,
        context.get('session').userId,
      );
      return context.body(null, 204);
    },
  );

  // Scheduled retention. Authenticated by a shared secret rather than a session: no person triggers
  // it. With no secret configured the endpoint refuses everyone, which is the safe direction.
  /**
   * Mantiene despierto el proyecto de Supabase.
   *
   * Los proyectos gratuitos se pausan tras unos días sin actividad, y uno pausado no sólo deja sin
   * ingreso por Google: rompe el build del frontend, que lee las variables de Supabase al compilar.
   * Fue exactamente lo que dejó al proyecto web congelado cuatro commits atrás.
   *
   * No hay nada que escribir: los datos de Verdeo viven en Neon, y de Supabase sólo tenemos la URL
   * y la clave publicable. Lo que cuenta como actividad es una petición a su API.
   *
   * De paso toca Neon con un `select 1`. No hace falta para mantenerlo vivo —Neon reanuda el cómputo
   * solo al conectarse— pero convierte esto en un canario diario: si la base no responde, se entera
   * el cron y no un operador a las nueve de la mañana.
   */
  const keepAlive = async (context: Context<{ Variables: AppVariables }>) => {
    const provided = context.req.header('authorization');
    if (!options.cronSecret || provided !== `Bearer ${options.cronSecret}`)
      return forbidden(context);

    const supabase = options.supabasePing
      ? await options.supabasePing()
      : { detail: 'sin configurar', ok: false };

    /*
     * La escritura es la que mantiene vivo el proyecto; el ping de arriba sólo dice si responde.
     *
     * Estuvieron juntos bajo un mismo nombre y eso costó una pausa: el cron corría todos los días,
     * el log decía que Supabase respondía, y el proyecto se pausó igual porque nunca se tocaba la
     * base. Separados, el log dice cuál de las dos cosas pasó.
     */
    const supabaseWrite = options.supabaseTouch
      ? await options.supabaseTouch()
      : { detail: 'sin configurar', ok: false };

    let database = { detail: 'sin configurar', ok: false };
    if (options.databasePing) {
      try {
        await options.databasePing();
        database = { detail: 'responde', ok: true };
      } catch (error) {
        database = {
          detail: error instanceof Error ? error.message : 'fallo desconocido',
          ok: false,
        };
      }
    }

    /*
     * Después de la escritura de arriba y sin que su resultado cambie la respuesta: si la
     * copia falla, el proyecto igual quedó con actividad y el detalle queda en el log.
     */
    let auditMirror: { copied: number; detail: string; ok: boolean } = {
      copied: 0,
      detail: 'sin configurar',
      ok: false,
    };
    if (options.auditMirror) {
      try {
        auditMirror = await options.auditMirror.sync();
      } catch (error) {
        auditMirror = {
          copied: 0,
          detail: error instanceof Error ? error.message : 'fallo desconocido',
          ok: false,
        };
      }
    }

    (context.get('logger') ?? options.logger).info({
      auditMirror,
      database,
      event: 'cron.keep_alive',
      supabase,
      supabaseWrite,
    });
    // 200 aunque algo falle: un cron que devuelve error se reintenta y se apaga solo tras varios
    // fallos, justo cuando más falta hace que siga pasando. El estado va en el cuerpo.
    return context.json({ auditMirror, database, supabase, supabaseWrite });
  };

  app.get('/api/v1/cron/keep-alive', keepAlive);
  app.post('/api/v1/cron/keep-alive', keepAlive);

  /**
   * GET además de POST porque los Cron Jobs de Vercel invocan con GET.
   *
   * Estuvo sólo como POST y el cron diario le pegó a un 404 durante todo ese tiempo: la purga de
   * mensajes nunca corrió. Se conserva el POST para poder dispararla a mano sin ambigüedad.
   */
  const chatRetention = async (context: Context<{ Variables: AppVariables }>) => {
    const provided = context.req.header('authorization');
    if (!options.cronSecret || provided !== `Bearer ${options.cronSecret}`)
      return forbidden(context);
    const result = await requireChat().purgeExpiredMessages(
      options.chatRetentionDays ?? DEFAULT_CHAT_RETENTION_DAYS,
      {
        actorUserId: 'system',
        correlationId: context.get('requestId'),
        requestId: context.get('requestId'),
        source: 'cron',
      },
    );
    return context.json(ChatPurgeResponseSchema.parse(contractValue(result)));
  };

  app.get('/api/v1/cron/chat-retention', chatRetention);
  app.post('/api/v1/cron/chat-retention', chatRetention);

  // Registered before `/customers/:id` on purpose: a literal segment must not be read as an id.
  app.get('/api/v1/customers/merge-candidates', async (context) => {
    const permissions = context.get('session').permissions;
    if (!permissions.includes('customers.merge')) return forbidden(context);
    const items = await requireOperations().listMergeCandidates(50);
    return context.json(MergeCandidateListResponseSchema.parse(contractValue({ items })));
  });

  app.get('/api/v1/customers', async (context) => {
    const session = context.get('session');
    if (!session.permissions.includes('customers.read')) return forbidden(context);
    const query = CustomerListQuerySchema.safeParse(context.req.query());
    if (!query.success)
      return badRequest(context, 'Los filtros de clientes no son válidos.', query.error.issues);
    // Los archivados sólo con su permiso (2026-11-05); sin estado pedido, no salen.
    if (
      query.data.status === 'archived' &&
      !session.permissions.includes('customers.view_archived')
    )
      return forbidden(context);
    const includeSensitive = session.permissions.includes('customers.view_sensitive');
    // Con orden o desplazamiento, la lista de Clientes 2; si no, la de siempre (por cursor).
    const browsing = query.data.sort !== undefined || query.data.offset !== undefined;
    const page = browsing
      ? await requireOperations().browseCustomers(scoped(context, query.data), includeSensitive)
      : await requireOperations().listCustomers(scoped(context, query.data), includeSensitive);
    return context.json(CustomerListResponseSchema.parse(contractValue(page)));
  });

  /** The column catalog the export picker renders from — never a hardcoded list in the dashboard. */
  app.get('/api/v1/customers/export/columns', (context) => {
    if (!context.get('session').permissions.includes('customers.read')) return forbidden(context);
    return context.json({
      defaults: DEFAULT_CUSTOMER_EXPORT_COLUMNS,
      items: CUSTOMER_EXPORT_COLUMN_CATALOG,
    });
  });

  app.get('/api/v1/customers/export', async (context) => {
    const session = context.get('session');
    if (!session.permissions.includes('customers.read')) return forbidden(context);
    const query = CustomerExportQuerySchema.safeParse(context.req.query());
    if (!query.success)
      return badRequest(context, 'Los filtros de exportación no son válidos.', query.error.issues);
    if (
      query.data.status === 'archived' &&
      !session.permissions.includes('customers.view_archived')
    )
      return forbidden(context);

    // Internal notes are staff annotation about the customer, so exporting them needs the same
    // gate that shows them on screen.
    const requested = query.data.columns
      ? query.data.columns.split(',').map((value) => value.trim())
      : DEFAULT_CUSTOMER_EXPORT_COLUMNS;
    const columns = session.permissions.includes('customers.view_sensitive')
      ? requested
      : requested.filter((key) => key !== 'internalNotes');

    const rows = await requireOperations().exportCustomers(
      scoped(context, {
        ...(query.data.search ? { search: query.data.search } : {}),
        ...(query.data.status ? { status: query.data.status } : {}),
      }),
      operationsContext(context),
    );
    const workbook = buildCustomersExcel(rows, columns);
    context.header('cache-control', 'private, no-store');
    context.header('content-disposition', 'attachment; filename="verdeo-clientes.xlsx"');
    context.header(
      'content-type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );
    return context.body(workbook);
  });

  app.post('/api/v1/customers', async (context) => {
    if (!context.get('session').permissions.includes('customers.create')) return forbidden(context);
    const input = CustomerCreateRequestSchema.safeParse(await context.req.json().catch(() => null));
    if (!input.success) {
      const code: ApiErrorCode = 'BAD_REQUEST';
      return context.json(
        {
          error: {
            code,
            details: input.error.issues,
            message: 'Revisá los datos del cliente.',
            requestId: context.get('requestId'),
          },
        },
        statusForCode(code),
      );
    }
    const customer = await requireOperations().createCustomer(
      scoped(context, input.data),
      operationsContext(context),
    );
    return context.json(
      CustomerListResponseSchema.parse({ items: [contractValue(customer)], nextCursor: null })
        .items[0],
      201,
    );
  });

  /**
   * Arma la vista previa de unos pedidos importados: lo mismo para una planilla y para unos emails.
   *
   * No escribe nada. Devuelve, por pedido, el cliente con el que coincide —por celular, por email,
   * por nombre exacto, o los parecidos para que alguien elija— y la oferta del menú que corresponde
   * a cada variedad. Lo que no coincide se dice, no se adivina.
   */
  const buildOrderImportPreview = async (
    context: Context<{ Variables: AppVariables }>,
    parsed: {
      inquiries?: readonly OrderInquiry[];
      rows: readonly OrderImportRow[];
      unreadable?: number;
    },
    /** La localidad del asunto de un correo ("Pedido online Neuquén"): pesa más que la ciudad de arriba. */
    subjectHint: string | null = null,
  ) => {
    type SitePreview = {
      matches: readonly {
        customerMatch: unknown;
        duplicateOf: string | null;
        existingOrders?: readonly { publicNumber: string; summary: string }[];
        itemDishes?: readonly (readonly string[] | null)[];
        itemMatches: readonly (string | null)[];
        notices?: readonly string[];
        rowNumber: number;
      }[];
      menuId?: string | null;
      offerings: readonly { id: string; label: string }[];
      periodNotice?: string | null;
    };
    const operations = requireOperations();
    const session = context.get('session');
    const scope = await requireGeography().resolveScope(
      session.userId,
      session.permissions.includes('sites.access_all'),
    );
    const currentSite = context.get('scope')?.operatingSiteId ?? null;
    /*
     * La vista previa de cada ciudad a la que puede ir el pedido.
     *
     * Con "Todas las ciudades" arriba no hay ciudad que tomar, y los pedidos no tienen cómo existir
     * sin una: fallaban recién al importar. Se ofrece elegirla pedido por pedido, y como cada ciudad
     * puede tener su menú, lo que coincide se calcula para todas.
     */
    const sitePreviews: { name: string; preview: SitePreview; siteId: string }[] = [];
    const delivery = new Map<
      string,
      { defaultDate: string; options: { date: string; weekday: number }[] }
    >();
    for (const site of scope.sites) {
      const preview = (await operations.previewOrderImport(parsed.rows, site.id)) as SitePreview;
      sitePreviews.push({ name: site.displayName ?? '', preview, siteId: site.id });
      if (preview.menuId && operations.deliveryOptionsForMenu) {
        delivery.set(
          site.id,
          DeliveryOptionsResponseSchema.parse(
            await operations.deliveryOptionsForMenu(preview.menuId, site.id),
          ),
        );
      }
    }
    const previewOf = (siteId: string | null) =>
      sitePreviews.find((item) => item.siteId === siteId)?.preview;
    const fallback =
      sitePreviews.length > 0
        ? null
        : ((await operations.previewOrderImport(parsed.rows, currentSite)) as SitePreview);
    const onlySite = scope.sites.length === 1 ? (scope.sites[0]?.id ?? null) : null;
    const siteOptions = scope.sites.map((site) => ({
      // El servicio los devuelve aunque su tipo no los declare.
      aliases: [
        (site as { slug?: string }).slug ?? '',
        (site as { orderPrefix?: string }).orderPrefix ?? '',
      ],
      id: site.id,
      name: site.displayName ?? '',
    }));
    const methods = await activePaymentMethods();
    return OrderImportPreviewResponseSchema.parse({
      inquiries: parsed.inquiries ?? [],
      items: parsed.rows.map((row) => {
        /*
         * Lo que dice el mail primero: un pedido de Córdoba es de Córdoba aunque arriba diga otra.
         *
         * También el asunto (2026-12-10). La lista ya ubicaba cada correo por su asunto, pero la
         * vista previa sólo miraba el cuerpo: un pedido de Neuquén sin "Ciudad" en el cuerpo, abierto
         * con Mendoza elegida arriba, se cargaba en Mendoza.
         */
        const fromMail =
          matchLocalityToSite(row.locality, siteOptions) ??
          matchLocalityToSite(subjectHint, siteOptions);
        const operatingSiteId = fromMail ?? currentSite ?? onlySite;
        const preview =
          previewOf(operatingSiteId) ?? fallback ?? (sitePreviews[0]?.preview as SitePreview);
        const known = operatingSiteId !== null || fallback !== null;
        const match = preview.matches.find((item) => item.rowNumber === row.rowNumber);
        const localityNotice =
          (row.locality ?? subjectHint) && !fromMail && scope.sites.length > 1
            ? [
                `El correo dice «${row.locality ?? subjectHint ?? ''}» y no sabemos qué ciudad es: revisala.`,
              ]
            : [];
        /*
         * El medio de pago es uno de los configurados, nunca el texto como vino: "trasferencia"
         * se guardó tal cual y llegó así al mensaje del cliente. Lo que no se reconoce queda vacío
         * para elegirlo, con un aviso.
         */
        const payment = methods
          ? matchPaymentMethod(row.paymentExpectation, methods)
          : row.paymentExpectation;
        const paymentNotice =
          row.paymentExpectation && !payment
            ? [`No reconocimos el medio de pago «${row.paymentExpectation}»: elegilo de la lista.`]
            : [];
        /*
         * La dirección llega en una sola línea ("Calle 123 4B, Palermo"): el detalle va a la línea 2,
         * que no se busca en el mapa (2026-10-24). Se ve y se corrige en la vista previa.
         */
        const address = row.deliveryAddress ? splitAddressDetail(row.deliveryAddress) : null;
        return {
          ...row,
          deliveryAddress: address?.line1 ?? null,
          deliveryAddressLine2: address?.line2 ?? null,
          paymentExpectation: payment,
          customerMatch: match?.customerMatch ?? {
            candidates: [],
            customerId: null,
            displayName: null,
            kind: 'nuevo',
          },
          duplicateOf: known ? (match?.duplicateOf ?? null) : null,
          existingOrders: known ? (match?.existingOrders ?? []) : [],
          items: row.items.map((item, index) => ({
            ...item,
            // Los platos de un Intuitivo armado por variedades salen del menú publicado.
            dishes: (known ? match?.itemDishes?.[index] : null) ?? item.dishes,
            offeringId: known ? (match?.itemMatches[index] ?? null) : null,
          })),
          notices: [
            ...((row as { notices?: string[] }).notices ?? []),
            ...(fallback ? (match?.notices ?? []) : []),
            ...(fallback?.periodNotice ? [fallback.periodNotice] : []),
            ...localityNotice,
            ...paymentNotice,
          ],
          operatingSiteId,
          bySite: Object.fromEntries(
            sitePreviews.map(({ preview: sitePreview, siteId }) => {
              const siteMatch = sitePreview.matches.find(
                (item) => item.rowNumber === row.rowNumber,
              );
              return [
                siteId,
                {
                  duplicateOf: siteMatch?.duplicateOf ?? null,
                  existingOrders: siteMatch?.existingOrders ?? [],
                  items: row.items.map((item, index) => ({
                    dishes: siteMatch?.itemDishes?.[index] ?? item.dishes,
                    offeringId: siteMatch?.itemMatches[index] ?? null,
                  })),
                  notices: [
                    ...(siteMatch?.notices ?? []),
                    // Entre períodos: a cuál va, o por qué no hay a cuál (2026-12-14).
                    ...(sitePreview.periodNotice
                      ? [sitePreview.periodNotice]
                      : sitePreview.offerings.length === 0
                        ? ['Esta ciudad no tiene un menú publicado: no se puede importar a ella.']
                        : []),
                  ],
                },
              ];
            }),
          ),
        };
      }),
      offerings:
        (previewOf(currentSite ?? onlySite) ?? fallback ?? sitePreviews[0]?.preview)?.offerings ??
        [],
      sites: sitePreviews.map(({ name, preview, siteId }) => ({
        deliveryDefault: delivery.get(siteId)?.defaultDate ?? '',
        deliveryOptions: delivery.get(siteId)?.options ?? [],
        id: siteId,
        name,
        offerings: preview.offerings,
      })),
      unreadable: parsed.unreadable ?? 0,
    });
  };

  /** Paso 1 con una planilla: leerla y decir con qué coincide cada fila. */
  app.post('/api/v1/orders/import/preview', async (context) => {
    if (!context.get('session').permissions.includes('orders.create')) return forbidden(context);
    const body = await context.req.parseBody().catch(() => null);
    const file = body?.file;
    if (!(file instanceof File)) {
      return badRequest(context, 'Adjuntá un archivo CSV o Excel (.xlsx) en el campo file.');
    }
    try {
      return context.json(
        await buildOrderImportPreview(context, { rows: await parseOrderImport(file) }),
      );
    } catch (error) {
      if (error instanceof OrderImportError)
        return badRequest(context, error.message, error.details);
      throw error;
    }
  });

  /**
   * Paso 1 con los emails del formulario del sitio, pegados tal como llegan.
   *
   * Lo que no trae ninguna cantidad vuelve aparte como consulta, con su mensaje: una persona que
   * manda el formulario todo en cero casi siempre quiere preguntar algo, y convertirlo en un pedido
   * vacío —o descartarlo— lo perdería.
   */
  app.post('/api/v1/orders/import/preview-email', async (context) => {
    if (!context.get('session').permissions.includes('orders.create')) return forbidden(context);
    const input = OrderImportEmailPreviewRequestSchema.safeParse(
      await context.req.json().catch(() => null),
    );
    if (!input.success)
      return badRequest(context, 'Pegá el texto de los emails.', input.error.issues);

    const parsed = parseOrderEmails(input.data.text);
    if (parsed.rows.length === 0 && parsed.inquiries.length === 0) {
      return badRequest(
        context,
        'No encontré ningún pedido en el texto. Pegá los emails tal como llegan, con el celular, la dirección y las cantidades.',
      );
    }
    return context.json(await buildOrderImportPreview(context, parsed));
  });

  /**
   * Paso 2: crear los pedidos con lo que una persona resolvió.
   *
   * Entran como borradores, igual que los que llegan por la web: un dato de afuera necesita que
   * alguien lo confirme. Una fila que falla no frena a las demás —se informa cuál y por qué—,
   * porque rechazar las cien por una es hacer repetir todo el trabajo.
   */
  /**
   * Crear los pedidos de unas filas ya revisadas: el paso 2 de importar.
   *
   * Es la misma lógica para lo que se importa pegando emails o una planilla y para lo que se
   * aprueba desde la bandeja de pedidos que llegaron por correo, así que vive en un solo lugar.
   */
  const importOrderRows = async (
    context: Context<{ Variables: AppVariables }>,
    rows: z.infer<typeof OrderImportConfirmRequestSchema>['rows'],
    initialStatus: 'CONFIRMED' | 'DRAFT' = 'DRAFT',
    batchId?: string,
  ) => {
    const operations = requireOperations();
    const session = context.get('session');
    const scope = await requireGeography().resolveScope(
      session.userId,
      session.permissions.includes('sites.access_all'),
    );
    const currentSite = context.get('scope')?.operatingSiteId ?? null;
    // El menú de cada ciudad de la tanda: se busca una vez, aunque vengan cien pedidos.
    const menus = new Map<string | null, { cycle: { closeAt: string }; id: string } | null>();
    const menuOf = async (siteId: string | null) => {
      if (!menus.has(siteId)) {
        menus.set(
          siteId,
          (await (operations.menuForOrders ?? operations.currentPublishedMenu).call(
            operations,
            siteId,
          )) as {
            cycle: { closeAt: string };
            id: string;
          } | null,
        );
      }
      return menus.get(siteId) ?? null;
    };

    /*
     * Los clientes que se crean en esta misma tanda.
     *
     * Dos emails de una misma persona nueva llegan los dos como "cliente nuevo", porque cuando se
     * armó la vista previa todavía no existía. Sin esto se crearían dos clientes con el mismo
     * celular. Se reconocen por el celular argentino y por el email, igual que contra la base.
     */
    const creadosEnLaTanda = new Map<string, string>();
    const clavesDe = (row: { email: string | null; phone: string | null }) => [
      ...(row.phone && argentinePhoneKey(row.phone) ? [`tel:${argentinePhoneKey(row.phone)}`] : []),
      ...(row.email ? [`mail:${row.email.trim().toLocaleLowerCase('es-AR')}`] : []),
    ];

    const failed: { reason: string; rowNumber: number }[] = [];
    let created = 0;
    const orderIds: string[] = [];
    // Qué pedido quedó de cada fila: es lo que muestra la conciliación al terminar.
    const results: { orderId: string; publicNumber: string; rowNumber: number }[] = [];
    /*
     * Lo que esta misma tanda ya creó: tocar "Importar" dos veces o reintentar después de un corte
     * no vuelve a crear esos pedidos, dice cuáles eran. Así se duplicaron pedidos el 2026-10-13.
     */
    const keyOf = (rowNumber: number) => (batchId ? `${batchId}:${String(rowNumber)}` : undefined);
    const yaCreados = new Map(
      (batchId && operations.ordersByImportKeys
        ? await operations.ordersByImportKeys(rows.map((row) => keyOf(row.rowNumber) ?? ''))
        : []
      ).map((order) => [order.importKey, order] as const),
    );
    const methods = await activePaymentMethods();
    for (const row of rows) {
      const previo = yaCreados.get(keyOf(row.rowNumber) ?? null);
      const payment = methods
        ? matchPaymentMethod(row.paymentExpectation, methods)
        : row.paymentExpectation;
      if (!payment && !previo) {
        failed.push({
          reason: `El medio de pago «${row.paymentExpectation}» no es uno de los configurados.`,
          rowNumber: row.rowNumber,
        });
        continue;
      }
      if (previo) {
        results.push({
          orderId: previo.id,
          publicNumber: previo.publicNumber,
          rowNumber: row.rowNumber,
        });
        continue;
      }
      try {
        // La ciudad se valida acá: viene del navegador, y una que la sesión no alcanza no entra.
        if (row.operatingSiteId && !scope.sites.some((site) => site.id === row.operatingSiteId)) {
          failed.push({ reason: 'No tenés acceso a esa ciudad.', rowNumber: row.rowNumber });
          continue;
        }
        const siteId = row.operatingSiteId ?? currentSite;
        const menu = await menuOf(siteId);
        if (!menu) {
          failed.push({
            reason: 'No hay un menú publicado para esta ciudad.',
            rowNumber: row.rowNumber,
          });
          continue;
        }
        let customerId = row.customerId;
        if (!customerId) {
          customerId =
            clavesDe(row)
              .map((clave) => creadosEnLaTanda.get(clave))
              .find((id) => id !== undefined) ?? null;
        }
        if (!customerId) {
          // Un email mal escrito no tiene que impedir el pedido: se crea el cliente sin él.
          const email = row.email && z.email().safeParse(row.email).success ? row.email : null;
          const customer = (await operations.createCustomer(
            {
              displayName: row.customerName,
              ...(email ? { email } : {}),
              // Destildado "es cliente nuevo": ya era cliente antes de cargarse acá.
              ...(row.customerIsNew === false ? { isNewOverride: false } : {}),
              operatingSiteId: siteId,
              ...(row.phone ? { phone: row.phone } : {}),
            } as never,
            operationsContext(context),
          )) as { id: string };
          customerId = customer.id;
          for (const clave of clavesDe(row)) creadosEnLaTanda.set(clave, customerId);
        }
        const createdOrder = await operations.createOrder(
          {
            customerId,
            deliveryAddress: row.deliveryAddress ?? '',
            ...(row.deliveryAddressLine2 ? { deliveryAddressLine2: row.deliveryAddressLine2 } : {}),
            // El elegido en la vista previa; el servidor lo valida contra los días de la ciudad.
            deliveryDate: row.deliveryDate ?? deliveryDateFor(menu.cycle.closeAt),
            dietaryInstructions: [],
            initialStatus,
            items: row.items.map((item) => ({
              offeringId: item.offeringId,
              quantityUnits: item.quantityUnits,
              ...(item.dishes.length > 0 ? { selectedDishNames: item.dishes } : {}),
            })),
            // Una lista corta acá es un plato que no se leyó: no entra como un Intuitivo más chico.
            requireFullComposition: true,
            menuId: menu.id,
            ...(row.notes ? { notes: row.notes } : {}),
            operatingSiteId: siteId,
            paymentExpectation: payment,
            /*
             * El origen sale de la fila y es un valor que la API sabe leer de vuelta.
             *
             * Antes era un literal que no estaba en el enum de orígenes, pasado con un `as never`
             * que apagaba la comprobación de tipos: el pedido se creaba y la lista de pedidos
             * dejaba de poder leerlo. La prueba de este endpoint lee el valor contra el enum.
             */
            source: row.kind === 'email' ? 'email' : 'spreadsheet_import',
            ...(keyOf(row.rowNumber) ? { importKey: keyOf(row.rowNumber) } : {}),
          } as never,
          operationsContext(context),
        );
        const createdRow = createdOrder as { id?: unknown; publicNumber?: unknown } | null;
        if (typeof createdRow?.id === 'string') {
          orderIds.push(createdRow.id);
          results.push({
            orderId: createdRow.id,
            publicNumber:
              typeof createdRow.publicNumber === 'string' ? createdRow.publicNumber : '',
            rowNumber: row.rowNumber,
          });
        }
        created += 1;
      } catch (error) {
        failed.push({
          reason: error instanceof Error ? error.message : 'No se pudo crear el pedido.',
          rowNumber: row.rowNumber,
        });
      }
    }
    return { created, failed, orderIds, results } as const;
  };
  app.post('/api/v1/orders/import', async (context) => {
    if (!context.get('session').permissions.includes('orders.create')) return forbidden(context);
    const input = OrderImportConfirmRequestSchema.safeParse(
      await context.req.json().catch(() => null),
    );
    if (!input.success) return badRequest(context, 'Revisá las filas.', input.error.issues);

    if (input.data.confirm && !context.get('session').permissions.includes('orders.confirm'))
      return forbidden(context);
    const result = await importOrderRows(
      context,
      input.data.rows,
      input.data.confirm ? 'CONFIRMED' : 'DRAFT',
      input.data.batchId,
    );
    const { created, failed, orderIds, results } = result;
    return context.json(
      OrderImportConfirmResponseSchema.parse({ created, failed, orderIds, results }),
      created > 0 ? 201 : 200,
    );
  });
  /*
   * Correo entrante: los mails de pedidos que manda solo el Google Apps Script de la cuenta.
   *
   * Sin sesión —lo llama un script, no una persona— y por eso firmado: el script calcula un
   * HMAC-SHA256 del cuerpo con `INBOUND_EMAIL_SECRET` y lo manda en `x-verdeo-signature`. Sin el
   * secreto configurado rechaza todo: un endpoint abierto dejaría inyectar pedidos falsos.
   *
   * No crea el pedido: lo lee con el mismo lector de "Pegar emails" y lo deja pendiente para que una
   * persona lo revise. Es idempotente por id de Gmail, así que el script puede reintentar.
   */
  /*
   * La firma del script, para los mails y para el reporte de cada corrida. Un rechazo se cuenta
   * (2026-11-11): un 403 no deja otro rastro, y un secreto distinto entre Vercel y el script se veía
   * igual que un script apagado. Contar no puede fallar la respuesta.
   */
  const readSignedInbound = async (
    context: Context<{ Variables: AppVariables }>,
  ): Promise<{ json: unknown } | { response: Response }> => {
    const secret = options.inboundEmailSecret;
    const inbound = options.inboundEmails;
    if (!secret || !inbound) return { response: forbidden(context) };
    const raw = await context.req.text();
    const provided = (context.req.header('x-verdeo-signature') ?? '').replace(/^sha256=/, '');
    const expected = createHmac('sha256', secret).update(raw).digest('hex');
    const valid =
      provided.length === expected.length &&
      timingSafeEqual(Buffer.from(provided, 'utf8'), Buffer.from(expected, 'utf8'));
    if (!valid) {
      await inbound.recordRejection?.('firma').catch(() => undefined);
      return { response: forbidden(context) };
    }
    try {
      return { json: JSON.parse(raw) as unknown };
    } catch {
      return { json: null };
    }
  };

  app.post('/api/v1/inbound/email', async (context) => {
    const signed = await readSignedInbound(context);
    if ('response' in signed) return signed.response;
    const inbound = options.inboundEmails;
    if (!inbound) return forbidden(context);
    const input = InboundEmailIngestSchema.safeParse(signed.json);
    if (!input.success) {
      await inbound.recordRejection?.('formato').catch(() => undefined);
      return badRequest(context, 'El mail no tiene el formato esperado.', input.error.issues);
    }

    // El lector espera el mail con su encabezado, como cuando se pega uno reenviado.
    const text = [
      `From: ${input.data.from}`,
      `Date: ${input.data.date}`,
      `Subject: ${input.data.subject}`,
      '',
      input.data.body,
    ].join('\n');
    const parsed = parseOrderEmails(text);
    const status =
      parsed.rows.length > 0 ? 'pending' : parsed.inquiries.length > 0 ? 'inquiry' : 'unreadable';
    const receivedAt = new Date(input.data.date);
    const result = await inbound.store(
      {
        body: input.data.body,
        fromAddress: input.data.from,
        gmailMessageId: input.data.messageId,
        receivedAt: Number.isNaN(receivedAt.getTime()) ? new Date() : receivedAt,
        subject: input.data.subject,
      },
      parsed,
      status,
    );
    (context.get('logger') ?? options.logger).info({
      event: 'inbound.email',
      status: result.stored ? status : 'duplicate',
    });
    return context.json({ id: result.id, status: result.stored ? status : 'duplicate' });
  });

  /*
   * El reporte de una corrida del script de Gmail (2026-11-11), firmado igual que los mails. Lo
   * manda al terminar si encontró o falló algo, y si no cada 30 minutos: con eso el estado del
   * sistema distingue un script que anda sin pedidos de uno apagado.
   */
  app.post('/api/v1/inbound/run', async (context) => {
    const signed = await readSignedInbound(context);
    if ('response' in signed) return signed.response;
    const inbound = options.inboundEmails;
    if (!inbound?.recordRun) return forbidden(context);
    const input = InboundEmailRunReportSchema.safeParse(signed.json);
    if (!input.success) {
      await inbound.recordRejection?.('formato').catch(() => undefined);
      return badRequest(context, 'El reporte no tiene el formato esperado.', input.error.issues);
    }
    await inbound.recordRun({ ...input.data, ranAt: new Date(input.data.ranAt) });
    (context.get('logger') ?? options.logger).info({
      event: 'inbound.run',
      failed: input.data.failed,
      sentNew: input.data.sentNew,
    });
    return context.json({ ok: true });
  });

  const requireInbound = () => {
    if (!options.inboundEmails) throw new Error('Inbound email engine is not configured');
    return options.inboundEmails;
  };

  /** "Menú Keto 400 × 2 · …" y el nombre del cliente, sacados de lo que leyó el lector. */
  const inboundSummary = (parsed: unknown) => {
    const value = parsed as Partial<ReturnType<typeof parseOrderEmails>> | null;
    const row = value?.rows?.[0];
    const inquiry = value?.inquiries?.[0];
    return {
      customerName: row?.customerName ?? inquiry?.customerName ?? null,
      itemsSummary: row
        ? row.items
            .map((item) =>
              `${item.variety ?? '?'} ${item.size ?? ''} × ${String(item.quantityUnits)}`.replace(
                /\s+/g,
                ' ',
              ),
            )
            .join(' · ')
        : inquiry
          ? 'Consulta'
          : 'Sin pedido reconocible',
    };
  };

  app.get('/api/v1/inbound-emails', async (context) => {
    if (!context.get('session').permissions.includes('orders.create')) return forbidden(context);
    const wanted = context.req.query('status');
    const statuses =
      wanted === 'all'
        ? (['pending', 'inquiry', 'unreadable', 'approved', 'discarded'] as const)
        : (['pending', 'inquiry', 'unreadable'] as const);
    const rows = await requireInbound().list(statuses, 50);
    /*
     * Cada correo con su ciudad, sacada del asunto (2026-11-06): la lista muestra sólo los de la
     * ciudad elegida arriba, y los de ciudades a las que la persona no tiene acceso no salen. Uno
     * cuyo asunto no dice una ciudad reconocible sale en todas, para que no se pierda.
     */
    const session = context.get('session');
    const scope = await requireGeography().resolveScope(
      session.userId,
      session.permissions.includes('sites.access_all'),
    );
    const allSites = (
      (await requireGeography().listSites()) as readonly {
        displayName: string | null;
        id: string;
        orderPrefix: string;
        slug: string;
      }[]
    ).map((site) => ({
      aliases: [site.slug, site.orderPrefix],
      id: site.id,
      name: site.displayName ?? '',
    }));
    const allowed = new Set(scope.sites.map((site) => site.id));
    const current = context.get('scope')?.operatingSiteId ?? null;
    const items = rows
      .map((row) => {
        const parsed = row.parsed as Partial<ReturnType<typeof parseOrderEmails>> | null;
        const siteId = matchLocalityToSite(
          subjectLocality(row.subject) ?? parsed?.rows?.[0]?.locality ?? null,
          allSites,
        );
        return {
          fromAddress: row.fromAddress,
          id: row.id,
          operatingSiteId: siteId,
          receivedAt: row.receivedAt,
          siteName: allSites.find((site) => site.id === siteId)?.name ?? null,
          status: row.status,
          subject: row.subject,
          ...inboundSummary(row.parsed),
        };
      })
      .filter(
        (item) =>
          item.operatingSiteId === null ||
          (allowed.has(item.operatingSiteId) && (!current || item.operatingSiteId === current)),
      );
    return context.json(InboundEmailListResponseSchema.parse({ items }));
  });

  /*
   * Abrir un pedido que llegó por correo: el mail original y la vista previa armada ahora, contra
   * el menú y los clientes de hoy (no los del momento en que llegó).
   */
  app.get('/api/v1/inbound-emails/:id', async (context) => {
    if (!context.get('session').permissions.includes('orders.create')) return forbidden(context);
    const params = IdParamSchema.safeParse(context.req.param());
    if (!params.success) return badRequest(context, 'El pedido no es válido.');
    const row = await requireInbound().get(params.data.id);
    if (!row) {
      const code: ApiErrorCode = 'NOT_FOUND';
      return context.json(
        {
          error: {
            code,
            message: 'No encontramos ese pedido.',
            requestId: context.get('requestId'),
          },
        },
        statusForCode(code),
      );
    }
    const stored = row.parsed as Parameters<typeof buildOrderImportPreview>[1];
    /*
     * Las consultas leídas antes del 2026-12-08 no guardaban la dirección ni la ciudad: se vuelven a
     * leer del cuerpo para poder dar de alta al cliente desde el correo. Sólo completa lo que falta.
     */
    const inquiriesMissingAddress = (stored.inquiries ?? []).some(
      (inquiry) => inquiry.deliveryAddress === undefined,
    );
    // Con el encabezado que se le antepone al recibirlo: el lector lo necesita para separar el mail.
    const reread = inquiriesMissingAddress
      ? parseOrderEmails(
          [
            `From: ${row.fromAddress ?? ''}`,
            `Subject: ${row.subject ?? ''}`,
            '',
            row.body ?? '',
          ].join('\n'),
        ).inquiries
      : [];
    const parsed = inquiriesMissingAddress
      ? {
          ...stored,
          inquiries: (stored.inquiries ?? []).map((inquiry) => {
            const again = reread.find((item) => item.rowNumber === inquiry.rowNumber);
            return {
              ...inquiry,
              deliveryAddress: inquiry.deliveryAddress ?? again?.deliveryAddress ?? null,
              locality: inquiry.locality ?? again?.locality ?? null,
            };
          }),
        }
      : stored;
    const preview =
      parsed.rows.length > 0 || (parsed.inquiries?.length ?? 0) > 0
        ? await buildOrderImportPreview(context, parsed, subjectLocality(row.subject ?? ''))
        : null;
    return context.json(
      InboundEmailDetailSchema.parse({
        body: row.body,
        fromAddress: row.fromAddress,
        id: row.id,
        orderIds: Array.isArray(row.orderIds) ? row.orderIds : [],
        preview,
        receivedAt: row.receivedAt,
        status: row.status,
        subject: row.subject,
      }),
    );
  });

  /*
   * Aprobar: crear el pedido con lo que la persona resolvió al abrirlo.
   *
   * Primero se reclama el mail (pendiente → en proceso, en una sola sentencia): si dos personas lo
   * aprueban a la vez, la segunda recibe un aviso en lugar de crear el pedido otra vez. Si el pedido
   * no se pudo crear, el mail vuelve a pendiente.
   */
  app.post('/api/v1/inbound-emails/:id/approve', async (context) => {
    if (!context.get('session').permissions.includes('orders.create')) return forbidden(context);
    const params = IdParamSchema.safeParse(context.req.param());
    const input = OrderImportConfirmRequestSchema.safeParse(
      await context.req.json().catch(() => null),
    );
    if (!params.success || !input.success)
      return badRequest(
        context,
        'Revisá el pedido.',
        input.success ? undefined : input.error.issues,
      );
    if (input.data.confirm && !context.get('session').permissions.includes('orders.confirm'))
      return forbidden(context);
    const inbound = requireInbound();
    await inbound.claim(params.data.id);
    let result: Awaited<ReturnType<typeof importOrderRows>>;
    try {
      result = await importOrderRows(
        context,
        input.data.rows,
        input.data.confirm ? 'CONFIRMED' : 'DRAFT',
      );
    } catch (error) {
      await inbound.release(params.data.id);
      throw error;
    }
    if (result.created === 0) {
      await inbound.release(params.data.id);
      return context.json(OrderImportConfirmResponseSchema.parse(result), 200);
    }
    await inbound.resolve(
      params.data.id,
      'approved',
      result.orderIds,
      context.get('session').userId,
    );
    return context.json(OrderImportConfirmResponseSchema.parse(result), 201);
  });

  app.post('/api/v1/inbound-emails/:id/discard', async (context) => {
    if (!context.get('session').permissions.includes('orders.create')) return forbidden(context);
    const params = IdParamSchema.safeParse(context.req.param());
    if (!params.success) return badRequest(context, 'El pedido no es válido.');
    await requireInbound().resolve(params.data.id, 'discarded', [], context.get('session').userId);
    return context.body(null, 204);
  });
  /**
   * Lee la planilla y la concilia contra los clientes que ya están: cada fila sale como nueva, ya
   * existente (y con quién coincide) o repetida dentro de la misma planilla. `dryRun` sólo muestra
   * el resultado; sin él, importa las nuevas y saltea las demás.
   */
  async function reconcileImport(context: Context<{ Variables: AppVariables }>, dryRun: boolean) {
    if (!context.get('session').permissions.includes('customers.create')) return forbidden(context);
    const body = await context.req.parseBody().catch(() => null);
    const file = body?.file;
    if (!(file instanceof File)) {
      return badRequest(context, 'Adjuntá un archivo CSV o Excel (.xlsx) en el campo file.');
    }
    try {
      const zoneField = body?.geographicZoneId;
      const siteField = body?.operatingSiteId;
      /*
       * Toda una operación (2026-11-05): la zona de cada domicilio sale de su localidad. Los
       * clientes quedan en esa operación aunque arriba esté elegida otra o "Todas las ciudades".
       */
      const siteId =
        typeof siteField === 'string' && /^[0-9a-f-]{36}$/i.test(siteField) ? siteField : null;
      const siteZones = siteId
        ? (
            (await requireGeography().listActiveZones(siteId)) as readonly {
              displayName: string;
              id: string;
              operatingSiteId: string;
            }[]
          ).filter((zone) => zone.operatingSiteId === siteId)
        : [];
      const parsedRows = await parseContactImportRows(
        file,
        siteId
          ? { zones: siteZones }
          : typeof zoneField === 'string' && zoneField
            ? zoneField
            : undefined,
      );
      const operations = requireOperations();
      if (!operations.importCustomers || !operations.reconcileCustomerImport) {
        throw new Error('Customer import is not configured');
      }
      const scopedRows = parsedRows.map(({ customer }) =>
        siteId ? { ...customer, operatingSiteId: siteId } : scoped(context, customer),
      );
      const zoneNames = new Map(siteZones.map((zone) => [zone.id, zone.displayName]));
      const checks = await operations.reconcileCustomerImport(scopedRows);
      const rows = parsedRows.map(({ customer, rowNumber, warnings }, index) => {
        const check = checks[index];
        const address = customer.addresses[0];
        return {
          address: address?.writtenAddress ?? null,
          displayName: customer.displayName,
          match: check?.match ?? null,
          neighborhood: address?.sector ?? null,
          notes: customer.internalNotes ?? null,
          phone: customer.phone ?? customer.identities[0]?.value ?? null,
          repeatedOfRow:
            check?.repeatedOf != null ? (parsedRows[check.repeatedOf]?.rowNumber ?? null) : null,
          rowNumber,
          status: check?.status ?? 'new',
          // Con una operación entera, a qué zona va cada domicilio: se revisa antes de importar.
          zone: address ? (zoneNames.get(address.geographicZoneId) ?? null) : null,
          warnings,
        };
      });
      if (dryRun) return context.json(CustomerImportPreviewResponseSchema.parse({ rows }));

      /*
       * Una planilla de contactos suele ser la cartera de siempre: si no se tilda "Son clientes
       * nuevos", entran como no nuevos (2026-10-27). Sin esto, todos salían "NUEVO" hasta su segundo
       * pedido, con el color de nuevo en el informe.
       */
      const asNew = body?.areNew === 'true';
      const toImport = scopedRows
        .filter((_, index) => (checks[index]?.status ?? 'new') === 'new')
        .map((customer) => (asNew ? customer : { ...customer, isNewOverride: false }));
      if (toImport.length > 0) {
        await operations.importCustomers(toImport, {
          ...operationsContext(context),
          source: 'spreadsheet_import',
        });
      }
      return context.json(
        CustomerImportResponseSchema.parse({
          imported: toImport.length,
          rows,
          skipped: rows.length - toImport.length,
        }),
        201,
      );
    } catch (error) {
      if (error instanceof ContactImportError) {
        return badRequest(context, error.message, error.details);
      }
      throw error;
    }
  }
  app.post('/api/v1/customers/import/preview', (context) => reconcileImport(context, true));
  app.post('/api/v1/customers/import', (context) => reconcileImport(context, false));

  app.get('/api/v1/customers/:id', async (context) => {
    const session = context.get('session');
    if (!session.permissions.includes('customers.read')) return forbidden(context);
    const params = IdParamSchema.safeParse(context.req.param());
    if (!params.success) return badRequest(context, 'El cliente indicado no es válido.');
    const customer = await requireOperations().getCustomer(
      params.data.id,
      session.permissions.includes('customers.view_sensitive'),
    );
    return context.json(CustomerDetailSchema.parse(contractValue(customer)));
  });

  /* Qué le pasó a la ficha. Sólo la acción, la fecha y quién: nada de los valores cambiados. */
  app.get('/api/v1/customers/:id/history', async (context) => {
    if (!context.get('session').permissions.includes('customers.read')) return forbidden(context);
    const params = IdParamSchema.safeParse(context.req.param());
    if (!params.success) return badRequest(context, 'El cliente indicado no es válido.');
    return context.json(await requireOperations().customerHistory(params.data.id));
  });

  app.patch('/api/v1/customers/:id', async (context) => {
    const session = context.get('session');
    if (!session.permissions.includes('customers.edit')) return forbidden(context);
    const params = IdParamSchema.safeParse(context.req.param());
    const input = CustomerUpdateRequestSchema.safeParse(await context.req.json().catch(() => null));
    if (!params.success || !input.success)
      return badRequest(
        context,
        'Revisá los cambios del cliente.',
        input.success ? undefined : input.error.issues,
      );
    const customer = await requireOperations().updateCustomer(
      params.data.id,
      input.data,
      session.permissions.includes('customers.view_sensitive'),
      operationsContext(context),
    );
    return context.json(CustomerDetailSchema.parse(contractValue(customer)));
  });

  /*
   * Mover un cliente a otra ciudad: su ciudad, sus domicilios y sus pedidos abiertos. Pide editar
   * clientes y pedidos, que es lo que tocan los dos. Con `preview: true` no guarda nada.
   */
  app.post('/api/v1/customers/:id/site', async (context) => {
    const permissions = context.get('session').permissions;
    if (!permissions.includes('customers.edit') || !permissions.includes('orders.edit'))
      return forbidden(context);
    const params = IdParamSchema.safeParse({ id: context.req.param('id') });
    const input = CustomerMoveSiteRequestSchema.safeParse(
      await context.req.json().catch(() => null),
    );
    if (!params.success || !input.success)
      return badRequest(context, 'Revisá la ciudad y las zonas.');
    const { preview, ...move } = input.data;
    const result = await requireOperations().moveCustomerToSite(
      params.data.id,
      move,
      operationsContext(context),
      preview ?? false,
    );
    return context.json(CustomerMoveSiteResponseSchema.parse(contractValue(result)));
  });

  /*
   * Eliminar un cliente.
   *
   * Sin pedidos se borra de verdad —es el caso que motivó esto: un duplicado, una prueba, un
   * contacto cargado dos veces—; con pedidos se archiva, porque borrarlo se llevaría puesto el
   * historial de venta. La respuesta dice cuál de las dos cosas pasó.
   */
  app.delete('/api/v1/customers/:id', async (context) => {
    if (!context.get('session').permissions.includes('customers.delete')) return forbidden(context);
    const params = IdParamSchema.safeParse(context.req.param());
    if (!params.success) return badRequest(context, 'Cliente inválido.', params.error.issues);
    const result = await requireOperations().deleteCustomer(
      params.data.id,
      operationsContext(context),
    );
    return context.json(CustomerDeleteResponseSchema.parse(result));
  });

  app.post('/api/v1/customers/:id/identities', async (context) => {
    const permissions = context.get('session').permissions;
    if (
      !permissions.includes('customers.edit') ||
      !permissions.includes('customers.view_sensitive')
    )
      return forbidden(context);
    const params = IdParamSchema.safeParse(context.req.param());
    const input = CustomerIdentityCreateRequestSchema.safeParse(
      await context.req.json().catch(() => null),
    );
    if (!params.success || !input.success)
      return badRequest(
        context,
        'Revisá los datos de contacto.',
        input.success ? undefined : input.error.issues,
      );
    const identity = await requireOperations().addCustomerIdentity(
      params.data.id,
      input.data,
      operationsContext(context),
    );
    return context.json(CustomerIdentitySchema.parse(contractValue(identity)), 201);
  });

  app.patch('/api/v1/customers/:customerId/identities/:relationId', async (context) => {
    const permissions = context.get('session').permissions;
    if (
      !permissions.includes('customers.edit') ||
      !permissions.includes('customers.view_sensitive')
    )
      return forbidden(context);
    const params = CustomerRelationParamSchema.safeParse(context.req.param());
    const input = CustomerIdentityUpdateRequestSchema.safeParse(
      await context.req.json().catch(() => null),
    );
    if (!params.success || !input.success)
      return badRequest(
        context,
        'Revisá los cambios del contacto.',
        input.success ? undefined : input.error.issues,
      );
    const identity = await requireOperations().updateCustomerIdentity(
      params.data.customerId,
      params.data.relationId,
      input.data,
      operationsContext(context),
    );
    return context.json(CustomerIdentitySchema.parse(contractValue(identity)));
  });

  app.post('/api/v1/customers/merge', async (context) => {
    const permissions = context.get('session').permissions;
    // Sensitive data too: the operator has to see both records' contacts to choose correctly.
    if (
      !permissions.includes('customers.merge') ||
      !permissions.includes('customers.view_sensitive')
    )
      return forbidden(context);
    const input = CustomerMergeRequestSchema.safeParse(await context.req.json().catch(() => null));
    if (!input.success)
      return badRequest(context, 'Revisá los clientes a fusionar.', input.error.issues);
    const result = await requireOperations().mergeCustomers(input.data, operationsContext(context));
    return context.json(CustomerMergeResultSchema.parse(contractValue(result)));
  });

  app.post('/api/v1/customers/:id/addresses', async (context) => {
    const permissions = context.get('session').permissions;
    if (
      !permissions.includes('customers.edit') ||
      !permissions.includes('customers.view_sensitive')
    )
      return forbidden(context);
    const params = IdParamSchema.safeParse(context.req.param());
    const input = CustomerAddressCreateRequestSchema.safeParse(
      await context.req.json().catch(() => null),
    );
    if (!params.success || !input.success)
      return badRequest(
        context,
        'Revisá el domicilio.',
        input.success ? undefined : input.error.issues,
      );
    const address = await requireOperations().addCustomerAddress(
      params.data.id,
      input.data,
      operationsContext(context),
    );
    return context.json(CustomerAddressSchema.parse(contractValue(address)), 201);
  });

  app.patch('/api/v1/customers/:customerId/addresses/:relationId', async (context) => {
    const permissions = context.get('session').permissions;
    if (
      !permissions.includes('customers.edit') ||
      !permissions.includes('customers.view_sensitive')
    )
      return forbidden(context);
    const params = CustomerRelationParamSchema.safeParse(context.req.param());
    const input = CustomerAddressUpdateRequestSchema.safeParse(
      await context.req.json().catch(() => null),
    );
    if (!params.success || !input.success)
      return badRequest(
        context,
        'Revisá los cambios del domicilio.',
        input.success ? undefined : input.error.issues,
      );
    const address = await requireOperations().updateCustomerAddress(
      params.data.customerId,
      params.data.relationId,
      input.data,
      operationsContext(context),
    );
    return context.json(CustomerAddressSchema.parse(contractValue(address)));
  });

  app.post('/api/v1/customers/:customerId/addresses/:addressId/geocoding', async (context) => {
    const permissions = context.get('session').permissions;
    if (
      !permissions.includes('customers.edit') ||
      !permissions.includes('customers.view_sensitive')
    )
      return forbidden(context);
    const params = CustomerAddressParamSchema.safeParse(context.req.param());
    const input = AddressGeocodingCreateRequestSchema.safeParse(
      await context.req.json().catch(() => null),
    );
    if (!params.success || !input.success)
      return badRequest(
        context,
        'Revisá la solicitud de geocodificación.',
        input.success ? undefined : input.error.issues,
      );
    const request = await requireOperations().requestAddressGeocoding(
      params.data.customerId,
      params.data.addressId,
      input.data,
      operationsContext(context),
    );
    return context.json(AddressGeocodingRequestSchema.parse(contractValue(request)), 201);
  });

  app.get(
    '/api/v1/customers/:customerId/addresses/:addressId/geocoding/:requestId',
    async (context) => {
      const permissions = context.get('session').permissions;
      if (
        !permissions.includes('customers.read') ||
        !permissions.includes('customers.view_sensitive')
      )
        return forbidden(context);
      const params = AddressGeocodingParamSchema.safeParse(context.req.param());
      if (!params.success)
        return badRequest(context, 'La solicitud de geocodificación no es válida.');
      const request = await requireOperations().getAddressGeocodingRequest(
        params.data.customerId,
        params.data.addressId,
        params.data.requestId,
      );
      return context.json(AddressGeocodingRequestSchema.parse(contractValue(request)));
    },
  );

  app.post(
    '/api/v1/customers/:customerId/addresses/:addressId/geocoding/:requestId/confirm',
    async (context) => {
      const permissions = context.get('session').permissions;
      if (
        !permissions.includes('customers.edit') ||
        !permissions.includes('customers.view_sensitive')
      )
        return forbidden(context);
      const params = AddressGeocodingParamSchema.safeParse(context.req.param());
      const input = AddressGeocodingConfirmRequestSchema.safeParse(
        await context.req.json().catch(() => null),
      );
      if (!params.success || !input.success)
        return badRequest(
          context,
          'Revisá la confirmación de ubicación.',
          input.success ? undefined : input.error.issues,
        );
      const address = await requireOperations().confirmAddressGeocoding(
        params.data.customerId,
        params.data.addressId,
        params.data.requestId,
        input.data,
        operationsContext(context),
      );
      return context.json(CustomerAddressSchema.parse(contractValue(address)));
    },
  );

  app.post(
    '/api/v1/customers/:customerId/addresses/:addressId/geocoding/:requestId/reject',
    async (context) => {
      const permissions = context.get('session').permissions;
      if (
        !permissions.includes('customers.edit') ||
        !permissions.includes('customers.view_sensitive')
      )
        return forbidden(context);
      const params = AddressGeocodingParamSchema.safeParse(context.req.param());
      const input = AddressGeocodingRejectRequestSchema.safeParse(
        await context.req.json().catch(() => null),
      );
      if (!params.success || !input.success)
        return badRequest(
          context,
          'Revisá el rechazo de ubicación.',
          input.success ? undefined : input.error.issues,
        );
      const request = await requireOperations().rejectAddressGeocoding(
        params.data.customerId,
        params.data.addressId,
        params.data.requestId,
        input.data.reason,
        operationsContext(context),
      );
      return context.json(AddressGeocodingRequestSchema.parse(contractValue(request)));
    },
  );

  app.post('/api/v1/customers/:id/preferences', async (context) => {
    const permissions = context.get('session').permissions;
    if (
      !permissions.includes('customers.edit') ||
      !permissions.includes('customers.view_sensitive')
    )
      return forbidden(context);
    const params = IdParamSchema.safeParse(context.req.param());
    const input = CustomerPreferenceCreateRequestSchema.safeParse(
      await context.req.json().catch(() => null),
    );
    if (!params.success || !input.success)
      return badRequest(
        context,
        'Revisá la preferencia.',
        input.success ? undefined : input.error.issues,
      );
    const preference = await requireOperations().addCustomerPreference(
      params.data.id,
      input.data,
      operationsContext(context),
    );
    return context.json(CustomerPreferenceSchema.parse(contractValue(preference)), 201);
  });

  app.patch('/api/v1/customers/:customerId/preferences/:relationId', async (context) => {
    const permissions = context.get('session').permissions;
    if (
      !permissions.includes('customers.edit') ||
      !permissions.includes('customers.view_sensitive')
    )
      return forbidden(context);
    const params = CustomerRelationParamSchema.safeParse(context.req.param());
    const input = CustomerPreferenceUpdateRequestSchema.safeParse(
      await context.req.json().catch(() => null),
    );
    if (!params.success || !input.success)
      return badRequest(
        context,
        'Revisá los cambios de la preferencia.',
        input.success ? undefined : input.error.issues,
      );
    const preference = await requireOperations().updateCustomerPreference(
      params.data.customerId,
      params.data.relationId,
      input.data,
      operationsContext(context),
    );
    return context.json(CustomerPreferenceSchema.parse(contractValue(preference)));
  });

  app.post('/api/v1/customers/:id/restrictions', async (context) => {
    const permissions = context.get('session').permissions;
    if (
      !permissions.includes('customers.restrict') ||
      !permissions.includes('customers.view_sensitive')
    )
      return forbidden(context);
    const params = IdParamSchema.safeParse(context.req.param());
    const input = CustomerRestrictionCreateRequestSchema.safeParse(
      await context.req.json().catch(() => null),
    );
    if (!params.success || !input.success)
      return badRequest(
        context,
        'Revisá la restricción.',
        input.success ? undefined : input.error.issues,
      );
    const restriction = await requireOperations().addCustomerRestriction(
      params.data.id,
      input.data,
      operationsContext(context),
    );
    return context.json(CustomerRestrictionSchema.parse(contractValue(restriction)), 201);
  });

  app.patch('/api/v1/customers/:customerId/restrictions/:relationId', async (context) => {
    const permissions = context.get('session').permissions;
    if (
      !permissions.includes('customers.restrict') ||
      !permissions.includes('customers.view_sensitive')
    )
      return forbidden(context);
    const params = CustomerRelationParamSchema.safeParse(context.req.param());
    const input = CustomerRestrictionUpdateRequestSchema.safeParse(
      await context.req.json().catch(() => null),
    );
    if (!params.success || !input.success)
      return badRequest(
        context,
        'Revisá los cambios de la restricción.',
        input.success ? undefined : input.error.issues,
      );
    const restriction = await requireOperations().updateCustomerRestriction(
      params.data.customerId,
      params.data.relationId,
      input.data,
      operationsContext(context),
    );
    return context.json(CustomerRestrictionSchema.parse(contractValue(restriction)));
  });

  /**
   * La cola de avisos de la semana, con el texto ya resuelto para cada cliente.
   *
   * No manda nada. Mandar por la Cloud API se cobra por conversación y la operación no lo paga, así
   * que el aviso se manda abriendo el chat con `wa.me` desde la pantalla. Lo que el servidor aporta
   * es la cuenta: quién falta, con qué texto y a quién ya se le escribió.
   */
  app.get('/api/v1/notices', async (context) => {
    const permissions = context.get('session').permissions;
    if (!permissions.includes('orders.read') || !permissions.includes('messages.templates.use')) {
      return forbidden(context);
    }
    const templateKey = context.req.query('templateKey');
    if (!templateKey) return badRequest(context, 'Elegí una plantilla.');
    const queue = await requireOperations().listManualNotices({
      ...(context.req.query('cycleId') ? { cycleId: context.req.query('cycleId') } : {}),
      operatingSiteId: context.get('scope')?.operatingSiteId ?? null,
      templateKey,
      ...(context.req.query('zone') ? { zone: context.req.query('zone') } : {}),
    });
    return context.json(ManualNoticeListResponseSchema.parse(contractValue(queue)));
  });

  /**
   * Anotar que un aviso se mandó, o que se decidió saltearlo.
   *
   * Lo marca una persona porque es una persona la que apretó enviar: el servidor no tiene forma de
   * saberlo y no se inventa. Mal marcado es un dato equivocado, sin marcar es avisar dos veces.
   */
  app.post('/api/v1/notices/mark', async (context) => {
    if (!context.get('session').permissions.includes('messages.send')) return forbidden(context);
    const input = ManualNoticeMarkRequestSchema.safeParse(
      await context.req.json().catch(() => null),
    );
    if (!input.success) return badRequest(context, 'Revisá el aviso.', input.error.issues);
    await requireOperations().markManualNotice(input.data, operationsContext(context));
    return context.body(null, 204);
  });

  app.get('/api/v1/message-templates', async (context) => {
    const permissions = context.get('session').permissions;
    if (
      !permissions.includes('messages.templates.use') &&
      !permissions.includes('messages.templates.manage')
    )
      return forbidden(context);
    const items = await requireOperations().listMessageTemplates();
    return context.json(MessageTemplateListResponseSchema.parse({ items: contractValue(items) }));
  });

  app.put('/api/v1/message-templates', async (context) => {
    if (!context.get('session').permissions.includes('messages.templates.manage'))
      return forbidden(context);
    const input = MessageTemplateUpsertRequestSchema.safeParse(
      await context.req.json().catch(() => null),
    );
    if (!input.success)
      return badRequest(context, 'Revisá la plantilla de mensaje.', input.error.issues);
    const template = await requireOperations().upsertMessageTemplate(
      input.data,
      operationsContext(context),
    );
    return context.json(MessageTemplateSchema.parse(contractValue(template)));
  });

  app.get('/api/v1/messaging/accounts', async (context) => {
    if (!context.get('session').permissions.includes('messaging.accounts.manage'))
      return forbidden(context);
    const items = await requireMessaging().listAccounts();
    return context.json(MessagingAccountListResponseSchema.parse({ items: contractValue(items) }));
  });

  app.post('/api/v1/messaging/accounts', async (context) => {
    if (!context.get('session').permissions.includes('messaging.accounts.manage'))
      return forbidden(context);
    const input = MessagingAccountCreateRequestSchema.safeParse(
      await context.req.json().catch(() => null),
    );
    if (!input.success)
      return badRequest(context, 'Revisá los datos de la cuenta.', input.error.issues);
    const account = await requireMessaging().createAccount(input.data, messagingContext(context));
    return context.json(MessagingAccountSchema.parse(contractValue(account)), 201);
  });

  app.patch('/api/v1/messaging/accounts/:id', async (context) => {
    if (!context.get('session').permissions.includes('messaging.accounts.manage'))
      return forbidden(context);
    const params = IdParamSchema.safeParse({ id: context.req.param('id') });
    const input = MessagingAccountUpdateRequestSchema.safeParse(
      await context.req.json().catch(() => null),
    );
    if (!params.success || !input.success)
      return badRequest(
        context,
        'Revisá los cambios de la cuenta.',
        (!params.success ? params.error.issues : undefined) ??
          (!input.success ? input.error.issues : undefined),
      );
    const account = await requireMessaging().updateAccount(
      params.data.id,
      input.data,
      messagingContext(context),
    );
    return context.json(MessagingAccountSchema.parse(contractValue(account)));
  });

  app.get('/api/v1/messaging/conversations', async (context) => {
    if (!context.get('session').permissions.includes('messages.read')) return forbidden(context);
    const items = await requireMessaging().listConversations();
    return context.json(
      MessagingConversationListResponseSchema.parse({ items: contractValue(items) }),
    );
  });

  app.get('/api/v1/messaging/conversations/:id/messages', async (context) => {
    if (!context.get('session').permissions.includes('messages.read')) return forbidden(context);
    const params = IdParamSchema.safeParse({ id: context.req.param('id') });
    if (!params.success) return badRequest(context, 'Conversación inválida.', params.error.issues);
    const items = await requireMessaging().getConversationMessages(params.data.id);
    return context.json(MessagingMessageListResponseSchema.parse({ items: contractValue(items) }));
  });

  app.post('/api/v1/messaging/conversations/:id/messages', async (context) => {
    if (!context.get('session').permissions.includes('messages.send')) return forbidden(context);
    const params = IdParamSchema.safeParse({ id: context.req.param('id') });
    const input = MessagingSendRequestSchema.safeParse(await context.req.json().catch(() => null));
    if (!params.success || !input.success)
      return badRequest(
        context,
        'Revisá el mensaje.',
        (!params.success ? params.error.issues : undefined) ??
          (!input.success ? input.error.issues : undefined),
      );
    try {
      const message = await requireMessaging().sendMessage(
        params.data.id,
        input.data.body,
        messagingContext(context),
      );
      return context.json(contractValue(message), 201);
    } catch (error) {
      if (error instanceof Error && error.name === 'MessagingNotFoundError') {
        const code: ApiErrorCode = 'NOT_FOUND';
        return context.json(
          { error: { code, message: error.message, requestId: context.get('requestId') } },
          statusForCode(code),
        );
      }
      if (error instanceof Error && error.name === 'MessagingProviderError') {
        const code: ApiErrorCode = 'CONFLICT';
        return context.json(
          { error: { code, message: error.message, requestId: context.get('requestId') } },
          statusForCode(code),
        );
      }
      throw error;
    }
  });

  // Meta's subscription handshake: GET with hub.mode/hub.verify_token/hub.challenge, answered by
  // echoing the challenge back verbatim once the verify token matches. No auth — Meta calls this
  // directly — and no engine-configured guard either: an unconfigured deployment should answer
  // "verification failed" (403), not a generic 500, since this route existing-but-inert is the
  // expected steady state until a superadmin adds credentials.
  app.get('/api/v1/webhooks/whatsapp', (context) => {
    const challenge = messaging?.verifyChallenge(
      context.req.query('hub.mode') ?? null,
      context.req.query('hub.verify_token') ?? null,
      context.req.query('hub.challenge') ?? null,
    );
    if (!challenge) return context.text('Verification failed', 403);
    return context.text(challenge, 200);
  });

  // Inbound messages/delivery statuses. Meta retries on anything but a 200, so every branch
  // (unconfigured, bad signature, unroutable payload) still answers 200 once the signature check
  // passes — a webhook that 500s on a payload shape it doesn't understand yet just gets hammered
  // with retries for something that will never succeed.
  app.post('/api/v1/webhooks/whatsapp', async (context) => {
    const rawBody = await context.req.text();
    if (!messaging?.verifySignature(rawBody, context.req.header('x-hub-signature-256') ?? null)) {
      return context.text('Invalid signature', 403);
    }
    let payload: Record<string, unknown>;
    try {
      payload = JSON.parse(rawBody) as Record<string, unknown>;
    } catch {
      return context.text('OK', 200);
    }
    await messaging
      .handleInboundEvent(payload)
      .catch((error: unknown) =>
        context.get('logger').error({ error }, 'whatsapp webhook processing failed'),
      );
    return context.text('OK', 200);
  });

  app.get('/api/v1/delivery/routes', async (context) => {
    if (!context.get('session').permissions.includes('routes.read')) return forbidden(context);
    const site = await resolveSiteQuery(context, context.req.query('operatingSiteId'));
    if (!site) return forbidden(context);
    // "?from=&to=" (2026-11-28): sólo esos días, para el enlace de cada día en Pedidos.
    const day = z.iso.date().optional().catch(undefined);
    const from = day.parse(context.req.query('from'));
    const to = day.parse(context.req.query('to'));
    const items = await requireDelivery().listRoutes(site.operatingSiteId ?? undefined, {
      ...(from ? { from } : {}),
      ...(to ? { to } : {}),
    });
    return context.json(DeliveryRouteListResponseSchema.parse({ items: contractValue(items) }));
  });

  /*
   * Qué días tienen pedidos esperando una ruta.
   *
   * El formulario preguntaba una fecha libre con "mañana" por defecto, y la fecha de entrega de un
   * pedido es la del cierre de su semana: proponer para mañana daba "0 paradas" sin decir por qué.
   * Con esto el formulario ofrece las fechas que sí tienen pedidos, y el error deja de ser posible.
   */
  app.get('/api/v1/delivery/routable-dates', async (context) => {
    if (!context.get('session').permissions.includes('routes.read')) return forbidden(context);
    const operatingSiteId = context.get('scope')?.operatingSiteId;
    if (!operatingSiteId) return context.json({ items: [] });
    // Una o varias zonas, separadas por coma (2026-11-05).
    const zones = (context.req.query('geographicZoneId') ?? '')
      .split(',')
      .map((zone) => zone.trim())
      .filter((zone) => /^[0-9a-f-]{36}$/i.test(zone));
    const items = await requireDelivery().routableDates(
      operatingSiteId,
      zones.length > 0 ? zones : undefined,
    );
    return context.json({ items });
  });

  /*
   * Qué se considera una ubicación segura para aceptarla sin que la mire una persona.
   *
   * 0,9 de confianza y hasta 60 km del origen de la ciudad (cubre el conurbano sin dejar pasar
   * otra provincia). Fijos por ahora; la configuración por ciudad es la fase 3 del plan.
   */
  const LOCATE_RULES = { radiusKm: 60, threshold: 0.9 } as const;

  /** La fecha de elaboración (`?produccion=AAAA-MM-DD`) para el campo "Fecha de producción". */
  const productionDateFromQuery = (context: Context<{ Variables: AppVariables }>) => {
    const parsed = z.iso.date().safeParse(context.req.query('produccion'));
    return parsed.success ? parsed.data : null;
  };

  /** La dirección corregida o la ubicación pegada (enlace de Maps o coordenadas) para buscar de nuevo. */
  const parseLocateRetry = (
    body: unknown,
  ): { address: string; locationUrl: string | undefined } | { error: string } => {
    const input = (body ?? {}) as { address?: unknown; location?: unknown };
    const address = typeof input.address === 'string' ? input.address.trim() : '';
    const location = typeof input.location === 'string' ? input.location.trim() : '';
    if (address && (address.length < 4 || address.length > 500)) {
      return { error: 'Escribí la dirección completa: calle y altura.' };
    }
    if (!location) return { address, locationUrl: undefined };
    // Coordenadas como las da Google Maps: decimales ("-34.58, -58.41") o en grados (34°34'48"S …).
    const pair = parsePastedCoordinates(location);
    if (pair) {
      return {
        address,
        locationUrl: `https://www.google.com/maps/search/?api=1&query=${String(pair.latitude)},${String(pair.longitude)}`,
      };
    }
    if (/^https?:\/\//i.test(location) && location.length <= 2_000) {
      return { address, locationUrl: location };
    }
    return { error: 'Pegá un enlace de Google Maps o las coordenadas, como "-34.58, -58.41".' };
  };

  /*
   * El asistente de ubicaciones: los domicilios de clientes sin ubicación y ubicar uno por uno.
   * Pide los mismos permisos que geocodificar desde la ficha del cliente (la dirección es un dato
   * sensible).
   */
  app.get('/api/v1/address-locations/pending', async (context) => {
    const permissions = context.get('session').permissions;
    if (
      !permissions.includes('customers.read') ||
      !permissions.includes('customers.view_sensitive')
    )
      return forbidden(context);
    const operations = requireOperations();
    if (!operations.listUnlocatedAddresses)
      return context.json({ items: [], located: 0, total: 0 });
    const result = await operations.listUnlocatedAddresses(
      context.get('scope')?.operatingSiteId ?? null,
    );
    return context.json(contractValue(result));
  });

  /*
   * Separar el detalle de los domicilios viejos (2026-10-24): la propuesta para cada uno y aplicar
   * la de los elegidos. Mismos permisos que ubicar un domicilio.
   */
  app.get('/api/v1/address-locations/detail-proposals', async (context) => {
    const permissions = context.get('session').permissions;
    if (
      !permissions.includes('customers.read') ||
      !permissions.includes('customers.view_sensitive')
    )
      return forbidden(context);
    const operations = requireOperations();
    if (!operations.listAddressDetailProposals) return context.json({ items: [] });
    const items = await operations.listAddressDetailProposals(
      context.get('scope')?.operatingSiteId ?? null,
    );
    return context.json({ items: contractValue(items) });
  });

  app.post('/api/v1/address-locations/detail-split', async (context) => {
    const permissions = context.get('session').permissions;
    if (
      !permissions.includes('customers.edit') ||
      !permissions.includes('customers.view_sensitive')
    )
      return forbidden(context);
    const body = z
      .object({ addressIds: z.array(z.uuid()).min(1).max(500) })
      .safeParse(await context.req.json().catch(() => null));
    if (!body.success) return badRequest(context, 'Elegí al menos un domicilio.');
    const operations = requireOperations();
    if (!operations.applyAddressDetailSplit) throw new Error('Address split is not configured');
    return context.json(
      await operations.applyAddressDetailSplit(body.data.addressIds, operationsContext(context)),
    );
  });

  app.post('/api/v1/address-locations/:id/locate', async (context) => {
    const permissions = context.get('session').permissions;
    if (
      !permissions.includes('customers.edit') ||
      !permissions.includes('customers.view_sensitive')
    )
      return forbidden(context);
    const params = IdParamSchema.safeParse(context.req.param());
    const body = (await context.req.json().catch(() => null)) as { customerId?: unknown } | null;
    const customerId = z.uuid().safeParse(body?.customerId);
    if (!params.success || !customerId.success)
      return badRequest(context, 'El domicilio no es válido.');
    const retry = parseLocateRetry(body);
    if ('error' in retry) return badRequest(context, retry.error);
    const operations = requireOperations();
    if (!operations.locateCustomerAddress) throw new Error('Address locator is not configured');
    const result = await operations.locateCustomerAddress(
      customerId.data,
      params.data.id,
      LOCATE_RULES,
      operationsContext(context),
      retry.address || retry.locationUrl
        ? { address: retry.address || undefined, locationUrl: retry.locationUrl }
        : undefined,
    );
    return context.json(result);
  });

  /*
   * Los pedidos del día que quedarían afuera de la hoja de ruta por no tener ubicación.
   *
   * `createRoute` sólo arma paradas con domicilios que tienen coordenadas, y un pedido que entró
   * por email o planilla no tiene domicilio propio: se omitía sin avisar. Esto es el aviso.
   */
  app.get('/api/v1/delivery/unlocated', async (context) => {
    if (!context.get('session').permissions.includes('routes.read')) return forbidden(context);
    const operatingSiteId = context.get('scope')?.operatingSiteId;
    const deliveryDate = z.iso.date().safeParse(context.req.query('deliveryDate'));
    if (!operatingSiteId || !deliveryDate.success) return context.json({ items: [] });
    const items = await requireOperations().unlocatedOrders(operatingSiteId, deliveryDate.data);
    return context.json({ items });
  });

  /*
   * Ubica en tandas los pedidos de un día.
   *
   * Cada pedido son dos llamadas externas (la IA y el mapa), y una función sin estado tiene un
   * tiempo máximo: se hacen pocos por petición y quien llama repite hasta que no queden,
   * pasando los que ya se intentaron para no volver sobre los que no se pudieron resolver.
   */
  app.post('/api/v1/delivery/locate-missing', async (context) => {
    if (!context.get('session').permissions.includes('orders.edit')) return forbidden(context);
    const operatingSiteId = context.get('scope')?.operatingSiteId;
    const input = z
      .object({
        deliveryDate: z.iso.date(),
        limit: z.number().int().min(1).max(10).default(5),
        skipOrderIds: z.array(z.uuid()).max(500).default([]),
      })
      .safeParse(await context.req.json().catch(() => null));
    if (!operatingSiteId || !input.success)
      return badRequest(context, 'Revisá la fecha y la ciudad.');
    const operations = requireOperations();
    const skip = new Set(input.data.skipOrderIds);
    const pending = (
      await operations.unlocatedOrders(operatingSiteId, input.data.deliveryDate)
    ).filter((order) => !skip.has(order.id));
    const batch = pending.slice(0, input.data.limit);
    const results: { orderId: string; publicNumber: string; reason?: string; status: string }[] =
      [];
    for (const order of batch) {
      try {
        const result = await operations.locateOrderAddress(
          order.id,
          LOCATE_RULES,
          operationsContext(context),
        );
        results.push({
          orderId: order.id,
          publicNumber: order.publicNumber,
          ...(result.reason ? { reason: result.reason } : {}),
          status: result.status,
        });
      } catch (error) {
        results.push({
          orderId: order.id,
          publicNumber: order.publicNumber,
          reason: error instanceof Error ? error.message : 'Falló al ubicar.',
          status: 'failed',
        });
      }
    }
    return context.json({ remaining: pending.length - batch.length, results });
  });

  /*
   * Los días de reparto de la ciudad elegida arriba. Hace falta una ciudad: son de cada una.
   */
  app.get('/api/v1/delivery/settings', async (context) => {
    if (!context.get('session').permissions.includes('sites.read')) return forbidden(context);
    const operatingSiteId = context.get('scope')?.operatingSiteId;
    if (!operatingSiteId)
      return badRequest(context, 'Elegí una ciudad para ver sus días de reparto.');
    const operations = requireOperations();
    if (!operations.getDeliverySettings)
      return context.json({ defaultWeekday: null, weekdays: [] });
    return context.json(
      DeliverySettingsSchema.parse(await operations.getDeliverySettings(operatingSiteId)),
    );
  });

  app.put('/api/v1/delivery/settings', async (context) => {
    if (!context.get('session').permissions.includes('sites.manage')) return forbidden(context);
    const operatingSiteId = context.get('scope')?.operatingSiteId;
    if (!operatingSiteId) {
      return badRequest(context, 'Elegí una ciudad para guardar sus días de reparto.');
    }
    const input = DeliverySettingsUpdateSchema.safeParse(
      await context.req.json().catch(() => null),
    );
    if (!input.success)
      return badRequest(context, 'Revisá los días de reparto.', input.error.issues);
    const operations = requireOperations();
    if (!operations.updateDeliverySettings) throw new Error('Delivery settings are not configured');
    return context.json(
      DeliverySettingsSchema.parse(
        await operations.updateDeliverySettings(
          operatingSiteId,
          input.data,
          operationsContext(context),
        ),
      ),
    );
  });

  /*
   * Los repartos (DELIVERY_RUNS_PLAN.md): las salidas de cada día, con sus pedidos. Ver pide
   * `routes.read`; crear, cambiar y borrar, `routes.manage`.
   */
  app.get('/api/v1/delivery/runs', async (context) => {
    if (!context.get('session').permissions.includes('routes.read')) return forbidden(context);
    const from = z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .catch(deliveryDateFor(new Date()))
      .parse(context.req.query('from'));
    const operations = requireOperations();
    if (!operations.listDeliveryRuns) return context.json({ runs: [], unassigned: 0 });
    return context.json(
      DeliveryRunListResponseSchema.parse(
        await operations.listDeliveryRuns(context.get('scope')?.operatingSiteId ?? null, from),
      ),
    );
  });

  /** Los pedidos desde hoy que no están en ningún reparto. Antes de `/:id`: no es un id. */
  app.get('/api/v1/delivery/runs/unassigned', async (context) => {
    if (!context.get('session').permissions.includes('routes.read')) return forbidden(context);
    const from = z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .catch(deliveryDateFor(new Date()))
      .parse(context.req.query('from'));
    const operations = requireOperations();
    const items = operations.listUnassignedOrders
      ? await operations.listUnassignedOrders(context.get('scope')?.operatingSiteId ?? null, from)
      : [];
    return context.json({ items: z.array(DeliveryRunOrderSchema).parse(items) });
  });

  app.get('/api/v1/delivery/runs/:id', async (context) => {
    if (!context.get('session').permissions.includes('routes.read')) return forbidden(context);
    const params = IdParamSchema.safeParse(context.req.param());
    if (!params.success) return badRequest(context, 'El reparto no es válido.');
    const operations = requireOperations();
    if (!operations.getDeliveryRun) throw new Error('Delivery runs are not configured');
    return context.json(
      DeliveryRunDetailSchema.parse(await operations.getDeliveryRun(params.data.id)),
    );
  });

  app.post('/api/v1/delivery/runs/:id/orders', async (context) => {
    if (!context.get('session').permissions.includes('routes.manage')) return forbidden(context);
    const params = IdParamSchema.safeParse(context.req.param());
    if (!params.success) return badRequest(context, 'El reparto no es válido.');
    const input = DeliveryRunMoveRequestSchema.safeParse(
      await context.req.json().catch(() => null),
    );
    if (!input.success)
      return badRequest(context, 'Elegí los pedidos a mover.', input.error.issues);
    const operations = requireOperations();
    if (!operations.moveOrdersToRun) throw new Error('Delivery runs are not configured');
    return context.json(
      DeliveryRunMoveResponseSchema.parse(
        await operations.moveOrdersToRun(
          params.data.id,
          input.data.orderIds,
          operationsContext(context),
        ),
      ),
    );
  });

  for (const [path, consolidated] of [
    ['consolidate', true],
    ['reopen', false],
  ] as const) {
    app.post(`/api/v1/delivery/runs/:id/${path}`, async (context) => {
      if (!context.get('session').permissions.includes('routes.manage')) return forbidden(context);
      const params = IdParamSchema.safeParse(context.req.param());
      if (!params.success) return badRequest(context, 'El reparto no es válido.');
      const operations = requireOperations();
      if (!operations.setDeliveryRunConsolidated) {
        throw new Error('Delivery runs are not configured');
      }
      return context.json(
        DeliveryRunConsolidateResponseSchema.parse(
          await operations.setDeliveryRunConsolidated(
            params.data.id,
            consolidated,
            operationsContext(context),
          ),
        ),
      );
    });
  }

  /** Armar las hojas de ruta de un reparto (fase 3): una, una por zona, o N. */
  app.post('/api/v1/delivery/runs/:id/routes', async (context) => {
    if (!context.get('session').permissions.includes('routes.manage')) return forbidden(context);
    const params = IdParamSchema.safeParse(context.req.param());
    if (!params.success) return badRequest(context, 'El reparto no es válido.');
    const input = DeliveryRunRoutesRequestSchema.safeParse(
      await context.req.json().catch(() => null),
    );
    if (!input.success)
      return badRequest(context, 'Elegí cómo armar las hojas.', input.error.issues);
    const delivery = requireDelivery();
    if (!delivery.createRoutesFromRun) throw new Error('Delivery runs are not configured');
    return context.json(
      DeliveryRunRoutesResponseSchema.parse(
        await delivery.createRoutesFromRun(params.data.id, input.data, deliveryContext(context)),
      ),
      201,
    );
  });

  app.post('/api/v1/delivery/runs', async (context) => {
    if (!context.get('session').permissions.includes('routes.manage')) return forbidden(context);
    const operatingSiteId = context.get('scope')?.operatingSiteId;
    if (!operatingSiteId) return badRequest(context, 'Elegí una ciudad para crear el reparto.');
    const input = DeliveryRunCreateRequestSchema.safeParse(
      await context.req.json().catch(() => null),
    );
    if (!input.success) return badRequest(context, 'Revisá el reparto.', input.error.issues);
    const operations = requireOperations();
    if (!operations.createDeliveryRun) throw new Error('Delivery runs are not configured');
    return context.json(
      await operations.createDeliveryRun(operatingSiteId, input.data, operationsContext(context)),
      201,
    );
  });

  app.patch('/api/v1/delivery/runs/:id', async (context) => {
    if (!context.get('session').permissions.includes('routes.manage')) return forbidden(context);
    const params = IdParamSchema.safeParse(context.req.param());
    if (!params.success) return badRequest(context, 'El reparto no es válido.');
    const input = DeliveryRunUpdateRequestSchema.safeParse(
      await context.req.json().catch(() => null),
    );
    if (!input.success) return badRequest(context, 'Revisá el reparto.', input.error.issues);
    const operations = requireOperations();
    if (!operations.updateDeliveryRun) throw new Error('Delivery runs are not configured');
    return context.json(
      DeliveryRunUpdateResponseSchema.parse(
        await operations.updateDeliveryRun(params.data.id, input.data, operationsContext(context)),
      ),
    );
  });

  app.delete('/api/v1/delivery/runs/:id', async (context) => {
    if (!context.get('session').permissions.includes('routes.manage')) return forbidden(context);
    const params = IdParamSchema.safeParse(context.req.param());
    if (!params.success) return badRequest(context, 'El reparto no es válido.');
    const operations = requireOperations();
    if (!operations.deleteDeliveryRun) throw new Error('Delivery runs are not configured');
    await operations.deleteDeliveryRun(params.data.id, operationsContext(context));
    return context.body(null, 204);
  });

  /** Las fechas de reparto que se pueden elegir para un menú en la ciudad elegida arriba. */
  app.get('/api/v1/delivery/options', async (context) => {
    const permissions = context.get('session').permissions;
    if (!permissions.includes('orders.create') && !permissions.includes('orders.edit')) {
      return forbidden(context);
    }
    const operatingSiteId = context.get('scope')?.operatingSiteId;
    const operations = requireOperations();
    if (!operatingSiteId || !operations.deliveryOptionsForMenu) {
      return context.json({ defaultDate: '', options: [] });
    }
    // Sin menú, el publicado de la ciudad: es el que usa el importador.
    const menuQuery = z.uuid().safeParse(context.req.query('menuId'));
    const menuId = menuQuery.success
      ? menuQuery.data
      : ((await operations.currentPublishedMenu(operatingSiteId)) as { id: string } | null)?.id;
    if (!menuId) return context.json({ defaultDate: '', options: [] });
    return context.json(
      DeliveryOptionsResponseSchema.parse(
        await operations.deliveryOptionsForMenu(menuId, operatingSiteId),
      ),
    );
  });

  /*
   * Ajustes de ubicación de direcciones de la ciudad elegida arriba (umbral, radio, IA, aceptar
   * sola). Hace falta una ciudad: son de cada ciudad, no globales.
   */
  app.get('/api/v1/geocoding/settings', async (context) => {
    if (!context.get('session').permissions.includes('sites.read')) return forbidden(context);
    const operatingSiteId = context.get('scope')?.operatingSiteId;
    if (!operatingSiteId) return badRequest(context, 'Elegí una ciudad para ver sus ajustes.');
    return context.json(
      GeocodingSettingsSchema.parse(
        await requireOperations().getGeocodingSettings(operatingSiteId),
      ),
    );
  });

  app.put('/api/v1/geocoding/settings', async (context) => {
    if (!context.get('session').permissions.includes('sites.manage')) return forbidden(context);
    const operatingSiteId = context.get('scope')?.operatingSiteId;
    if (!operatingSiteId) return badRequest(context, 'Elegí una ciudad para guardar sus ajustes.');
    const input = GeocodingSettingsSchema.safeParse(await context.req.json().catch(() => null));
    if (!input.success) return badRequest(context, 'Revisá los ajustes.', input.error.issues);
    const saved = await requireOperations().updateGeocodingSettings(
      operatingSiteId,
      input.data,
      operationsContext(context),
    );
    return context.json(GeocodingSettingsSchema.parse(saved));
  });

  app.get('/api/v1/geocoding/metrics', async (context) => {
    if (!context.get('session').permissions.includes('sites.read')) return forbidden(context);
    const operatingSiteId = context.get('scope')?.operatingSiteId;
    if (!operatingSiteId) return badRequest(context, 'Elegí una ciudad para ver sus métricas.');
    const days = z.coerce.number().int().min(1).max(365).catch(30).parse(context.req.query('days'));
    return context.json(
      GeocodingMetricsSchema.parse(
        await requireOperations().geocodingMetrics(operatingSiteId, days),
      ),
    );
  });

  /*
   * Ubica una lista corta de pedidos puntuales: los que acaban de importarse. El diálogo de
   * importación lo llama de a 5, como `locate-missing` por fecha.
   */
  app.post('/api/v1/orders/locate', async (context) => {
    if (!context.get('session').permissions.includes('orders.edit')) return forbidden(context);
    const input = z
      .object({ orderIds: z.array(z.uuid()).min(1).max(5) })
      .safeParse(await context.req.json().catch(() => null));
    if (!input.success) return badRequest(context, 'Revisá los pedidos a ubicar.');
    const operations = requireOperations();
    const results: { orderId: string; reason?: string; status: string }[] = [];
    for (const orderId of input.data.orderIds) {
      try {
        const result = await operations.locateOrderAddress(
          orderId,
          LOCATE_RULES,
          operationsContext(context),
        );
        results.push({
          orderId,
          ...(result.reason ? { reason: result.reason } : {}),
          status: result.status,
        });
      } catch (error) {
        results.push({
          orderId,
          reason: error instanceof Error ? error.message : 'Falló al ubicar.',
          status: 'failed',
        });
      }
    }
    return context.json({ results });
  });

  app.post('/api/v1/delivery/routes', async (context) => {
    if (!context.get('session').permissions.includes('routes.manage')) return forbidden(context);
    const input = DeliveryRouteCreateRequestSchema.safeParse(
      await context.req.json().catch(() => null),
    );
    if (!input.success)
      return badRequest(context, 'Revisá los datos de la ruta.', input.error.issues);
    const route = await requireDelivery().createRoute(
      input.data.operatingSiteId,
      input.data.deliveryDate,
      input.data.label,
      deliveryContext(context),
      input.data.geographicZoneIds ?? input.data.geographicZoneId,
    );
    return context.json(DeliveryRouteDetailSchema.parse(contractValue(route)), 201);
  });

  app.get('/api/v1/delivery/routes/:id', async (context) => {
    if (!context.get('session').permissions.includes('routes.read')) return forbidden(context);
    const params = IdParamSchema.safeParse({ id: context.req.param('id') });
    if (!params.success) return badRequest(context, 'Ruta inválida.', params.error.issues);
    const route = await requireDelivery().getRouteDetail(params.data.id);
    return context.json(DeliveryRouteDetailSchema.parse(contractValue(route)));
  });

  /*
   * Borrar una propuesta.
   *
   * Sólo borradores; publicar es lo que la vuelve real. Requiere `routes.manage`, el mismo permiso
   * que la propone: quien puede crear una propuesta puede descartarla.
   */
  app.delete('/api/v1/delivery/routes/:id', async (context) => {
    if (!context.get('session').permissions.includes('routes.manage')) return forbidden(context);
    const params = IdParamSchema.safeParse({ id: context.req.param('id') });
    if (!params.success) return badRequest(context, 'Ruta inválida.', params.error.issues);
    const result = await requireDelivery().deleteRoute(params.data.id, deliveryContext(context));
    return context.json(result as Record<string, unknown>);
  });

  /**
   * El enlace para quien reparte.
   *
   * Reemplaza a la cuenta de repartidor: no hay usuario que crear ni que dar de baja, hay una ruta
   * de un día y un enlace que vence. Generar uno nuevo revoca el anterior.
   */
  app.post('/api/v1/delivery/routes/:id/link', async (context) => {
    if (!context.get('session').permissions.includes('routes.publish')) return forbidden(context);
    const input = DeliveryRouteLinkRequestSchema.safeParse(
      await context.req.json().catch(() => ({})),
    );
    if (!input.success) return badRequest(context, 'Revisá la duración.', input.error.issues);
    const issued = await requireDelivery().issueRouteLink(
      context.req.param('id'),
      input.data.ttlHours ?? 24,
      deliveryContext(context),
    );
    return context.json(
      DeliveryRouteLinkResponseSchema.parse({
        expiresAt: issued.expiresAt.toISOString(),
        url: `${options.appOrigin}/reparto/${issued.token}`,
      }),
      201,
    );
  });

  app.delete('/api/v1/delivery/routes/:id/link', async (context) => {
    if (!context.get('session').permissions.includes('routes.publish')) return forbidden(context);
    await requireDelivery().revokeRouteLink(context.req.param('id'), deliveryContext(context));
    return context.body(null, 204);
  });

  /** Cómo va la ruta: lo mismo que ve quien reparte, para quien la mira desde el panel. */
  app.get('/api/v1/delivery/routes/:id/progress', async (context) => {
    if (!context.get('session').permissions.includes('routes.read')) return forbidden(context);
    const progress = await requireDelivery().routeProgress(context.req.param('id'));
    return context.json(DeliveryRouteProgressSchema.parse(contractValue(progress)));
  });

  app.post('/api/v1/delivery/routes/:id/publish', async (context) => {
    if (!context.get('session').permissions.includes('routes.publish')) return forbidden(context);
    const params = IdParamSchema.safeParse({ id: context.req.param('id') });
    if (!params.success) return badRequest(context, 'Ruta inválida.', params.error.issues);
    const route = await requireDelivery().publishRoute(params.data.id, deliveryContext(context));
    return context.json(DeliveryRouteDetailSchema.parse(contractValue(route)));
  });

  /*
   * La salida, la llegada y la hora de salida de una ruta (2026-10-24). Las direcciones se ubican
   * cerca de la ciudad de la ruta; vacío vuelve a lo de la ciudad.
   */
  app.patch('/api/v1/delivery/routes/:id/endpoints', async (context) => {
    if (!context.get('session').permissions.includes('routes.manage')) return forbidden(context);
    const params = IdParamSchema.safeParse({ id: context.req.param('id') });
    const input = RouteEndpointsUpdateSchema.safeParse(await context.req.json().catch(() => null));
    if (!params.success || !input.success)
      return badRequest(context, 'Revisá la salida, la llegada y la hora (HH:MM).');
    const delivery = requireDelivery();
    const operations = requireOperations();
    if (!delivery.setRouteEndpoints || !delivery.routeSite || !operations.locatePlace)
      throw new Error('Route endpoints are not configured');
    const siteId = await delivery.routeSite(params.data.id);
    const locate = async (text: string | undefined) =>
      text === undefined ? undefined : text ? await operations.locatePlace?.(text, siteId) : null;
    const route = await delivery.setRouteEndpoints(params.data.id, {
      departureTime: input.data.departureTime,
      end: await locate(input.data.endAddress),
      start: await locate(input.data.startAddress),
    });
    return context.json(DeliveryRouteDetailSchema.parse(contractValue(route)));
  });

  app.put('/api/v1/delivery/routes/:id/stops', async (context) => {
    if (!context.get('session').permissions.includes('routes.manage')) return forbidden(context);
    const params = IdParamSchema.safeParse({ id: context.req.param('id') });
    const input = DeliveryStopReorderRequestSchema.safeParse(
      await context.req.json().catch(() => null),
    );
    if (!params.success || !input.success)
      return badRequest(
        context,
        'Revisá el orden de las paradas.',
        (!params.success ? params.error.issues : undefined) ??
          (!input.success ? input.error.issues : undefined),
      );
    const route = await requireDelivery().reorderStops(params.data.id, input.data.stopIds);
    return context.json(DeliveryRouteDetailSchema.parse(contractValue(route)));
  });

  /*
   * Editar una hoja, también publicada (2026-11-05): una hoja de ruta nunca es definitiva. Se le
   * suman pedidos del día que no están en ninguna y se le sacan paradas que no se entregaron.
   */
  app.get('/api/v1/delivery/routes/:id/available-orders', async (context) => {
    if (!context.get('session').permissions.includes('routes.manage')) return forbidden(context);
    const params = IdParamSchema.safeParse({ id: context.req.param('id') });
    if (!params.success) return badRequest(context, 'Ruta inválida.', params.error.issues);
    const delivery = requireDelivery();
    if (!delivery.availableOrders) throw new Error('Route editing is not configured');
    const orders = await delivery.availableOrders(params.data.id);
    return context.json(DeliveryAvailableOrdersResponseSchema.parse(contractValue({ orders })));
  });

  app.post('/api/v1/delivery/routes/:id/stops', async (context) => {
    if (!context.get('session').permissions.includes('routes.manage')) return forbidden(context);
    const params = IdParamSchema.safeParse({ id: context.req.param('id') });
    const input = DeliveryAddStopsRequestSchema.safeParse(
      await context.req.json().catch(() => null),
    );
    if (!params.success || !input.success)
      return badRequest(
        context,
        'Elegí qué pedidos sumar.',
        (!params.success ? params.error.issues : undefined) ??
          (!input.success ? input.error.issues : undefined),
      );
    const delivery = requireDelivery();
    if (!delivery.addStops) throw new Error('Route editing is not configured');
    const route = await delivery.addStops(
      params.data.id,
      input.data.orderIds,
      deliveryContext(context),
    );
    return context.json(DeliveryRouteDetailSchema.parse(contractValue(route)));
  });

  app.delete('/api/v1/delivery/routes/:id/stops/:stopId', async (context) => {
    if (!context.get('session').permissions.includes('routes.manage')) return forbidden(context);
    const params = IdParamSchema.safeParse({ id: context.req.param('id') });
    const stop = IdParamSchema.safeParse({ id: context.req.param('stopId') });
    if (!params.success || !stop.success) return badRequest(context, 'Parada inválida.');
    const delivery = requireDelivery();
    if (!delivery.removeStop) throw new Error('Route editing is not configured');
    const route = await delivery.removeStop(params.data.id, stop.data.id, deliveryContext(context));
    return context.json(DeliveryRouteDetailSchema.parse(contractValue(route)));
  });

  app.post('/api/v1/delivery/stops/:id/trigger', async (context) => {
    if (!context.get('session').permissions.includes('delivery.trigger_messages'))
      return forbidden(context);
    const params = IdParamSchema.safeParse({ id: context.req.param('id') });
    const input = DeliveryTriggerRequestSchema.safeParse(
      await context.req.json().catch(() => null),
    );
    if (!params.success || !input.success)
      return badRequest(
        context,
        'Revisá la acción a disparar.',
        (!params.success ? params.error.issues : undefined) ??
          (!input.success ? input.error.issues : undefined),
      );
    const result = await requireDelivery().triggerMessage(
      params.data.id,
      input.data.action,
      deliveryContext(context),
    );
    return context.json(DeliveryTriggerResponseSchema.parse(result));
  });

  app.get('/api/v1/stats', async (context) => {
    if (!context.get('session').permissions.includes('stats.read')) return forbidden(context);
    const query = StatsQuerySchema.safeParse(context.req.query());
    if (!query.success) return badRequest(context, 'Revisá el filtro.', query.error.issues);
    const site = await resolveSiteQuery(context, query.data.operatingSiteId);
    if (!site) return forbidden(context);
    const overview = await requireOperations().getStatsOverview({
      ...query.data,
      ...(site.operatingSiteId ? { operatingSiteId: site.operatingSiteId } : {}),
    });
    return context.json(StatsOverviewSchema.parse(contractValue(overview)));
  });

  /*
   * El análisis contable por período y ciudad (STATS_REDESIGN_PLAN.md), con los mismos filtros que
   * el resto de Estadísticas. `?format=xlsx` lo baja en Excel.
   */
  app.get('/api/v1/stats/periods', async (context) => {
    if (!context.get('session').permissions.includes('stats.read')) return forbidden(context);
    const query = StatsPeriodsQuerySchema.safeParse(context.req.query());
    if (!query.success) return badRequest(context, 'Revisá el filtro.', query.error.issues);
    const site = await resolveSiteQuery(context, query.data.operatingSiteId);
    if (!site) return forbidden(context);
    const { format, ...filters } = query.data;
    const periods = StatsPeriodsResponseSchema.parse(
      contractValue(
        await requireOperations().getStatsPeriods({
          ...filters,
          ...(site.operatingSiteId ? { operatingSiteId: site.operatingSiteId } : {}),
        }),
      ),
    );
    if (format !== 'xlsx') return context.json(periods);
    const range =
      filters.from || filters.to
        ? ` del ${filters.from ?? 'inicio'} al ${filters.to ?? 'hoy'}`
        : ' (todo el historial)';
    context.header('cache-control', 'private, no-store');
    context.header('content-disposition', 'attachment; filename="analisis-contable.xlsx"');
    context.header(
      'content-type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );
    return context.body(buildStatsPeriodsExcel(periods, `Análisis contable${range}`), 200);
  });

  // "Lo que pasó": los eventos del período en curso para el feed de Estadísticas.
  /*
   * Reportes inteligentes (2026-12-05): los números salen de las mismas consultas que la pantalla;
   * la IA (el proveedor configurado) sólo los redacta. Treinta por persona y por día.
   */
  app.post('/api/v1/stats/report', async (context) => {
    if (!context.get('session').permissions.includes('stats.read')) return forbidden(context);
    const input = StatsReportRequestSchema.safeParse(await context.req.json().catch(() => null));
    if (!input.success)
      return badRequest(context, 'Revisá el filtro del reporte.', input.error.issues);
    const site = await resolveSiteQuery(context, input.data.operatingSiteId);
    if (!site) return forbidden(context);
    const { focus, from, question, to } = input.data;
    const scope = site.operatingSiteId ? { operatingSiteId: site.operatingSiteId } : {};
    const range = { ...(from ? { from } : {}), ...(to ? { to } : {}) };
    const previousWindow = from && to ? precedingWindow(from, to) : null;
    const operations = requireOperations();
    const [overviewRaw, periodsRaw, previousRaw] = await Promise.all([
      operations.getStatsOverview({ ...range, ...scope }),
      operations.getStatsPeriods({ ...range, ...scope }),
      previousWindow
        ? operations.getStatsOverview({ ...previousWindow, ...scope })
        : Promise.resolve(null),
    ]);
    const overview = StatsOverviewSchema.parse(contractValue(overviewRaw));
    const periods = StatsPeriodsResponseSchema.parse(contractValue(periodsRaw));
    const siteName = site.operatingSiteId
      ? (overview.byZone.find((row) => row.operatingSiteId === site.operatingSiteId)
          ?.operatingSiteName ??
        periods.rows[0]?.operatingSiteName ??
        'la ciudad elegida')
      : null;
    const data = buildStatsReportData({
      filters: { from, siteName, to },
      overview,
      periods,
      previous:
        previousWindow && previousRaw
          ? {
              ...previousWindow,
              overview: StatsOverviewSchema.parse(contractValue(previousRaw)),
            }
          : null,
    });
    const result = await requireAiTasks().runTask('stats_report', {}, aiEngineContext(context), {
      dailyLimit: { max: 30, taskPrefix: 'stats_report' },
      userPrompt: buildStatsReportPrompt({ data, focus, question }),
    });
    return context.json(
      StatsReportResponseSchema.parse({
        generatedAt: new Date().toISOString(),
        model: result.model,
        providerKey: result.providerKey,
        report: typeof result.output === 'string' ? result.output : JSON.stringify(result.output),
      }),
    );
  });

  app.get('/api/v1/stats/events', async (context) => {
    if (!context.get('session').permissions.includes('stats.read')) return forbidden(context);
    const site = await resolveSiteQuery(context, context.req.query('operatingSiteId'));
    if (!site) return forbidden(context);
    const items = await requireOperations().getStatsEvents(
      site.operatingSiteId ? { operatingSiteId: site.operatingSiteId } : {},
    );
    return context.json(StatsEventsResponseSchema.parse({ items }));
  });

  app.get('/api/v1/payments', async (context) => {
    if (!context.get('session').permissions.includes('payments.read')) return forbidden(context);
    const items = await requirePayments().listByStatus(context.req.query('status'));
    return context.json(PaymentListResponseSchema.parse({ items: contractValue(items) }));
  });

  app.get('/api/v1/payments/dashboard', async (context) => {
    if (!context.get('session').permissions.includes('payments.read')) return forbidden(context);
    const site = await resolveSiteQuery(context, context.req.query('operatingSiteId'));
    if (!site) return forbidden(context);
    const dashboard = await requirePayments().dashboard(site.operatingSiteId ?? undefined);
    return context.json(PaymentsDashboardSchema.parse(contractValue(dashboard)));
  });

  app.get('/api/v1/payments/collections', async (context) => {
    if (!context.get('session').permissions.includes('payments.read')) return forbidden(context);
    const items = await requirePayments().listUnsettledCollections(
      context.req.query('collectedByUserId'),
    );
    return context.json(CashCollectionListResponseSchema.parse({ items: contractValue(items) }));
  });

  app.post('/api/v1/payments/orders/:id/collections', async (context) => {
    if (!context.get('session').permissions.includes('payments.record')) return forbidden(context);
    const params = IdParamSchema.safeParse({ id: context.req.param('id') });
    const input = CashCollectionRequestSchema.safeParse(await context.req.json().catch(() => null));
    if (!params.success || !input.success)
      return badRequest(
        context,
        'Revisá el cobro.',
        (!params.success ? params.error.issues : undefined) ??
          (!input.success ? input.error.issues : undefined),
      );
    const collection = await requirePayments().recordCollection(
      params.data.id,
      input.data.amountMinor,
      input.data.method,
      paymentsContext(context),
    );
    return context.json(CashCollectionSchema.parse(contractValue(collection)), 201);
  });

  app.get('/api/v1/payments/methods', async (context) => {
    if (!context.get('session').permissions.includes('payments.read')) return forbidden(context);
    const items = await requirePayments().listPaymentMethods();
    return context.json(PaymentMethodListResponseSchema.parse({ items: contractValue(items) }));
  });

  app.patch('/api/v1/payments/methods', async (context) => {
    if (!context.get('session').permissions.includes('payments.override'))
      return forbidden(context);
    const input = PaymentMethodsUpdateRequestSchema.safeParse(
      await context.req.json().catch(() => null),
    );
    if (!input.success)
      return badRequest(context, 'Revisá los métodos de pago.', input.error.issues);
    const items = await requirePayments().updatePaymentMethods(
      input.data.methods,
      paymentsContext(context),
    );
    return context.json(PaymentMethodListResponseSchema.parse({ items: contractValue(items) }));
  });

  /**
   * Aspecto de la app para quien está logueado. Sin permiso: es la preferencia de uno mismo, y
   * cualquiera que pueda entrar puede elegir con qué tamaño de letra trabaja.
   */
  /** Cambiar la propia contraseña sabiendo la actual. Sin permiso: es la cuenta de uno mismo. */
  app.post('/api/v1/me/password', async (context) => {
    const input = PasswordChangeRequestSchema.safeParse(await context.req.json().catch(() => null));
    if (!input.success) {
      return badRequest(
        context,
        'Revisá las contraseñas (la nueva necesita 12 caracteres como mínimo).',
        input.error.issues,
      );
    }
    if (!options.passwordReset) throw new Error('Password reset engine is not configured');

    const session = context.get('session');
    await options.passwordReset.changeOwn({
      currentPassword: input.data.currentPassword,
      exceptSessionId: session.sessionId,
      newPassword: input.data.newPassword,
      userId: session.userId,
    });
    return context.json({ message: 'Contraseña cambiada. Cerramos tus otras sesiones abiertas.' });
  });

  app.get('/api/v1/me/appearance', async (context) => {
    if (!options.appearance) throw new Error('Appearance engine is not configured');
    const appearance = await options.appearance.get(context.get('session').userId);
    return context.json(AppearanceSchema.parse(contractValue(appearance)));
  });

  app.patch('/api/v1/me/appearance', async (context) => {
    if (!options.appearance) throw new Error('Appearance engine is not configured');
    const input = AppearanceUpdateRequestSchema.safeParse(
      await context.req.json().catch(() => null),
    );
    if (!input.success) return badRequest(context, 'Revisá la apariencia.', input.error.issues);
    const appearance = await options.appearance.save(context.get('session').userId, input.data);
    return context.json(AppearanceSchema.parse(contractValue(appearance)));
  });

  app.get('/api/v1/dashboard/layout', async (context) => {
    if (!options.dashboardLayout) throw new Error('Dashboard layout engine is not configured');
    const widgets = await options.dashboardLayout.get(context.get('session').userId);
    // Null means "never customised", which the client reads as "use the default" rather than "no
    // widgets" — an empty array is a real, deliberate choice and must survive a reload.
    return context.json(DashboardLayoutSchema.parse({ widgets: widgets ?? [] }));
  });

  app.put('/api/v1/dashboard/layout', async (context) => {
    if (!options.dashboardLayout) throw new Error('Dashboard layout engine is not configured');
    const input = DashboardLayoutSchema.safeParse(await context.req.json().catch(() => null));
    if (!input.success) return badRequest(context, 'Revisá el tablero.', input.error.issues);
    const widgets = await options.dashboardLayout.save(
      context.get('session').userId,
      input.data.widgets,
    );
    return context.json(DashboardLayoutSchema.parse({ widgets }));
  });

  app.delete('/api/v1/dashboard/layout', async (context) => {
    if (!options.dashboardLayout) throw new Error('Dashboard layout engine is not configured');
    await options.dashboardLayout.reset(context.get('session').userId);
    return context.body(null, 204);
  });

  app.get('/api/v1/calendar', async (context) => {
    const session = context.get('session');
    if (!session.permissions.includes('calendar.use')) return forbidden(context);
    if (!options.calendar) throw new Error('Calendar engine is not configured');
    const from = context.req.query('from');
    const to = context.req.query('to');
    if (!from || !to) return badRequest(context, 'Indicá el rango de fechas.');

    const site = await resolveSiteQuery(context, context.req.query('operatingSiteId'));
    if (!site) return forbidden(context);
    const items = await options.calendar.listEvents({
      from,
      operatingSiteId: site.operatingSiteId,
      to,
      // Personal reminders are filtered by the service against this, not by the caller.
      viewerUserId: session.userId,
    });
    return context.json(CalendarEventListResponseSchema.parse({ items: contractValue(items) }));
  });

  app.post('/api/v1/calendar/reminders', async (context) => {
    if (!context.get('session').permissions.includes('calendar.use')) return forbidden(context);
    if (!options.calendar) throw new Error('Calendar engine is not configured');
    const input = CalendarReminderCreateRequestSchema.safeParse(
      await context.req.json().catch(() => null),
    );
    if (!input.success) return badRequest(context, 'Revisá el recordatorio.', input.error.issues);
    const created = await options.calendar.createReminder(input.data, calendarContext(context));
    return context.json(contractValue(created), 201);
  });

  app.patch('/api/v1/calendar/reminders/:id', async (context) => {
    if (!context.get('session').permissions.includes('calendar.use')) return forbidden(context);
    if (!options.calendar) throw new Error('Calendar engine is not configured');
    const params = IdParamSchema.safeParse({ id: context.req.param('id') });
    const input = CalendarReminderDoneRequestSchema.safeParse(
      await context.req.json().catch(() => null),
    );
    if (!params.success || !input.success) return badRequest(context, 'Revisá el recordatorio.');
    await options.calendar.setReminderDone(
      params.data.id,
      input.data.done,
      calendarContext(context),
    );
    return context.body(null, 204);
  });

  app.delete('/api/v1/calendar/reminders/:id', async (context) => {
    if (!context.get('session').permissions.includes('calendar.use')) return forbidden(context);
    if (!options.calendar) throw new Error('Calendar engine is not configured');
    const params = IdParamSchema.safeParse({ id: context.req.param('id') });
    if (!params.success) return badRequest(context, 'El recordatorio no es válido.');
    await options.calendar.deleteReminder(params.data.id, calendarContext(context));
    return context.body(null, 204);
  });

  /*
   * Las publicaciones del tablero (DASHBOARD_FEED_PLAN.md, "Comunicaciones"). Leer y publicar con
   * `feed.post`; fijar y las novedades del sistema con `feed.moderate` (lo valida el servicio).
   */
  app.get('/api/v1/feed/posts', async (context) => {
    const session = context.get('session');
    if (!session.permissions.includes('feed.post')) return forbidden(context);
    const before = context.req.query('before');
    const operatingSiteId = context.get('scope')?.operatingSiteId ?? null;
    const [items, unreadCount] = await Promise.all([
      requireFeed().listPosts({
        before: before && !Number.isNaN(Date.parse(before)) ? new Date(before) : undefined,
        operatingSiteId,
        viewerUserId: session.userId,
      }),
      requireFeed().unreadCount(session.userId, operatingSiteId),
    ]);
    return context.json(
      FeedPostListResponseSchema.parse({ items: contractValue(items), unreadCount }),
    );
  });

  app.post('/api/v1/feed/posts', async (context) => {
    if (!context.get('session').permissions.includes('feed.post')) return forbidden(context);
    const input = FeedPostCreateRequestSchema.safeParse(await context.req.json().catch(() => null));
    if (!input.success) return badRequest(context, 'Revisá la publicación.', input.error.issues);
    const created = await requireFeed().createPost(
      {
        body: input.data.body,
        operatingSiteId: input.data.operatingSiteId ?? null,
        pinnedUntil: input.data.pinnedUntil ? new Date(input.data.pinnedUntil) : null,
        tag: input.data.tag,
      },
      feedContext(context),
    );
    return context.json(created, 201);
  });

  app.patch('/api/v1/feed/posts/:id', async (context) => {
    if (!context.get('session').permissions.includes('feed.post')) return forbidden(context);
    const params = IdParamSchema.safeParse({ id: context.req.param('id') });
    const input = FeedPostUpdateRequestSchema.safeParse(await context.req.json().catch(() => null));
    if (!params.success || !input.success) return badRequest(context, 'Revisá la publicación.');
    await requireFeed().updatePost(params.data.id, input.data, feedContext(context));
    return context.body(null, 204);
  });

  app.delete('/api/v1/feed/posts/:id', async (context) => {
    if (!context.get('session').permissions.includes('feed.post')) return forbidden(context);
    const params = IdParamSchema.safeParse({ id: context.req.param('id') });
    if (!params.success) return badRequest(context, 'La publicación no es válida.');
    await requireFeed().deletePost(params.data.id, feedContext(context));
    return context.body(null, 204);
  });

  app.put('/api/v1/feed/posts/:id/pin', async (context) => {
    if (!context.get('session').permissions.includes('feed.moderate')) return forbidden(context);
    const params = IdParamSchema.safeParse({ id: context.req.param('id') });
    const input = FeedPostPinRequestSchema.safeParse(await context.req.json().catch(() => null));
    if (!params.success || !input.success) return badRequest(context, 'Revisá la fecha.');
    await requireFeed().setPinned(
      params.data.id,
      input.data.pinnedUntil ? new Date(input.data.pinnedUntil) : null,
      feedContext(context),
    );
    return context.body(null, 204);
  });

  app.post('/api/v1/feed/posts/:id/read', async (context) => {
    const session = context.get('session');
    if (!session.permissions.includes('feed.post')) return forbidden(context);
    const params = IdParamSchema.safeParse({ id: context.req.param('id') });
    const input = FeedPostReadRequestSchema.safeParse(await context.req.json().catch(() => ({})));
    if (!params.success || !input.success)
      return badRequest(context, 'La publicación no es válida.');
    await requireFeed().markRead(params.data.id, session.userId, input.data.acknowledge);
    return context.body(null, 204);
  });

  app.get('/api/v1/feed/posts/:id/readers', async (context) => {
    if (!context.get('session').permissions.includes('feed.post')) return forbidden(context);
    const params = IdParamSchema.safeParse({ id: context.req.param('id') });
    if (!params.success) return badRequest(context, 'La publicación no es válida.');
    const readers = await requireFeed().readers(params.data.id);
    return context.json(FeedPostReadersResponseSchema.parse(contractValue(readers)));
  });

  // El punto del menú: cuántas publicaciones nuevas no vio. Liviano, se pide seguido.
  app.get('/api/v1/feed/unread', async (context) => {
    const session = context.get('session');
    if (!session.permissions.includes('feed.post')) return forbidden(context);
    const count = await requireFeed().unreadCount(
      session.userId,
      context.get('scope')?.operatingSiteId ?? null,
    );
    return context.json(FeedUnreadResponseSchema.parse({ count }));
  });

  app.get('/api/v1/feed/posts/:id/replies', async (context) => {
    if (!context.get('session').permissions.includes('feed.post')) return forbidden(context);
    const params = IdParamSchema.safeParse({ id: context.req.param('id') });
    if (!params.success) return badRequest(context, 'La publicación no es válida.');
    const items = await requireFeed().listReplies(params.data.id);
    return context.json(FeedReplyListResponseSchema.parse({ items: contractValue(items) }));
  });

  app.post('/api/v1/feed/posts/:id/replies', async (context) => {
    if (!context.get('session').permissions.includes('feed.post')) return forbidden(context);
    const params = IdParamSchema.safeParse({ id: context.req.param('id') });
    const input = FeedReplyCreateRequestSchema.safeParse(
      await context.req.json().catch(() => null),
    );
    if (!params.success || !input.success)
      return badRequest(
        context,
        'Revisá la respuesta.',
        input.success ? undefined : input.error.issues,
      );
    const created = await requireFeed().addReply(
      params.data.id,
      input.data.body,
      feedContext(context),
    );
    return context.json(created, 201);
  });

  app.delete('/api/v1/feed/replies/:id', async (context) => {
    if (!context.get('session').permissions.includes('feed.post')) return forbidden(context);
    const params = IdParamSchema.safeParse({ id: context.req.param('id') });
    if (!params.success) return badRequest(context, 'La respuesta no es válida.');
    await requireFeed().deleteReply(params.data.id, feedContext(context));
    return context.body(null, 204);
  });

  app.put('/api/v1/feed/posts/:id/reaction', async (context) => {
    const session = context.get('session');
    if (!session.permissions.includes('feed.post')) return forbidden(context);
    const params = IdParamSchema.safeParse({ id: context.req.param('id') });
    const input = FeedReactionRequestSchema.safeParse(await context.req.json().catch(() => null));
    if (!params.success || !input.success)
      return badRequest(context, 'La publicación no es válida.');
    await requireFeed().setReaction(params.data.id, session.userId, input.data.on);
    return context.body(null, 204);
  });

  // Los consejos del día: cada uno con el permiso de lo que muestra (el de ventas, stats.read).
  app.get('/api/v1/feed/tips', async (context) => {
    const session = context.get('session');
    if (!session.permissions.includes('feed.post')) return forbidden(context);
    const items = await requireFeed().tips({
      operatingSiteId: context.get('scope')?.operatingSiteId ?? null,
      permissions: session.permissions,
    });
    return context.json(FeedTipListResponseSchema.parse({ items }));
  });

  // Hecho y pospuesto de las tarjetas del feed: por persona.
  app.get('/api/v1/feed/cards/hidden', async (context) => {
    const session = context.get('session');
    if (!session.permissions.includes('feed.post')) return forbidden(context);
    const keys = await requireFeed().hiddenCards(session.userId);
    return context.json(FeedHiddenCardsResponseSchema.parse({ keys }));
  });

  app.put('/api/v1/feed/cards', async (context) => {
    const session = context.get('session');
    if (!session.permissions.includes('feed.post')) return forbidden(context);
    const input = FeedCardStateRequestSchema.safeParse(await context.req.json().catch(() => null));
    if (!input.success) return badRequest(context, 'La tarjeta no es válida.');
    await requireFeed().setCardHidden(
      session.userId,
      input.data.cardKey,
      input.data.hiddenUntil ? new Date(input.data.hiddenUntil) : null,
    );
    return context.body(null, 204);
  });

  app.get('/api/v1/cancellation-reasons', async (context) => {
    if (!context.get('session').permissions.includes('orders.read')) return forbidden(context);
    // Only the active ones for the cancel picker; the settings screen asks for all of them.
    const onlyActive = context.req.query('all') !== 'true';
    const items = await requireOperations().listCancellationReasons(onlyActive);
    return context.json(
      CancellationReasonListResponseSchema.parse({ items: contractValue(items) }),
    );
  });

  app.put('/api/v1/cancellation-reasons', async (context) => {
    if (!context.get('session').permissions.includes('orders.cancel')) return forbidden(context);
    const input = CancellationReasonsUpdateRequestSchema.safeParse(
      await context.req.json().catch(() => null),
    );
    if (!input.success)
      return badRequest(context, 'Revisá los motivos de cancelación.', input.error.issues);
    const items = await requireOperations().replaceCancellationReasons(
      input.data.reasons,
      operationsContext(context),
    );
    return context.json(
      CancellationReasonListResponseSchema.parse({ items: contractValue(items) }),
    );
  });

  app.get('/api/v1/payments/orders/:id/transfers', async (context) => {
    if (!context.get('session').permissions.includes('payments.read')) return forbidden(context);
    const params = IdParamSchema.safeParse({ id: context.req.param('id') });
    if (!params.success) return badRequest(context, 'El pedido no es válido.', params.error.issues);
    const items = await requirePayments().listTransferReconciliations(params.data.id);
    return context.json(
      TransferReconciliationListResponseSchema.parse({ items: contractValue(items) }),
    );
  });

  app.post('/api/v1/payments/orders/:id/transfers', async (context) => {
    if (!context.get('session').permissions.includes('payments.record')) return forbidden(context);
    const params = IdParamSchema.safeParse({ id: context.req.param('id') });
    const input = TransferReconciliationRequestSchema.safeParse(
      await context.req.json().catch(() => null),
    );
    if (!params.success || !input.success) {
      return badRequest(context, 'Revisá los datos de la conciliación.', [
        ...(params.error?.issues ?? []),
        ...(input.error?.issues ?? []),
      ]);
    }
    const requestId = context.get('requestId');
    const reconciliation = await requirePayments().reconcileTransfer(
      {
        amountMinor: input.data.amountMinor,
        notes: input.data.notes,
        operationCode: input.data.operationCode,
        orderId: params.data.id,
        ...(input.data.receiptExpiresAt
          ? { receiptExpiresAt: new Date(input.data.receiptExpiresAt) }
          : {}),
        receiptUrl: input.data.receiptUrl,
      },
      {
        actorUserId: context.get('session').userId,
        correlationId: requestId,
        requestId,
        source: 'api',
      },
    );
    return context.json(TransferReconciliationSchema.parse(contractValue(reconciliation)), 201);
  });

  /**
   * The receipt image. Stored in the same blob store as CMS media rather than a second one, and
   * kept deliberately separate from the reconciliation record: the row must outlive the image, so
   * the 40-day purge removes proof without erasing that the payment was verified.
   */
  app.post('/api/v1/payments/receipts', async (context) => {
    if (!context.get('session').permissions.includes('payments.record')) return forbidden(context);
    const contentType = context.req.header('content-type') ?? '';
    if (!MEDIA_ALLOWED_CONTENT_TYPES.has(contentType))
      return badRequest(context, 'El comprobante debe ser JPEG, PNG o WebP.');
    const bytes = new Uint8Array(await context.req.arrayBuffer());
    if (bytes.byteLength === 0) return badRequest(context, 'El archivo está vacío.');
    if (bytes.byteLength > MEDIA_MAX_BYTES)
      return badRequest(context, 'El comprobante no puede superar los 8 MB.');

    const { url } = await requireAvatarStorage().uploadMedia(bytes, contentType);
    return context.json({
      // 40 days, as agreed: long enough to resolve a dispute, short enough not to hoard receipts.
      expiresAt: new Date(Date.now() + 40 * 24 * 60 * 60 * 1000).toISOString(),
      url,
    });
  });

  app.post('/api/v1/payments/collections/:id/settle', async (context) => {
    if (!context.get('session').permissions.includes('payments.settle')) return forbidden(context);
    const params = IdParamSchema.safeParse({ id: context.req.param('id') });
    const input = CashSettlementRequestSchema.safeParse(await context.req.json().catch(() => null));
    if (!params.success || !input.success)
      return badRequest(
        context,
        'Revisá la rendición.',
        (!params.success ? params.error.issues : undefined) ??
          (!input.success ? input.error.issues : undefined),
      );
    const settlement = await requirePayments().settleCollection(
      params.data.id,
      input.data.receivedByUserId,
      paymentsContext(context),
    );
    return context.json(contractValue(settlement), 201);
  });

  app.get('/api/v1/menus', async (context) => {
    const permissions = context.get('session').permissions;
    if (!permissions.includes('orders.read') && !permissions.includes('production.read')) {
      return forbidden(context);
    }
    const items = await requireOperations().listMenus();
    return context.json(MenuListResponseSchema.parse({ items: contractValue(items) }));
  });

  app.post('/api/v1/menus', async (context) => {
    if (!context.get('session').permissions.includes('production.generate'))
      return forbidden(context);
    const input = MenuCreateRequestSchema.safeParse(await context.req.json().catch(() => null));
    if (!input.success) {
      const code: ApiErrorCode = 'BAD_REQUEST';
      return context.json(
        {
          error: {
            code,
            details: input.error.issues,
            message: 'Revisá la semana y sus opciones.',
            requestId: context.get('requestId'),
          },
        },
        statusForCode(code),
      );
    }
    const menu = await requireOperations().createMenu(input.data, operationsContext(context));
    return context.json(
      MenuListResponseSchema.parse({ items: [contractValue(menu)] }).items[0],
      201,
    );
  });

  // "Los menús se deben poder modificar. Pueden haber errores de carga." — same body shape as
  // create, works on master or regional rows alike, and never depends on the target menu's status
  // (offering rows are snapshot-independent for any order already placed — see updateMenu's
  // comment in postgres-operations-service.ts).
  app.patch('/api/v1/menus/:id', async (context) => {
    if (!context.get('session').permissions.includes('production.generate'))
      return forbidden(context);
    const params = IdParamSchema.safeParse(context.req.param());
    const input = MenuCreateRequestSchema.safeParse(await context.req.json().catch(() => null));
    if (!params.success || !input.success)
      return badRequest(
        context,
        'Revisá la semana y sus opciones.',
        input.success ? undefined : input.error.issues,
      );
    const menu = await requireOperations().updateMenu(
      params.data.id,
      input.data,
      operationsContext(context),
    );
    return context.json(MenuListResponseSchema.parse({ items: [contractValue(menu)] }).items[0]);
  });

  // "Precios por ubicación" editing: lighter than PATCH /api/v1/menus/:id — just the price for a
  // size on one already-distributed menu, without resubmitting its offerings/dishes.
  app.patch('/api/v1/menus/:id/prices', async (context) => {
    if (!context.get('session').permissions.includes('production.generate'))
      return forbidden(context);
    const params = IdParamSchema.safeParse(context.req.param());
    const input = MenuPricesUpdateRequestSchema.safeParse(
      await context.req.json().catch(() => null),
    );
    if (!params.success || !input.success)
      return badRequest(
        context,
        'Revisá los precios.',
        input.success ? undefined : input.error.issues,
      );
    const menu = await requireOperations().updateMenuPrices(
      params.data.id,
      input.data.prices,
      operationsContext(context),
    );
    return context.json(MenuListResponseSchema.parse({ items: [contractValue(menu)] }).items[0]);
  });

  // "Debemos permitir borrar los menús sin pedidos cargados" — deleteMenu itself checks for
  // existing orders and 409s with a clear message rather than surfacing the underlying
  // foreign-key restriction.
  app.delete('/api/v1/menus/:id', async (context) => {
    if (!context.get('session').permissions.includes('production.generate'))
      return forbidden(context);
    const params = IdParamSchema.safeParse(context.req.param());
    if (!params.success) return badRequest(context, 'El menú indicado no es válido.');
    await requireOperations().deleteMenu(params.data.id, operationsContext(context));
    return context.body(null, 204);
  });

  app.post('/api/v1/menus/:id/distribute', async (context) => {
    const permissions = context.get('session').permissions;
    if (!permissions.includes('menus.distribute')) return forbidden(context);
    const params = IdParamSchema.safeParse(context.req.param());
    if (!params.success)
      return badRequest(context, 'El menú indicado no es válido.', params.error.issues);
    const input = MenuDistributeRequestSchema.safeParse(await context.req.json().catch(() => null));
    if (!input.success) return badRequest(context, 'Revisá la distribución.', input.error.issues);
    // Replacing regional customisations is a separate grant, not a stronger flag on the same one.
    if (input.data.mode === 'REPLACE' && !permissions.includes('menus.distribute_replace'))
      return forbidden(context);
    const results = await requireOperations().distributeMenu(
      params.data.id,
      input.data,
      operationsContext(context),
    );
    return context.json(MenuDistributionResponseSchema.parse({ results: contractValue(results) }));
  });

  app.post('/api/v1/menus/:id/publish', async (context) => {
    if (!context.get('session').permissions.includes('production.generate'))
      return forbidden(context);
    const params = IdParamSchema.safeParse(context.req.param());
    if (!params.success) {
      const code: ApiErrorCode = 'BAD_REQUEST';
      return context.json(
        {
          error: {
            code,
            message: 'El menú indicado no es válido.',
            requestId: context.get('requestId'),
          },
        },
        statusForCode(code),
      );
    }
    const menu = await requireOperations().publishMenu(params.data.id, operationsContext(context));
    return context.json(MenuListResponseSchema.parse({ items: [contractValue(menu)] }).items[0]);
  });

  app.get('/api/v1/orders', async (context) => {
    if (!context.get('session').permissions.includes('orders.read')) return forbidden(context);
    const query = OrderListQuerySchema.safeParse(context.req.query());
    if (!query.success)
      return badRequest(context, 'Los filtros de pedidos no son válidos.', query.error.issues);
    const page = await requireOperations().listOrders(scoped(context, query.data));
    return context.json(OrderPageResponseSchema.parse(contractValue(page)));
  });

  /*
   * Una sola ruta para las dos salidas: el CSV para meter los pedidos en otra herramienta y la
   * planilla para mirarla y reenviarla. Comparten filtros, recorte y auditoría; cambiarlas por dos
   * rutas sería sostener dos veces la misma lista de filtros.
   */
  /**
   * Los pedidos repetidos del período en curso, para corregirlos: el mismo cliente con el mismo
   * pedido más de una vez. Sólo lista; se eliminan con el borrado de siempre.
   */
  /*
   * Lo que hay que despachar en un día (hoy, si no se dice otro): la alerta del panel y de Pedidos,
   * y lo que determina las hojas de ruta de ese día.
   */
  app.get('/api/v1/orders/dispatch', async (context) => {
    if (!context.get('session').permissions.includes('orders.read')) return forbidden(context);
    const date = z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .catch(deliveryDateFor(new Date()))
      .parse(context.req.query('date'));
    const operations = requireOperations();
    if (!operations.dispatchSummary) {
      return context.json({ date, drafts: 0, next: null, total: 0, unlocated: 0, unrouted: 0 });
    }
    return context.json(
      DispatchSummarySchema.parse(
        await operations.dispatchSummary(date, context.get('scope')?.operatingSiteId ?? null),
      ),
    );
  });

  app.get('/api/v1/orders/duplicates', async (context) => {
    if (!context.get('session').permissions.includes('orders.read')) return forbidden(context);
    const operations = requireOperations();
    const groups = operations.findDuplicateOrders
      ? await operations.findDuplicateOrders(context.get('scope')?.operatingSiteId ?? null)
      : [];
    return context.json(DuplicateOrdersResponseSchema.parse({ groups }));
  });

  /*
   * El informe de pedidos del período en columnas largas (ORDERS_PERIOD_REPORT_PLAN.md): un Excel
   * con las hojas "Pedidos" y "Reparto". Antes de `/orders/:id`, que si no se lo tragaría.
   */
  app.get('/api/v1/orders/period-report', async (context) => {
    if (!context.get('session').permissions.includes('orders.read')) return forbidden(context);
    const cycle = CycleIdParamSchema.safeParse({ cycleId: context.req.query('cycleId') });
    if (!cycle.success) return badRequest(context, 'Elegí un período.');
    const zone = context.req.query('zone')?.trim() || undefined;
    const runId = context.req.query('reparto')?.trim() || undefined;
    const report = await requireOperations().periodOrdersReport(
      scoped(context, { cycleId: cycle.data.cycleId, runId, zone }),
    );
    const alias = (report.cycleAlias ?? 'periodo').replace(/[^a-z0-9]+/gi, '-').toLowerCase();
    context.header('cache-control', 'private, no-store');
    context.header('content-disposition', `attachment; filename="pedidos-${alias}.xlsx"`);
    context.header(
      'content-type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );
    /*
     * Las planillas de cocina, Conciliado y Producción (la de lunes a viernes, 2026-12-18), en el
     * mismo libro, con el stock de otras semanas aparte. Con lo que
     * hay ahora, como "Consolidado al momento" de Cocina, pero sin congelar ni anotar una planilla
     * enviada: esto es un informe, no un envío. Sólo con permiso de ver producción, y sólo sin
     * recorte de zona o reparto (la planilla de cocina es del período entero).
     */
    const extraSheets =
      context.get('session').permissions.includes('production.read') && !zone && !runId
        ? kitchenSheets({
            ...KitchenSummaryResponseSchema.parse(
              contractValue(
                await requireOperations().kitchenSummary(
                  cycle.data.cycleId,
                  context.get('scope')?.operatingSiteId ?? null,
                ),
              ),
            ),
            actuals: [],
            delta: null,
            previousStock: await requireOperations().previousStock(
              cycle.data.cycleId,
              context.get('scope')?.operatingSiteId ?? null,
            ),
            subtitle: 'Consolidado al momento',
          })
        : [];
    return context.body(
      buildPeriodReportExcel(buildPeriodReport(report.orders), {
        cycleAlias: report.cycleAlias,
        extraSheets,
      }),
    );
  });

  app.get('/api/v1/orders/export', async (context) => {
    if (!context.get('session').permissions.includes('orders.read')) return forbidden(context);
    const query = OrderListQuerySchema.safeParse(context.req.query());
    if (!query.success)
      return badRequest(context, 'Los filtros de exportación no son válidos.', query.error.issues);
    const format = context.req.query('format') === 'xlsx' ? 'xlsx' : 'csv';
    // Tapar apellidos es una decisión de quien exporta, no un permiso: la planilla se reenvía y el
    // nombre de pila alcanza para saber de quién es cada vianda.
    const masked = context.req.query('maskSurnames') === '1';
    const filters: Omit<OrderListQuery, 'cursor' | 'limit'> = {
      ...(query.data.customerId ? { customerId: query.data.customerId } : {}),
      ...(query.data.cycleId ? { cycleId: query.data.cycleId } : {}),
      ...(query.data.from ? { from: query.data.from } : {}),
      ...(query.data.search ? { search: query.data.search } : {}),
      ...(query.data.status ? { status: query.data.status } : {}),
      ...(query.data.to ? { to: query.data.to } : {}),
      ...(query.data.zone ? { zone: query.data.zone } : {}),
    };
    const exported = await requireOperations().exportOrders(
      scoped(context, filters),
      operationsContext(context),
      format,
    );
    const rows = masked
      ? exported.rows.map((row) => ({
          ...row,
          customerDisplayName: maskSurname(row.customerDisplayName),
        }))
      : exported.rows;

    context.header('cache-control', 'private, no-store');
    if (format === 'xlsx') {
      context.header('content-disposition', 'attachment; filename="verdeo-pedidos.xlsx"');
      context.header(
        'content-type',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      );
      return context.body(buildOrdersExcel(rows, { cycleAlias: exported.cycleAlias }));
    }
    context.header('content-disposition', 'attachment; filename="verdeo-pedidos.csv"');
    context.header('content-type', 'text/csv; charset=utf-8');
    return context.body(buildOrdersCsv(rows));
  });

  app.post('/api/v1/orders', async (context) => {
    if (!context.get('session').permissions.includes('orders.create')) return forbidden(context);
    const input = OrderCreateRequestSchema.safeParse(await context.req.json().catch(() => null));
    if (!input.success) {
      const code: ApiErrorCode = 'BAD_REQUEST';
      return context.json(
        {
          error: {
            code,
            details: input.error.issues,
            message: 'Revisá los datos del pedido.',
            requestId: context.get('requestId'),
          },
        },
        statusForCode(code),
      );
    }
    // Crear ya confirmado pide el mismo permiso que confirmar después.
    const { confirm, ...data } = input.data;
    if (confirm && !context.get('session').permissions.includes('orders.confirm'))
      return forbidden(context);
    const order = await requireOperations().createOrder(
      scoped(context, { ...data, ...(confirm ? { initialStatus: 'CONFIRMED' as const } : {}) }),
      operationsContext(context),
    );
    return context.json(OrderSchema.parse(contractValue(order)), 201);
  });

  /*
   * Pegar el mensaje del cliente y que la IA proponga el pedido.
   *
   * Sólo propone: la pantalla completa el formulario y la persona lo revisa antes de guardar.
   * Pide `orders.create` y no `ai.use`, porque es parte de cargar un pedido y está encendido para
   * todo el que carga. El teléfono se saca del texto con reglas, no con la IA: es un dato que se
   * puede leer sin adivinar.
   */
  app.post('/api/v1/orders/extract', async (context) => {
    if (!context.get('session').permissions.includes('orders.create')) return forbidden(context);
    const input = OrderExtractRequestSchema.safeParse(await context.req.json().catch(() => null));
    if (!input.success)
      return badRequest(context, 'Pegá el mensaje del cliente.', input.error.issues);
    const menu = input.data.menu
      .map((family) => `${family.familyName} (${family.sizes.join(', ')})`)
      .join('; ');
    const result = await requireAiTasks().runTask(
      'extract_order',
      { mensaje: input.data.text, menu },
      aiEngineContext(context),
    );
    const candidate = result.output as {
      confidence: number;
      dishes: string[];
      familyName: string | null;
      quantityUnits: number | null;
      sizeName: string | null;
    };
    const phoneMatch = input.data.text.match(/\+?\d[\d\s().-]{8,}\d/);
    const phoneKey = phoneMatch ? argentinePhoneKey(phoneMatch[0]) : null;
    return context.json(
      OrderExtractResponseSchema.parse({
        candidate: {
          confidence: candidate.confidence,
          dishes: candidate.dishes,
          familyName: candidate.familyName,
          quantityUnits: candidate.quantityUnits,
          sizeName: candidate.sizeName,
        },
        phone: phoneKey ? `+549${phoneKey}` : null,
      }),
    );
  });

  app.get('/api/v1/orders/:id', async (context) => {
    if (!context.get('session').permissions.includes('orders.read')) return forbidden(context);
    const params = IdParamSchema.safeParse(context.req.param());
    if (!params.success) return badRequest(context, 'El pedido indicado no es válido.');
    return context.json(
      OrderSchema.parse(contractValue(await requireOperations().getOrder(params.data.id))),
    );
  });

  /**
   * Tildar un pedido como cobrado, o destildarlo.
   *
   * Reemplaza a la sección Pagos, que en producción nunca registró un movimiento: lo que la
   * operación necesita saber de un pedido es si está cobrado, no llevarle una contabilidad de tres
   * estados. Queda auditado con quién lo tildó — es una afirmación sobre plata.
   */
  /*
   * "Por cobrar": lo impago de los períodos cerrados, por cliente. Lo ve quien ve los cobros.
   * Con `customerId`, sólo lo de ese cliente (para su ficha). Con `stage=upcoming`, lo sin cobrar
   * que todavía no es deuda: el período en curso.
   */
  app.get('/api/v1/receivables', async (context) => {
    if (!context.get('session').permissions.includes('payments.read')) return forbidden(context);
    const customerId = context.req.query('customerId');
    const parsed = customerId ? IdParamSchema.safeParse({ id: customerId }) : null;
    if (parsed && !parsed.success) return badRequest(context, 'Revisá el cliente.');
    const receivables = await requireOperations().listReceivables({
      ...(parsed?.success ? { customerId: parsed.data.id } : {}),
      operatingSiteId: context.get('scope')?.operatingSiteId ?? null,
      ...(context.req.query('stage') === 'upcoming' ? { stage: 'upcoming' as const } : {}),
    });
    context.header('cache-control', 'private, no-store');
    return context.json(ReceivablesResponseSchema.parse(contractValue(receivables)));
  });

  // La lista en Excel, con las columnas que elige quien exporta. La ciudad, la de arriba.
  app.get('/api/v1/receivables/export/columns', (context) => {
    if (!context.get('session').permissions.includes('payments.read')) return forbidden(context);
    return context.json({
      defaults: DEFAULT_RECEIVABLES_EXPORT_COLUMNS,
      items: RECEIVABLES_EXPORT_CATALOG,
    });
  });

  app.get('/api/v1/receivables/export', async (context) => {
    if (!context.get('session').permissions.includes('payments.read')) return forbidden(context);
    const query = ReceivablesExportQuerySchema.safeParse(context.req.query());
    if (!query.success)
      return badRequest(context, 'Los filtros de exportación no son válidos.', query.error.issues);
    const list = (await requireOperations().listReceivables({
      operatingSiteId: context.get('scope')?.operatingSiteId ?? null,
      ...(query.data.stage === 'upcoming' ? { stage: 'upcoming' as const } : {}),
    })) as { items: ExportReceivable[] };
    context.header('cache-control', 'private, no-store');
    context.header('content-disposition', 'attachment; filename="verdeo-por-cobrar.xlsx"');
    context.header(
      'content-type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );
    return context.body(
      buildReceivablesExcel(
        receivableExportRows(list.items, query.data),
        query.data.columns?.split(',') ?? DEFAULT_RECEIVABLES_EXPORT_COLUMNS,
      ),
    );
  });

  /*
   * Dar de baja deudas sin tocar los pedidos (NO_COBRADOS_PLAN.md §3.2): lo hace quien puede cobrar.
   * Con `preview`, cuenta y no guarda. En la ciudad elegida arriba (todas, en la vista global).
   */
  app.post('/api/v1/receivables/write-offs', async (context) => {
    const session = context.get('session');
    if (!session.permissions.includes('orders.edit')) return forbidden(context);
    const input = ReceivableWriteoffRequestSchema.safeParse(
      await context.req.json().catch(() => null),
    );
    if (!input.success)
      return badRequest(context, 'Revisá qué querés dar de baja.', input.error.issues);
    const operations = requireOperations();
    if (!operations.writeOffReceivables) return badRequest(context, 'No disponible.');
    const result = await operations.writeOffReceivables(
      { ...input.data, operatingSiteId: context.get('scope')?.operatingSiteId ?? null },
      { ...operationsContext(context), actorUserId: session.userId },
    );
    return context.json(ReceivableWriteoffResultSchema.parse(result));
  });

  app.get('/api/v1/receivables/write-offs', async (context) => {
    if (!context.get('session').permissions.includes('payments.read')) return forbidden(context);
    const operations = requireOperations();
    const list = operations.listReceivableWriteoffs
      ? await operations.listReceivableWriteoffs({
          operatingSiteId: context.get('scope')?.operatingSiteId ?? null,
        })
      : { items: [] };
    context.header('cache-control', 'private, no-store');
    return context.json(ReceivableWriteoffListSchema.parse(contractValue(list)));
  });

  // Volver a Por cobrar una deuda dada de baja.
  app.delete('/api/v1/receivables/write-offs/:id', async (context) => {
    const session = context.get('session');
    if (!session.permissions.includes('orders.edit')) return forbidden(context);
    const params = IdParamSchema.safeParse({ id: context.req.param('id') });
    if (!params.success) return badRequest(context, 'Revisá el pedido.');
    const operations = requireOperations();
    if (!operations.restoreReceivable) return badRequest(context, 'No disponible.');
    await operations.restoreReceivable(params.data.id, {
      ...operationsContext(context),
      actorUserId: session.userId,
    });
    return context.body(null, 204);
  });

  // Los motivos de baja: los lee quien ve los cobros; ?all=true, también los desactivados.
  app.get('/api/v1/receivables/reasons', async (context) => {
    if (!context.get('session').permissions.includes('payments.read')) return forbidden(context);
    const operations = requireOperations();
    const list = operations.listReceivableWriteoffReasons
      ? await operations.listReceivableWriteoffReasons({ all: context.req.query('all') === 'true' })
      : { items: [] };
    return context.json(ReceivableWriteoffReasonListSchema.parse(list));
  });

  // Crearlos, renombrarlos y desactivarlos: Panel de control.
  for (const [method, path] of [
    ['post', '/api/v1/receivables/reasons'],
    ['put', '/api/v1/receivables/reasons/:id'],
  ] as const) {
    app[method](path, async (context) => {
      const session = context.get('session');
      if (!session.permissions.includes('settings.access')) return forbidden(context);
      const id = method === 'put' ? IdParamSchema.safeParse({ id: context.req.param('id') }) : null;
      const input = ReceivableWriteoffReasonRequestSchema.safeParse(
        await context.req.json().catch(() => null),
      );
      if ((id && !id.success) || !input.success) return badRequest(context, 'Revisá el motivo.');
      const operations = requireOperations();
      if (!operations.saveReceivableWriteoffReason) return badRequest(context, 'No disponible.');
      const saved = await operations.saveReceivableWriteoffReason(
        id?.success ? id.data.id : null,
        input.data,
        { ...operationsContext(context), actorUserId: session.userId },
      );
      return context.json(ReceivableWriteoffReasonSchema.parse(saved));
    });
  }

  // Panel de control → Cobros: los parámetros de una ciudad (?siteId=, o la elegida arriba).
  app.get('/api/v1/receivables/settings', async (context) => {
    const permissions = context.get('session').permissions;
    if (!permissions.includes('settings.access') && !permissions.includes('payments.read'))
      return forbidden(context);
    const siteId = context.req.query('siteId') ?? context.get('scope')?.operatingSiteId ?? null;
    const parsed = siteId ? IdParamSchema.safeParse({ id: siteId }) : null;
    const operations = requireOperations();
    const settings =
      parsed?.success && operations.receivableSettings
        ? await operations.receivableSettings(parsed.data.id)
        : {
            alertDaysBeforeClose: 2,
            alertIncludesCash: false,
            countFromCycleId: null,
            debtAfterDays: null,
            oldDebtWeeks: 6,
            reminderTemplate: null,
          };
    return context.json(ReceivableSettingsSchema.parse(settings));
  });

  app.put('/api/v1/receivables/settings', async (context) => {
    const session = context.get('session');
    if (!session.permissions.includes('settings.access')) return forbidden(context);
    const input = ReceivableSettingsRequestSchema.safeParse(
      await context.req.json().catch(() => null),
    );
    if (!input.success) return badRequest(context, 'Revisá los parámetros.', input.error.issues);
    const { allSites, ...values } = input.data;
    const siteId = context.req.query('siteId') ?? context.get('scope')?.operatingSiteId ?? null;
    if (!allSites && !siteId)
      return badRequest(context, 'Elegí una ciudad o "Todas las ciudades".');
    const parsed = siteId ? IdParamSchema.safeParse({ id: siteId }) : null;
    if (!allSites && !parsed?.success) return badRequest(context, 'Revisá la ciudad.');
    const operations = requireOperations();
    if (!operations.saveReceivableSettings) return badRequest(context, 'No disponible.');
    await operations.saveReceivableSettings(
      allSites ? 'all' : [parsed?.success ? parsed.data.id : ''],
      values,
      { ...operationsContext(context), actorUserId: session.userId },
    );
    return context.body(null, 204);
  });

  /*
   * Mover un pedido a otra ciudad (cargado en la que no era). Lo hace quien edita pedidos. Con
   * `preview: true` devuelve lo que cambiaría —número, total y día— sin guardar nada.
   */
  app.post('/api/v1/orders/:id/site', async (context) => {
    if (!context.get('session').permissions.includes('orders.edit')) return forbidden(context);
    const params = IdParamSchema.safeParse({ id: context.req.param('id') });
    const input = OrderMoveSiteRequestSchema.safeParse(await context.req.json().catch(() => null));
    if (!params.success || !input.success) return badRequest(context, 'Revisá la ciudad elegida.');
    const { preview, ...move } = input.data;
    const result = await requireOperations().moveOrderToSite(
      params.data.id,
      move,
      operationsContext(context),
      preview ?? false,
    );
    return context.json(OrderMoveSiteResponseSchema.parse(contractValue(result)));
  });

  /*
   * Mover un pedido al período anterior (2026-11-23), sólo uno atrás y sólo si está abierto. Lo
   * hace quien edita pedidos. Con `preview: true` devuelve lo que cambiaría sin guardar nada.
   */
  app.post('/api/v1/orders/:id/previous-period', async (context) => {
    if (!context.get('session').permissions.includes('orders.edit')) return forbidden(context);
    const params = IdParamSchema.safeParse({ id: context.req.param('id') });
    const input = OrderMovePeriodRequestSchema.safeParse(
      await context.req.json().catch(() => ({})),
    );
    if (!params.success || !input.success) return badRequest(context, 'Revisá el pedido.');
    const result = await requireOperations().moveOrderToPreviousPeriod(
      params.data.id,
      operationsContext(context),
      input.data.preview ?? false,
    );
    return context.json(OrderMovePeriodResponseSchema.parse(contractValue(result)));
  });

  /*
   * Mover un pedido a otro período, el que se elija (2026-11-30). Mismas reglas que el anterior:
   * `orders.edit`, sólo a un período abierto, y con `preview: true` no guarda nada.
   */
  app.post('/api/v1/orders/:id/period', async (context) => {
    if (!context.get('session').permissions.includes('orders.edit')) return forbidden(context);
    const params = IdParamSchema.safeParse({ id: context.req.param('id') });
    const input = OrderMoveToPeriodRequestSchema.safeParse(
      await context.req.json().catch(() => ({})),
    );
    if (!params.success || !input.success) return badRequest(context, 'Elegí el período.');
    const operations = requireOperations();
    if (!operations.moveOrderToPeriod) throw new Error('Moving orders is not configured');
    const result = await operations.moveOrderToPeriod(
      params.data.id,
      input.data.cycleId,
      operationsContext(context),
      input.data.preview ?? false,
    );
    return context.json(OrderMovePeriodResponseSchema.parse(contractValue(result)));
  });

  app.post('/api/v1/orders/:id/paid', async (context) => {
    const session = context.get('session');
    if (!session.permissions.includes('orders.edit')) return forbidden(context);
    const params = IdParamSchema.safeParse({ id: context.req.param('id') });
    const input = OrderPaidRequestSchema.safeParse(await context.req.json().catch(() => null));
    if (!params.success || !input.success) return badRequest(context, 'Revisá el pedido.');

    const order = await requireOperations().setOrderPaid(
      params.data.id,
      input.data.paid,
      { ...operationsContext(context), actorUserId: session.userId },
      input.data.part,
    );
    return context.json(OrderSchema.parse(contractValue(order)));
  });

  /*
   * Tags personalizables (TAGS_Y_STOCK_CON_NOMBRE_PLAN.md, 2026-11-28). La lista la lee quien ve
   * pedidos o clientes; crearlos y editarlos es del Panel de control; ponerlos, de quien edita el
   * cliente o el pedido.
   */
  app.get('/api/v1/tags', async (context) => {
    const permissions = context.get('session').permissions;
    if (!permissions.includes('orders.read') && !permissions.includes('customers.read'))
      return forbidden(context);
    const operations = requireOperations();
    if (!operations.listTags) return context.json({ items: [] });
    return context.json(
      TagListResponseSchema.parse(contractValue({ items: await operations.listTags() })),
    );
  });

  app.post('/api/v1/tags', async (context) => {
    if (!context.get('session').permissions.includes('settings.access')) return forbidden(context);
    const input = TagCreateRequestSchema.safeParse(await context.req.json().catch(() => null));
    if (!input.success) return badRequest(context, 'Revisá el tag.', input.error.issues);
    const operations = requireOperations();
    if (!operations.saveTag) return forbidden(context);
    const tag = await operations.saveTag(null, input.data, operationsContext(context));
    return context.json(TagSchema.parse(contractValue(tag)), 201);
  });

  app.patch('/api/v1/tags/:id', async (context) => {
    if (!context.get('session').permissions.includes('settings.access')) return forbidden(context);
    const params = IdParamSchema.safeParse(context.req.param());
    const input = TagUpdateRequestSchema.safeParse(await context.req.json().catch(() => null));
    if (!params.success || !input.success)
      return badRequest(context, 'Revisá el tag.', input.success ? undefined : input.error.issues);
    const operations = requireOperations();
    if (!operations.saveTag) return forbidden(context);
    const tag = await operations.saveTag(params.data.id, input.data, operationsContext(context));
    return context.json(TagSchema.parse(contractValue(tag)));
  });

  app.put('/api/v1/customers/:id/tags', async (context) => {
    if (!context.get('session').permissions.includes('customers.edit')) return forbidden(context);
    const params = IdParamSchema.safeParse(context.req.param());
    const input = SetTagsRequestSchema.safeParse(await context.req.json().catch(() => null));
    if (!params.success || !input.success) return badRequest(context, 'Revisá los tags.');
    const operations = requireOperations();
    if (!operations.setTags) return forbidden(context);
    const tags = await operations.setTags(
      { customerId: params.data.id },
      input.data.tagIds,
      operationsContext(context),
    );
    return context.json(SetTagsResponseSchema.parse(contractValue({ tags })));
  });

  // Una vianda del stock: con o sin etiqueta con el nombre de quien la compra (2026-11-28).
  app.patch('/api/v1/orders/:id/items/:itemId/name-label', async (context) => {
    if (!context.get('session').permissions.includes('orders.edit')) return forbidden(context);
    const params = z.object({ id: z.uuid(), itemId: z.uuid() }).safeParse(context.req.param());
    const input = OrderItemNameLabelRequestSchema.safeParse(
      await context.req.json().catch(() => null),
    );
    if (!params.success || !input.success) return badRequest(context, 'Revisá el ítem.');
    const operations = requireOperations();
    if (!operations.setItemNameLabel) return forbidden(context);
    return context.json(
      await operations.setItemNameLabel(
        params.data.id,
        params.data.itemId,
        input.data.nameLabel,
        operationsContext(context),
      ),
    );
  });

  app.put('/api/v1/orders/:id/tags', async (context) => {
    if (!context.get('session').permissions.includes('orders.edit')) return forbidden(context);
    const params = IdParamSchema.safeParse(context.req.param());
    const input = SetTagsRequestSchema.safeParse(await context.req.json().catch(() => null));
    if (!params.success || !input.success) return badRequest(context, 'Revisá los tags.');
    const operations = requireOperations();
    if (!operations.setTags) return forbidden(context);
    const tags = await operations.setTags(
      { orderId: params.data.id },
      input.data.tagIds,
      operationsContext(context),
    );
    return context.json(SetTagsResponseSchema.parse(contractValue({ tags })));
  });

  /** "NUEVO" desde la lista, sin confirmación: el cliente en el período de este pedido. */
  app.post('/api/v1/orders/:id/new', async (context) => {
    const session = context.get('session');
    if (!session.permissions.includes('orders.edit')) return forbidden(context);
    const params = IdParamSchema.safeParse({ id: context.req.param('id') });
    const input = OrderNewRequestSchema.safeParse(await context.req.json().catch(() => null));
    if (!params.success || !input.success) return badRequest(context, 'Revisá el pedido.');

    const result = await requireOperations().setOrderNew(
      params.data.id,
      input.data.isNew,
      operationsContext(context),
    );
    return context.json(OrderNewResponseSchema.parse(result));
  });

  app.patch('/api/v1/orders/:id', async (context) => {
    const session = context.get('session');
    if (!session.permissions.includes('orders.edit')) return forbidden(context);
    const params = IdParamSchema.safeParse(context.req.param());
    const input = OrderUpdateRequestSchema.safeParse(await context.req.json().catch(() => null));
    if (!params.success || !input.success)
      return badRequest(
        context,
        'Revisá los cambios del pedido.',
        input.success ? undefined : input.error.issues,
      );
    const order = await requireOperations().updateOrder(
      params.data.id,
      input.data,
      session.permissions.includes('orders.override_cycle_lock'),
      operationsContext(context),
    );
    return context.json(OrderSchema.parse(contractValue(order)));
  });

  /**
   * Borrar un pedido definitivamente. No es cancelar.
   *
   * Cancelar deja el pedido a la vista con su estado y su motivo, que es lo correcto para una
   * venta que existió y no se concretó. Esto es para lo que nunca fue una venta —las pruebas que
   * quedaron de antes de abrir— y saca la fila.
   *
   * `orders.delete` no viene con ningún rol: se concede a mano. Y pide un motivo, porque cuando
   * la fila ya no está, el evento de auditoría es lo único que explica qué pasó.
   */
  /*
   * Ubicar la dirección de un pedido desde su detalle. Devuelve lo necesario para resolverlo a
   * mano si no se pudo sola: los candidatos y los ids del domicilio y la solicitud, que son los
   * de la confirmación que ya usa la ficha del cliente.
   */
  app.post('/api/v1/orders/:id/locate', async (context) => {
    if (!context.get('session').permissions.includes('orders.edit')) return forbidden(context);
    const params = IdParamSchema.safeParse(context.req.param());
    if (!params.success) return badRequest(context, 'El pedido no es válido.');
    /*
     * Sin cuerpo, ubica con lo que tiene. Con cuerpo, busca de nuevo con una dirección corregida
     * o con una ubicación pegada: un enlace de Maps o coordenadas ("-34.58, -58.41").
     */
    const body = (await context.req.json().catch(() => null)) as {
      geographicZoneId?: unknown;
    } | null;
    const retry = parseLocateRetry(body);
    if ('error' in retry) return badRequest(context, retry.error);
    const { address, locationUrl } = retry;
    // La zona elegida en la misma ventana, cuando la dirección no alcanzó para deducirla.
    const zone = z.uuid().safeParse(body?.geographicZoneId);
    const geographicZoneId = zone.success ? zone.data : undefined;
    const operations = requireOperations();
    const result =
      address || locationUrl || geographicZoneId
        ? await operations.locateOrderAddress(
            params.data.id,
            LOCATE_RULES,
            operationsContext(context),
            { address: address || undefined, geographicZoneId, locationUrl },
          )
        : await operations.locateOrderAddress(
            params.data.id,
            LOCATE_RULES,
            operationsContext(context),
          );
    return context.json(result);
  });

  /*
   * Borrar varios pedidos de una vez (2026-11-17): los tildados en la lista, con un solo motivo.
   * Mismo permiso que borrar uno, y todo o nada.
   */
  app.post('/api/v1/orders/bulk-delete', async (context) => {
    if (!context.get('session').permissions.includes('orders.delete')) return forbidden(context);
    const input = OrderBulkDeleteRequestSchema.safeParse(
      await context.req.json().catch(() => null),
    );
    if (!input.success)
      return badRequest(context, 'Revisá los pedidos elegidos.', input.error.issues);
    const deleted = await requireOperations().deleteOrders(
      input.data.orderIds,
      input.data.reason ?? '',
      operationsContext(context),
    );
    return context.json(OrderBulkDeleteResponseSchema.parse(contractValue(deleted)));
  });

  app.delete('/api/v1/orders/:id', async (context) => {
    if (!context.get('session').permissions.includes('orders.delete')) return forbidden(context);
    const params = IdParamSchema.safeParse(context.req.param());
    if (!params.success) return badRequest(context, 'Revisá el pedido.');
    const input = OrderDeleteRequestSchema.safeParse(await context.req.json().catch(() => ({})));
    if (!input.success) return badRequest(context, 'Revisá el motivo.', input.error.issues);

    const deleted = await requireOperations().deleteOrder(
      params.data.id,
      input.data.reason ?? '',
      operationsContext(context),
    );
    return context.json(OrderDeleteResponseSchema.parse(contractValue(deleted)));
  });
  app.get('/api/v1/orders/:id/history', async (context) => {
    if (!context.get('session').permissions.includes('orders.read')) return forbidden(context);
    const params = IdParamSchema.safeParse(context.req.param());
    if (!params.success) return badRequest(context, 'El pedido indicado no es válido.');
    const items = await requireOperations().orderHistory(params.data.id);
    return context.json(OrderStatusHistoryResponseSchema.parse({ items: contractValue(items) }));
  });

  app.get('/api/v1/orders/:id/revisions', async (context) => {
    if (!context.get('session').permissions.includes('orders.read')) return forbidden(context);
    const params = IdParamSchema.safeParse(context.req.param());
    if (!params.success) return badRequest(context, 'El pedido indicado no es válido.');
    const items = await requireOperations().orderRevisionHistory(params.data.id);
    return context.json(OrderRevisionListResponseSchema.parse({ items: contractValue(items) }));
  });

  // Si el pedido ya salió en una planilla de cocina, y si pasó al stock (2026-10-28).
  app.get('/api/v1/orders/:id/kitchen-status', async (context) => {
    if (!context.get('session').permissions.includes('orders.read')) return forbidden(context);
    const params = IdParamSchema.safeParse(context.req.param());
    if (!params.success) return badRequest(context, 'El pedido indicado no es válido.');
    const status = await requireOperations().orderKitchenStatus(params.data.id);
    return context.json(OrderKitchenStatusResponseSchema.parse(contractValue(status)));
  });

  // Pasar al stock un pedido ya cancelado que se había cocinado (2026-10-28).
  app.post('/api/v1/orders/:id/to-stock', async (context) => {
    if (!context.get('session').permissions.includes('orders.cancel')) return forbidden(context);
    const params = IdParamSchema.safeParse(context.req.param());
    if (!params.success) return badRequest(context, 'El pedido indicado no es válido.');
    await requireOperations().cancelledOrderToStockLater(
      params.data.id,
      operationsContext(context),
    );
    return context.body(null, 204);
  });

  app.post('/api/v1/orders/:id/status', async (context) => {
    const session = context.get('session');
    const params = IdParamSchema.safeParse(context.req.param());
    const input = OrderTransitionRequestSchema.safeParse(
      await context.req.json().catch(() => null),
    );
    if (!params.success || !input.success) {
      const code: ApiErrorCode = 'BAD_REQUEST';
      return context.json(
        {
          error: {
            code,
            message: 'La transición solicitada no es válida.',
            requestId: context.get('requestId'),
          },
        },
        statusForCode(code),
      );
    }
    const permission =
      input.data.status === 'CONFIRMED'
        ? input.data.confirmedReversal
          ? 'orders.revert_status'
          : 'orders.confirm'
        : input.data.status === 'CANCELLED'
          ? 'orders.cancel'
          : input.data.confirmedReversal
            ? 'orders.revert_status'
            : 'orders.edit';
    if (!session.permissions.includes(permission)) return forbidden(context);

    const order = await requireOperations().transitionOrder(
      params.data.id,
      input.data.status,
      input.data.reason,
      input.data.confirmedReversal,
      session.permissions.includes('orders.override_cycle_lock'),
      operationsContext(context),
      {
        notes: input.data.cancellationNotes,
        reasonId: input.data.cancellationReasonId,
        toStock: input.data.toStock,
      },
    );
    return context.json(OrderSchema.parse(contractValue(order)));
  });

  /** `?reparto=<id>`: la cocina y las etiquetas de una sola salida (DELIVERY_RUNS_PLAN.md, fase 3). */
  const runFromQuery = (context: Context<{ Variables: AppVariables }>) => {
    const parsed = z.uuid().safeParse(context.req.query('reparto'));
    return parsed.success ? parsed.data : undefined;
  };

  app.get('/api/v1/production/:cycleId', async (context) => {
    if (!context.get('session').permissions.includes('production.read')) return forbidden(context);
    const params = CycleIdParamSchema.safeParse(context.req.param());
    if (!params.success) {
      const code: ApiErrorCode = 'BAD_REQUEST';
      return context.json(
        {
          error: {
            code,
            message: 'El ciclo indicado no es válido.',
            requestId: context.get('requestId'),
          },
        },
        statusForCode(code),
      );
    }
    const reparto = runFromQuery(context);
    const summary = reparto
      ? await requireOperations().kitchenSummary(
          params.data.cycleId,
          context.get('scope')?.operatingSiteId ?? null,
          reparto,
        )
      : await requireOperations().kitchenSummary(
          params.data.cycleId,
          context.get('scope')?.operatingSiteId ?? null,
        );
    return context.json(KitchenSummaryResponseSchema.parse(contractValue(summary)));
  });

  app.get('/api/v1/production/:cycleId/actuals', async (context) => {
    if (!context.get('session').permissions.includes('production.read')) return forbidden(context);
    const params = CycleIdParamSchema.safeParse(context.req.param());
    if (!params.success) return badRequest(context, 'El ciclo indicado no es válido.');
    const items = await requireOperations().listProductionActuals(params.data.cycleId);
    return context.json(ProductionActualListResponseSchema.parse({ items: contractValue(items) }));
  });

  app.post('/api/v1/production/:cycleId/actuals', async (context) => {
    if (!context.get('session').permissions.includes('production.report'))
      return forbidden(context);
    const params = CycleIdParamSchema.safeParse(context.req.param());
    const input = ProductionReportRequestSchema.safeParse(
      await context.req.json().catch(() => null),
    );
    if (!params.success || !input.success)
      return badRequest(
        context,
        'Revisá las cantidades informadas.',
        input.success ? undefined : input.error.issues,
      );
    const items = await requireOperations().reportProduction(
      params.data.cycleId,
      input.data.entries,
      operationsContext(context),
    );
    return context.json(ProductionActualListResponseSchema.parse({ items: contractValue(items) }));
  });

  // El stock para la venta del período (STOCK_PLAN.md): lo carga quien informa la producción.
  app.get('/api/v1/production/:cycleId/stock', async (context) => {
    if (!context.get('session').permissions.includes('production.read')) return forbidden(context);
    const params = CycleIdParamSchema.safeParse(context.req.param());
    if (!params.success) return badRequest(context, 'El ciclo indicado no es válido.');
    // El de la ciudad elegida arriba; con "Todas las ciudades", la suma (STOCK_POR_CIUDAD_PLAN.md).
    const items = await requireOperations().listProductionStock(
      params.data.cycleId,
      context.get('scope')?.operatingSiteId ?? null,
    );
    return context.json(ProductionStockListResponseSchema.parse({ items: contractValue(items) }));
  });

  app.put('/api/v1/production/:cycleId/stock', async (context) => {
    if (!context.get('session').permissions.includes('production.report'))
      return forbidden(context);
    const params = CycleIdParamSchema.safeParse(context.req.param());
    const input = ProductionStockRequestSchema.safeParse(
      await context.req.json().catch(() => null),
    );
    if (!params.success || !input.success)
      return badRequest(
        context,
        'Revisá las cantidades del stock.',
        input.success ? undefined : input.error.issues,
      );
    const siteId = context.get('scope')?.operatingSiteId ?? null;
    if (!siteId) return badRequest(context, 'Elegí una ciudad arriba para cargar su stock.');
    await requireOperations().setProductionStock(
      params.data.cycleId,
      siteId,
      input.data.entries,
      operationsContext(context),
    );
    const items = await requireOperations().listProductionStock(params.data.cycleId, siteId);
    return context.json(ProductionStockListResponseSchema.parse({ items: contractValue(items) }));
  });

  /*
   * El sobrante de períodos anteriores a la venta en éste (FIXES_2026_10_22_PLAN.md, A). Lo ve quien
   * ve producción y lo corrige quien carga el stock.
   */
  /*
   * Etiquetas 2.0: las ya impresas del período, para avisar antes de imprimir dos veces la misma, y
   * anotar una tanda impresa. Las ve y las anota quien ve producción (imprimir etiquetas es de cocina).
   */
  app.get('/api/v1/production/:cycleId/printed-labels', async (context) => {
    if (!context.get('session').permissions.includes('production.read')) return forbidden(context);
    const params = CycleIdParamSchema.safeParse(context.req.param());
    if (!params.success) return badRequest(context, 'El ciclo indicado no es válido.');
    const items = await requireOperations().listPrintedLabels(params.data.cycleId);
    return context.json(PrintedLabelsResponseSchema.parse({ items: contractValue(items) }));
  });

  app.post('/api/v1/production/:cycleId/printed-labels', async (context) => {
    if (!context.get('session').permissions.includes('production.read')) return forbidden(context);
    const params = CycleIdParamSchema.safeParse(context.req.param());
    const input = PrintedLabelsRequestSchema.safeParse(await context.req.json().catch(() => null));
    if (!params.success || !input.success) return badRequest(context, 'Revisá las etiquetas.');
    const result = await requireOperations().recordPrintedLabels(
      params.data.cycleId,
      input.data.labels,
      operationsContext(context),
    );
    return context.json(result);
  });

  /*
   * El stock de períodos anteriores (STOCK_LOTS_PLAN.md). Lo ven quien carga pedidos (para vender
   * del stock) y quien ve producción; `ciudad` elige la ciudad (si no, la de arriba) y
   * `disponibles=1` deja sólo lo que se puede vender.
   */
  app.get('/api/v1/stock-lots', async (context) => {
    const permissions = context.get('session').permissions;
    if (
      !['orders.read', 'orders.create', 'production.read'].some((permission) =>
        permissions.includes(permission),
      )
    )
      return forbidden(context);
    const city = context.req.query('ciudad');
    const siteId = city && z.uuid().safeParse(city).success ? city : null;
    const items = await requireOperations().listStockLots({
      onlyAvailable: context.req.query('disponibles') === '1',
      operatingSiteId: siteId ?? context.get('scope')?.operatingSiteId ?? null,
    });
    return context.json(StockLotListResponseSchema.parse({ items: contractValue(items) }));
  });

  // Cargar a mano un Intuitivo de un período anterior (2026-10-27).
  app.post('/api/v1/stock-lots', async (context) => {
    if (!context.get('session').permissions.includes('production.report'))
      return forbidden(context);
    const input = StockLotCreateRequestSchema.safeParse(await context.req.json().catch(() => null));
    if (!input.success) return badRequest(context, 'Revisá el Intuitivo a cargar.');
    const created = await requireOperations().createIntuitivoLot(
      input.data,
      operationsContext(context),
    );
    return context.json(created, 201);
  });

  app.patch('/api/v1/stock-lots/:id', async (context) => {
    if (!context.get('session').permissions.includes('production.report'))
      return forbidden(context);
    const params = IdParamSchema.safeParse({ id: context.req.param('id') });
    const input = StockLotUpdateRequestSchema.safeParse(await context.req.json().catch(() => null));
    if (!params.success || !input.success) return badRequest(context, 'Revisá el stock.');
    await requireOperations().updateStockLot(
      params.data.id,
      input.data,
      operationsContext(context),
    );
    return context.body(null, 204);
  });

  app.get('/api/v1/production/:cycleId/snapshots', async (context) => {
    if (!context.get('session').permissions.includes('production.read')) return forbidden(context);
    const params = CycleIdParamSchema.safeParse(context.req.param());
    if (!params.success) return badRequest(context, 'El ciclo indicado no es válido.');
    const items = await requireOperations().listProductionSnapshots(params.data.cycleId);
    return context.json(
      ProductionSnapshotListResponseSchema.parse({ items: contractValue(items) }),
    );
  });

  app.post('/api/v1/production/:cycleId/snapshots', async (context) => {
    if (!context.get('session').permissions.includes('production.generate'))
      return forbidden(context);
    const params = CycleIdParamSchema.safeParse(context.req.param());
    const input = ProductionSnapshotRequestSchema.safeParse(
      await context.req.json().catch(() => null),
    );
    if (!params.success || !input.success)
      return badRequest(
        context,
        'Indicá si el snapshot es parcial o final.',
        input.success ? undefined : input.error.issues,
      );
    const snapshot = await requireOperations().generateProductionSnapshot(
      params.data.cycleId,
      input.data.kind,
      context.get('scope')?.operatingSiteId ?? null,
      operationsContext(context),
    );
    return context.json(ProductionSnapshotSchema.parse(contractValue(snapshot)), 201);
  });

  // "PDF" is the print-ready HTML page; the browser's own print dialog is the PDF adapter here
  // rather than a rendering library in the function bundle (see production-export.ts).
  app.get('/api/v1/production/:cycleId/snapshots/export', async (context) => {
    if (!context.get('session').permissions.includes('production.read')) return forbidden(context);
    const params = CycleIdParamSchema.safeParse(context.req.param());
    if (!params.success) return badRequest(context, 'El ciclo indicado no es válido.');
    const kind = context.req.query('kind');
    const format = context.req.query('format');
    if (kind !== 'partial' && kind !== 'final')
      return badRequest(context, 'Indicá kind=partial o kind=final.');
    if (format !== 'xlsx' && format !== 'whatsapp' && format !== 'pdf')
      return badRequest(context, 'El formato debe ser xlsx, whatsapp o pdf.');

    const snapshots = await requireOperations().listProductionSnapshots(params.data.cycleId);
    const parsed = ProductionSnapshotListResponseSchema.parse({ items: contractValue(snapshots) });
    const snapshot = parsed.items.find((item) => item.kind === kind);
    if (!snapshot) {
      const code: ApiErrorCode = 'NOT_FOUND';
      return context.json(
        {
          error: {
            code,
            message: 'Todavía no se generó ese snapshot.',
            requestId: context.get('requestId'),
          },
        },
        statusForCode(code),
      );
    }

    context.header('cache-control', 'private, no-store');
    if (format === 'xlsx') {
      context.header(
        'content-disposition',
        `attachment; filename="${productionSnapshotFilenameBase(snapshot)}.xlsx"`,
      );
      context.header(
        'content-type',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      );
      return context.body(buildProductionExcel(reportFromSnapshot(snapshot)), 200);
    }
    if (format === 'whatsapp') {
      context.header('content-type', 'text/plain; charset=utf-8');
      return context.body(buildProductionWhatsAppText(reportFromSnapshot(snapshot)));
    }
    context.header('content-type', 'text/html; charset=utf-8');
    return context.html(buildProductionPrintHtml(reportFromSnapshot(snapshot)));
  });

  /**
   * El consolidado que está en pantalla, en los mismos tres formatos que un snapshot.
   *
   * Los exports existían sólo para snapshots ya tomados, así que pasarle la producción a cocina
   * obligaba a congelar uno antes — un acto con significado propio (el parcial del martes, el final
   * del miércoles) que no se debería tener que hacer sólo para mandar un mensaje.
   */
  /**
   * Cerrar o reabrir un período.
   *
   * Mismo permiso que publicar una semana: quien decide qué se vende es quien decide cuándo esa
   * semana terminó.
   *
   * Sólo en la ciudad elegida (2026-12-17): las cocinas cierran en momentos distintos, y cerrar una
   * trababa los pedidos de todas. Con "Todas las ciudades", en todas.
   */
  app.post('/api/v1/production/:cycleId/closed', async (context) => {
    if (!context.get('session').permissions.includes('production.generate'))
      return forbidden(context);
    const params = CycleIdParamSchema.safeParse(context.req.param());
    const input = CycleClosedRequestSchema.safeParse(await context.req.json().catch(() => null));
    if (!params.success || !input.success) return badRequest(context, 'Revisá el período.');

    const cycle = await requireOperations().setCycleClosed(
      params.data.cycleId,
      input.data.closed,
      operationsContext(context),
      context.get('scope')?.operatingSiteId ?? null,
    );
    return context.json(CycleClosedResponseSchema.parse(contractValue(cycle)));
  });

  /*
   * El informe del período en Excel: lo vendido, la plata por medio de pago (cobrado y pendiente),
   * quién debe y el stock. Lo ve quien ve producción y cobros.
   */
  app.get('/api/v1/production/:cycleId/report', async (context) => {
    const permissions = context.get('session').permissions;
    if (!permissions.includes('production.read') || !permissions.includes('payments.read'))
      return forbidden(context);
    const params = CycleIdParamSchema.safeParse(context.req.param());
    if (!params.success) return badRequest(context, 'El ciclo indicado no es válido.');
    const report = contractValue(
      await requireOperations().cycleReport(
        params.data.cycleId,
        context.get('scope')?.operatingSiteId ?? null,
      ),
    ) as CycleReport;
    const filename = `informe-${report.cycle.alias.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}`;
    context.header('cache-control', 'private, no-store');
    context.header('content-disposition', `attachment; filename="${filename}.xlsx"`);
    context.header(
      'content-type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );
    return context.body(buildCycleReportExcel(report), 200);
  });

  app.get('/api/v1/production/:cycleId/export', async (context) => {
    if (!context.get('session').permissions.includes('production.read')) return forbidden(context);
    const params = CycleIdParamSchema.safeParse(context.req.param());
    if (!params.success) return badRequest(context, 'El ciclo indicado no es válido.');
    const format = context.req.query('format');
    if (format !== 'xlsx' && format !== 'whatsapp' && format !== 'pdf')
      return badRequest(context, 'El formato debe ser xlsx, whatsapp o pdf.');

    const summary = KitchenSummaryResponseSchema.parse(
      contractValue(
        await requireOperations().kitchenSummary(
          params.data.cycleId,
          context.get('scope')?.operatingSiteId ?? null,
        ),
      ),
    );
    // Sin producción real ni delta: los dos son propios del congelado, no del momento.
    const report = {
      ...summary,
      actuals: [],
      delta: null,
      previousStock: await requireOperations().previousStock(
        params.data.cycleId,
        context.get('scope')?.operatingSiteId ?? null,
      ),
      subtitle: 'Consolidado al momento',
    };
    const filename = `produccion-${summary.cycle.alias.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}`;
    /*
     * Exportar es lo que congela (2026-10-19): ya no hay que acordarse de "tomar el snapshot" del
     * martes o del miércoles. Cada vez que se descarga, se imprime o se copia lo que hay ahora, eso
     * queda guardado como el último consolidado del período. Sólo si la persona puede generarlo;
     * si no, exporta igual.
     */
    if (context.get('session').permissions.includes('production.generate')) {
      await requireOperations().generateProductionSnapshot(
        params.data.cycleId,
        'final',
        context.get('scope')?.operatingSiteId ?? null,
        operationsContext(context),
      );
    }

    /*
     * Cada planilla que sale queda anotada con sus pedidos (2026-10-28): para ver qué cambió desde
     * la última y volver a bajarla tal como se envió. Ver `kitchen_sheets`.
     */
    await requireOperations().recordKitchenSheet(
      params.data.cycleId,
      context.get('scope')?.operatingSiteId ?? null,
      format,
      report,
      operationsContext(context),
    );

    context.header('cache-control', 'private, no-store');
    if (format === 'xlsx') {
      context.header('content-disposition', `attachment; filename="${filename}.xlsx"`);
      context.header(
        'content-type',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      );
      return context.body(buildProductionExcel(report), 200);
    }
    if (format === 'whatsapp') {
      context.header('content-type', 'text/plain; charset=utf-8');
      return context.body(buildProductionWhatsAppText(report));
    }
    context.header('content-type', 'text/html; charset=utf-8');
    return context.html(buildProductionPrintHtml(report));
  });

  // Las planillas de cocina que salieron y qué cambió desde la última (2026-10-28).
  app.get('/api/v1/production/:cycleId/sheets', async (context) => {
    if (!context.get('session').permissions.includes('production.read')) return forbidden(context);
    const params = CycleIdParamSchema.safeParse(context.req.param());
    if (!params.success) return badRequest(context, 'El ciclo indicado no es válido.');
    const sheets = await requireOperations().listKitchenSheets(
      params.data.cycleId,
      context.get('scope')?.operatingSiteId ?? null,
    );
    return context.json(KitchenSheetListResponseSchema.parse(contractValue(sheets)));
  });

  // Volver a bajar una planilla tal como salió: el Excel se arma con lo que se guardó entonces.
  app.get('/api/v1/production/sheets/:id/export', async (context) => {
    if (!context.get('session').permissions.includes('production.read')) return forbidden(context);
    const params = IdParamSchema.safeParse({ id: context.req.param('id') });
    if (!params.success) return badRequest(context, 'La planilla indicada no es válida.');
    const sheet = await requireOperations().kitchenSheetReport(params.data.id);
    const report = sheet.report as unknown as Parameters<typeof buildProductionExcel>[0];
    const stamp = new Date(sheet.createdAt).toISOString().slice(0, 16).replace(/[:T]/g, '-');
    context.header('cache-control', 'private, no-store');
    context.header(
      'content-disposition',
      `attachment; filename="produccion-enviada-${stamp}.xlsx"`,
    );
    context.header(
      'content-type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );
    return context.body(buildProductionExcel(report), 200);
  });

  app.get('/api/v1/production/:cycleId/surplus', async (context) => {
    // Pedidos también lo lee (2026-10-30): "Stock disponible" y "Sale del stock", sólo para mirar.
    const permissions = context.get('session').permissions;
    if (!['production.read', 'orders.read'].some((permission) => permissions.includes(permission)))
      return forbidden(context);
    const params = CycleIdParamSchema.safeParse(context.req.param());
    if (!params.success) return badRequest(context, 'El ciclo indicado no es válido.');
    const report = await requireOperations().surplusReport(
      params.data.cycleId,
      context.get('scope')?.operatingSiteId ?? null,
    );
    return context.json(SurplusReportResponseSchema.parse(contractValue(report)));
  });

  app.post('/api/v1/production/:cycleId/surplus/writeoffs', async (context) => {
    if (!context.get('session').permissions.includes('production.adjust_surplus'))
      return forbidden(context);
    const params = CycleIdParamSchema.safeParse(context.req.param());
    const input = SurplusWriteoffRequestSchema.safeParse(
      await context.req.json().catch(() => null),
    );
    if (!params.success || !input.success)
      return badRequest(
        context,
        'Revisá las bajas informadas.',
        input.success ? undefined : input.error.issues,
      );
    const siteId = context.get('scope')?.operatingSiteId ?? null;
    if (!siteId) return badRequest(context, 'Elegí una ciudad arriba para dar de baja su stock.');
    const items = await requireOperations().writeOffSurplus(
      params.data.cycleId,
      siteId,
      input.data.entries,
      operationsContext(context),
    );
    return context.json(SurplusReportResponseSchema.shape.items.parse(contractValue(items)));
  });

  app.get('/api/v1/surplus/config', async (context) => {
    if (!context.get('session').permissions.includes('production.read')) return forbidden(context);
    const config = await requireOperations().getSurplusConfig();
    return context.json(SurplusConfigSchema.parse(contractValue(config)));
  });

  app.patch('/api/v1/surplus/config', async (context) => {
    if (!context.get('session').permissions.includes('production.adjust_surplus'))
      return forbidden(context);
    const input = SurplusConfigUpdateRequestSchema.safeParse(
      await context.req.json().catch(() => null),
    );
    if (!input.success)
      return badRequest(context, 'El coeficiente debe estar entre 0 y 100.', input.error.issues);
    const config = await requireOperations().setSurplusConfig(
      input.data.coefficientPercent,
      operationsContext(context),
    );
    return context.json(SurplusConfigSchema.parse(contractValue(config)));
  });

  app.get('/api/v1/menu-catalog/settings', async (context) => {
    if (!context.get('session').permissions.includes('production.read')) return forbidden(context);
    const items = await requireOperations().listMenuCatalogSettings();
    return context.json(
      MenuCatalogSettingsListResponseSchema.parse({ items: contractValue(items) }),
    );
  });

  app.patch('/api/v1/menu-catalog/settings/:operatingSiteId', async (context) => {
    if (!context.get('session').permissions.includes('production.generate'))
      return forbidden(context);
    const params = IdParamSchema.safeParse({ id: context.req.param('operatingSiteId') });
    const input = MenuCatalogSettingsUpdateRequestSchema.safeParse(
      await context.req.json().catch(() => null),
    );
    if (!params.success || !input.success)
      return badRequest(
        context,
        'Revisá la configuración del menú.',
        (!params.success ? params.error.issues : undefined) ??
          (!input.success ? input.error.issues : undefined),
      );
    await requireOperations().setMenuCatalogSettings(
      params.data.id,
      input.data,
      operationsContext(context),
    );
    const items = await requireOperations().listMenuCatalogSettings();
    return context.json(
      MenuCatalogSettingsListResponseSchema.parse({ items: contractValue(items) }),
    );
  });

  // --- Kitchen labels: on-demand only, never generated automatically on order confirm --------

  /*
   * Etiquetas de cocina: una por plato, sin cliente (salvo los Intuitivo, si así se configuró).
   * `elab` es la fecha de elaboración que va en el pie; sin ella, la de hoy en la operación.
   */
  app.get('/api/v1/production/:cycleId/kitchen-labels', async (context) => {
    if (!context.get('session').permissions.includes('production.read')) return forbidden(context);
    const params = CycleIdParamSchema.safeParse(context.req.param());
    if (!params.success) return badRequest(context, 'El ciclo indicado no es válido.');
    const items = await requireOperations().cycleKitchenLabels(
      params.data.cycleId,
      context.get('scope')?.operatingSiteId ?? null,
      context.req.query('zone')?.trim() || undefined,
      runFromQuery(context),
      // `tamano=1`: los platos separados por tamaño (Etiquetas 2.0), sea cual sea el ajuste.
      context.req.query('tamano') === '1' ? { showSize: true } : {},
    );
    return context.json(KitchenLabelListResponseSchema.parse({ items }));
  });

  app.get('/api/v1/production/:cycleId/kitchen-labels/export', async (context) => {
    if (!context.get('session').permissions.includes('production.read')) return forbidden(context);
    const params = CycleIdParamSchema.safeParse(context.req.param());
    if (!params.success) return badRequest(context, 'El ciclo indicado no es válido.');
    const elab = z.iso.date().safeParse(context.req.query('elab'));
    // Hoy en la operación (Argentina, UTC-3), no en UTC: de noche el día UTC ya es mañana.
    const today = new Date(Date.now() - 3 * 60 * 60 * 1000).toISOString().slice(0, 10);
    const [items, settings] = await Promise.all([
      requireOperations().cycleKitchenLabels(
        params.data.cycleId,
        context.get('scope')?.operatingSiteId ?? null,
        context.req.query('zone')?.trim() || undefined,
        runFromQuery(context),
      ),
      requireOperations().getLabelSettings(),
    ]);
    context.header('content-type', 'text/html; charset=utf-8');
    return context.html(
      buildKitchenLabelsPrintHtml(
        KitchenLabelListResponseSchema.shape.items.parse(items),
        LabelSettingsSchema.parse(contractValue(settings)),
        elab.success ? elab.data : today,
        options.appOrigin,
      ),
    );
  });

  app.get('/api/v1/production/:cycleId/labels', async (context) => {
    if (!context.get('session').permissions.includes('production.read')) return forbidden(context);
    const params = CycleIdParamSchema.safeParse(context.req.param());
    if (!params.success) return badRequest(context, 'El ciclo indicado no es válido.');
    // `zone` recorta la tanda a una zona de reparto, que es como cocina termina de producir.
    const zone = context.req.query('zone')?.trim();
    const items = await requireOperations().cycleLabels(
      params.data.cycleId,
      context.get('scope')?.operatingSiteId ?? null,
      zone || undefined,
      runFromQuery(context),
    );
    return context.json(LabelListResponseSchema.parse({ items: contractValue(items) }));
  });

  app.get('/api/v1/production/:cycleId/labels/export', async (context) => {
    if (!context.get('session').permissions.includes('production.read')) return forbidden(context);
    const params = CycleIdParamSchema.safeParse(context.req.param());
    if (!params.success) return badRequest(context, 'El ciclo indicado no es válido.');
    const [items, settings] = await Promise.all([
      requireOperations().cycleLabels(
        params.data.cycleId,
        context.get('scope')?.operatingSiteId ?? null,
        context.req.query('zone')?.trim() || undefined,
        runFromQuery(context),
      ),
      requireOperations().getLabelSettings(),
    ]);
    context.header('content-type', 'text/html; charset=utf-8');
    return context.html(
      renderLabelDocument({
        labels: LabelListResponseSchema.shape.items.parse(contractValue(items)),
        productionDate: productionDateFromQuery(context),
        settings: LabelSettingsSchema.parse(contractValue(settings)),
        title: 'Etiquetas de cocina',
      }),
    );
  });

  app.get('/api/v1/orders/:id/labels', async (context) => {
    if (!context.get('session').permissions.includes('orders.read')) return forbidden(context);
    const params = IdParamSchema.safeParse(context.req.param());
    if (!params.success) return badRequest(context, 'El pedido indicado no es válido.');
    const items = await requireOperations().orderLabels(params.data.id);
    return context.json(LabelListResponseSchema.parse({ items: contractValue(items) }));
  });

  app.get('/api/v1/orders/:id/labels/export', async (context) => {
    if (!context.get('session').permissions.includes('orders.read')) return forbidden(context);
    const params = IdParamSchema.safeParse(context.req.param());
    if (!params.success) return badRequest(context, 'El pedido indicado no es válido.');
    const [items, settings] = await Promise.all([
      requireOperations().orderLabels(params.data.id),
      requireOperations().getLabelSettings(),
    ]);
    context.header('content-type', 'text/html; charset=utf-8');
    return context.html(
      renderLabelDocument({
        labels: LabelListResponseSchema.shape.items.parse(contractValue(items)),
        productionDate: productionDateFromQuery(context),
        settings: LabelSettingsSchema.parse(contractValue(settings)),
        title: 'Etiquetas de pedido',
      }),
    );
  });

  app.get('/api/v1/label-settings', async (context) => {
    if (!context.get('session').permissions.includes('production.read')) return forbidden(context);
    const settings = await requireOperations().getLabelSettings();
    return context.json(LabelSettingsSchema.parse(contractValue(settings)));
  });

  app.patch('/api/v1/label-settings', async (context) => {
    if (!context.get('session').permissions.includes('production.generate'))
      return forbidden(context);
    const input = LabelSettingsUpdateRequestSchema.safeParse(
      await context.req.json().catch(() => null),
    );
    if (!input.success)
      return badRequest(context, 'Revisá la configuración de etiquetas.', input.error.issues);
    const settings = await requireOperations().setLabelSettings(
      input.data,
      operationsContext(context),
    );
    return context.json(LabelSettingsSchema.parse(contractValue(settings)));
  });

  const LABEL_BACKGROUND_ALLOWED_CONTENT_TYPES = new Set(['image/jpeg', 'image/png']);
  const LABEL_BACKGROUND_MAX_BYTES = 8 * 1024 * 1024;

  /*
   * La biblioteca de fondos.
   *
   * Antes había un fondo y subir otro pisaba el anterior: probar un diseño para la semana que viene
   * costaba perder el que estaba andando. Ahora se guardan, y `label-settings` sigue diciendo cuál
   * está en uso.
   */
  app.get('/api/v1/label-backgrounds', async (context) => {
    if (!context.get('session').permissions.includes('production.read')) return forbidden(context);
    const items = await requireOperations().listLabelBackgrounds();
    return context.json(LabelBackgroundListResponseSchema.parse({ items: contractValue(items) }));
  });

  app.delete('/api/v1/label-backgrounds/:id', async (context) => {
    if (!context.get('session').permissions.includes('production.generate'))
      return forbidden(context);
    const params = IdParamSchema.safeParse({ id: context.req.param('id') });
    if (!params.success) return badRequest(context, 'Fondo inválido.', params.error.issues);
    await requireOperations().deleteLabelBackground(params.data.id);
    return context.body(null, 204);
  });

  app.post('/api/v1/label-settings/background', async (context) => {
    if (!context.get('session').permissions.includes('production.generate'))
      return forbidden(context);
    const contentType = context.req.header('content-type') ?? '';
    if (!LABEL_BACKGROUND_ALLOWED_CONTENT_TYPES.has(contentType))
      return badRequest(context, 'El fondo debe ser una imagen JPEG o PNG.');
    const bytes = new Uint8Array(await context.req.arrayBuffer());
    if (bytes.byteLength === 0) return badRequest(context, 'El archivo está vacío.');
    if (bytes.byteLength > LABEL_BACKGROUND_MAX_BYTES)
      return badRequest(context, 'La imagen no puede superar los 8 MB.');
    const { url } = await requireAvatarStorage().uploadMedia(bytes, contentType);
    // Queda guardado: subir un fondo es agregarlo a la biblioteca, no reemplazar el anterior.
    await requireOperations().addLabelBackground({
      createdByUserId: context.get('session').userId,
      displayName: context.req.query('nombre')?.trim() || 'Fondo sin nombre',
      imageUrl: url,
    });
    return context.json({ url }, 201);
  });

  // --- Customer surveys: 1:1 token per customer, single-use ---------------------------------

  /** El enlace público de una encuesta, o null si todavía no se generó. */
  const surveyPublicUrl = (publicToken: string | null): string | null =>
    publicToken ? `${options.appOrigin}/encuesta/${publicToken}` : null;

  /* Configurar el asistente: mismo trío que el CMS —leer el borrador, guardarlo, publicarlo—. */
  app.get('/api/v1/assistant', async (context) => {
    if (!context.get('session').permissions.includes('cms.read')) return forbidden(context);
    const flow = await requireAssistant().getEditableFlow();
    return context.json(AssistantFlowDetailSchema.parse(contractValue(flow)));
  });

  app.put('/api/v1/assistant', async (context) => {
    if (!context.get('session').permissions.includes('cms.edit')) return forbidden(context);
    const input = AssistantFlowUpdateRequestSchema.safeParse(
      await context.req.json().catch(() => null),
    );
    if (!input.success)
      return badRequest(context, 'Revisá las opciones del asistente.', input.error.issues);
    await requireAssistant().saveDraft(input.data, assistantContext(context));
    const flow = await requireAssistant().getEditableFlow();
    return context.json(AssistantFlowDetailSchema.parse(contractValue(flow)));
  });

  app.post('/api/v1/assistant/publish', async (context) => {
    if (!context.get('session').permissions.includes('cms.publish')) return forbidden(context);
    await requireAssistant().publish(assistantContext(context));
    const flow = await requireAssistant().getEditableFlow();
    return context.json(AssistantFlowDetailSchema.parse(contractValue(flow)));
  });

  /* Qué se pregunta. Agregado por opción, sin nada que identifique a nadie. */
  app.get('/api/v1/assistant/stats', async (context) => {
    if (!context.get('session').permissions.includes('cms.read')) return forbidden(context);
    const stats = await requireAssistant().getStats();
    return context.json(AssistantStatsResponseSchema.parse(stats));
  });

  app.get('/api/v1/surveys', async (context) => {
    if (!context.get('session').permissions.includes('surveys.read')) return forbidden(context);
    const items = (await requireSurveys().listSurveys()) as readonly {
      publicToken: string | null;
    }[];
    return context.json(
      SurveyListResponseSchema.parse({
        // El token se cambia por la URL armada acá: la pantalla no tiene por qué saber cómo se
        // compone, y el dominio no queda escrito en dos lugares.
        items: contractValue(
          items.map((survey) => ({ ...survey, publicUrl: surveyPublicUrl(survey.publicToken) })),
        ),
      }),
    );
  });

  app.post('/api/v1/surveys', async (context) => {
    if (!context.get('session').permissions.includes('surveys.manage')) return forbidden(context);
    const input = SurveyCreateRequestSchema.safeParse(await context.req.json().catch(() => null));
    if (!input.success) return badRequest(context, 'Revisá la encuesta.', input.error.issues);
    const survey = await requireSurveys().createSurvey(input.data, surveyContext(context));
    return context.json(SurveySchema.parse(contractValue(survey)), 201);
  });

  app.get('/api/v1/surveys/:id', async (context) => {
    if (!context.get('session').permissions.includes('surveys.read')) return forbidden(context);
    const params = IdParamSchema.safeParse(context.req.param());
    if (!params.success) return badRequest(context, 'La encuesta indicada no es válida.');
    const survey = await requireSurveys().getSurvey(params.data.id);
    return context.json(SurveySchema.parse(contractValue(survey)));
  });

  app.patch('/api/v1/surveys/:id', async (context) => {
    if (!context.get('session').permissions.includes('surveys.manage')) return forbidden(context);
    const params = IdParamSchema.safeParse(context.req.param());
    const input = SurveyUpdateRequestSchema.safeParse(await context.req.json().catch(() => null));
    if (!params.success || !input.success)
      return badRequest(
        context,
        'Revisá la encuesta.',
        input.success ? undefined : input.error.issues,
      );
    const survey = await requireSurveys().updateSurvey(
      params.data.id,
      input.data,
      surveyContext(context),
    );
    return context.json(SurveySchema.parse(contractValue(survey)));
  });

  app.post('/api/v1/surveys/:id/send', async (context) => {
    if (!context.get('session').permissions.includes('surveys.manage')) return forbidden(context);
    const params = IdParamSchema.safeParse(context.req.param());
    const input = SurveySendRequestSchema.safeParse(await context.req.json().catch(() => null));
    if (!params.success || !input.success)
      return badRequest(context, 'Elegí un cliente para enviar la encuesta.');
    const sent = (await requireSurveys().sendSurvey(
      params.data.id,
      input.data.customerId,
      surveyContext(context),
    )) as { token: string };
    return context.json(
      SurveySendResponseSchema.parse({
        publicUrl: `${options.appOrigin}/public/survey/${sent.token}`,
        token: sent.token,
      }),
      201,
    );
  });

  /*
   * El enlace público: uno solo por encuesta, compartible, anónimo.
   *
   * La contracara de "enviar a un cliente", que es 1:1 y de un solo uso. Volver a pedirlo rota el
   * enlace e invalida el anterior, que es la única forma de cerrar uno que se compartió de más.
   */
  app.post('/api/v1/surveys/:id/link', async (context) => {
    if (!context.get('session').permissions.includes('surveys.manage')) return forbidden(context);
    const params = IdParamSchema.safeParse(context.req.param());
    if (!params.success) return badRequest(context, 'Encuesta inválida.', params.error.issues);
    const input = SurveyPublicLinkRequestSchema.safeParse(
      await context.req.json().catch(() => null),
    );
    if (!input.success) return badRequest(context, 'Revisá los datos.', input.error.issues);
    const survey = (await requireSurveys().setPublicLink(
      params.data.id,
      input.data.enabled,
      surveyContext(context),
    )) as { publicToken: string | null };
    return context.json(
      SurveyPublicLinkResponseSchema.parse({ publicUrl: surveyPublicUrl(survey.publicToken) }),
    );
  });

  /*
   * Borrar una encuesta se lleva sus preguntas, sus envíos y sus respuestas. Se borra en vez de
   * archivarse porque una encuesta no es un dato contable: no hay nada que obligue a conservarla.
   */
  app.delete('/api/v1/surveys/:id', async (context) => {
    if (!context.get('session').permissions.includes('surveys.manage')) return forbidden(context);
    const params = IdParamSchema.safeParse(context.req.param());
    if (!params.success) return badRequest(context, 'Encuesta inválida.', params.error.issues);
    const result = await requireSurveys().deleteSurvey(params.data.id, surveyContext(context));
    return context.json(SurveyDeleteResponseSchema.parse(result));
  });

  app.get('/api/v1/surveys/:id/results', async (context) => {
    if (!context.get('session').permissions.includes('surveys.read')) return forbidden(context);
    const params = IdParamSchema.safeParse(context.req.param());
    if (!params.success) return badRequest(context, 'La encuesta indicada no es válida.');
    const results = await requireSurveys().getSurveyResults(params.data.id);
    return context.json(SurveyResultsSchema.parse(contractValue(results)));
  });

  // --- Ayuda modularizada: every signed-in user sees only articles with no permission gate or
  // one they actually hold; the editor (help.manage) sees and edits everything. ---------------

  /**
   * El respaldo, como archivo JSON.
   *
   * Un permiso propio y de nadie por defecto: la descarga se lleva los datos de todos los clientes
   * en un archivo. No hay versión "por si acaso" sin permiso.
   *
   * Va como descarga y no como respuesta para mirar: son varios megas y el navegador no tiene por
   * qué intentar pintarlos.
   */
  app.get('/api/v1/backups/export', async (context) => {
    if (!context.get('session').permissions.includes('backups.manage')) return forbidden(context);
    const backups = options.backups;
    if (!backups) throw new Error('Backup engine is not configured');

    const requested = (context.req.query('parts') ?? '')
      .split(',')
      .map((part) => part.trim())
      .filter(Boolean);
    if (requested.length === 0)
      return badRequest(context, 'Elegí al menos un grupo para respaldar.');

    /*
     * La ciudad del respaldo también se cruza con las del usuario. Hoy el permiso lo tiene sólo el
     * superadmin, que las alcanza todas; el día que se le conceda a alguien de una ciudad, esto es
     * lo que evita que se lleve las demás en un archivo.
     */
    const site = await resolveSiteQuery(context, context.req.query('operatingSiteId'));
    if (!site) return forbidden(context);

    const backup = await backups.exportBackup({
      ...(context.req.query('cycleId') ? { cycleId: context.req.query('cycleId') } : {}),
      ...(site.operatingSiteId ? { operatingSiteId: site.operatingSiteId } : {}),
      parts: requested,
    });

    const stamp = new Date().toISOString().slice(0, 10);
    context.header('content-type', 'application/json; charset=utf-8');
    context.header('content-disposition', `attachment; filename="verdeo-respaldo-${stamp}.json"`);
    return context.body(JSON.stringify(backup, null, 2));
  });

  /**
   * Restaurar un paquete, o simular la restauración.
   *
   * La simulación no es una cortesía de la pantalla: es un modo del servicio que lee la base y no
   * la toca. Quien restaura tiene que poder ver cuántas filas se crearían y cuántas se pisarían
   * antes de decidir, porque lo segundo no se deshace.
   *
   * Un archivo de otro esquema se rechaza con 409 y no con 500: no es un fallo del servidor, es una
   * regla del negocio —ese archivo no corresponde a esta base— y la pantalla tiene que poder
   * explicarlo.
   */
  app.post('/api/v1/backups/restore', async (context) => {
    if (!context.get('session').permissions.includes('backups.manage')) return forbidden(context);
    const backups = options.backups;
    if (!backups) throw new Error('Backup engine is not configured');

    const body = (await context.req.json().catch(() => null)) as {
      data?: Record<string, unknown[]>;
      dryRun?: boolean;
      manifest?: { appVersion?: string; generatedAt?: string; schemaVersion?: string };
      mode?: string;
    } | null;
    if (!body?.data || !body.manifest?.schemaVersion) {
      return badRequest(context, 'El archivo no parece un respaldo de Verdeo.');
    }
    const mode = body.mode === 'reemplazar' ? 'reemplazar' : 'faltantes';

    try {
      const report = await backups.restoreBackup(
        {
          data: body.data,
          manifest: {
            appVersion: body.manifest.appVersion ?? 'desconocida',
            generatedAt: body.manifest.generatedAt ?? new Date().toISOString(),
            schemaVersion: body.manifest.schemaVersion,
          },
        },
        { dryRun: body.dryRun !== false, mode },
        {
          actorUserId: context.get('session').userId,
          correlationId: context.get('requestId'),
          requestId: context.get('requestId'),
          source: 'api',
        },
      );
      return context.json(contractValue(report));
    } catch (error) {
      if (error instanceof Error && error.name === 'RestoreSchemaMismatchError') {
        return context.json({ error: { code: 'CONFLICT', message: error.message } }, 409);
      }
      throw error;
    }
  });

  app.get('/api/v1/help', async (context) => {
    const items = await requireHelp().listVisible(context.get('session').permissions);
    return context.json(HelpArticleListResponseSchema.parse({ items: contractValue(items) }));
  });

  app.get('/api/v1/help/all', async (context) => {
    if (!context.get('session').permissions.includes('help.manage')) return forbidden(context);
    const items = await requireHelp().listAll();
    return context.json(HelpArticleListResponseSchema.parse({ items: contractValue(items) }));
  });

  app.post('/api/v1/help', async (context) => {
    if (!context.get('session').permissions.includes('help.manage')) return forbidden(context);
    const input = HelpArticleUpsertRequestSchema.safeParse(
      await context.req.json().catch(() => null),
    );
    if (!input.success) return badRequest(context, 'Revisá el artículo.', input.error.issues);
    const article = await requireHelp().createArticle(input.data, helpContext(context));
    return context.json(HelpArticleSchema.parse(contractValue(article)), 201);
  });

  app.patch('/api/v1/help/:id', async (context) => {
    if (!context.get('session').permissions.includes('help.manage')) return forbidden(context);
    const params = IdParamSchema.safeParse(context.req.param());
    const input = HelpArticleUpsertRequestSchema.safeParse(
      await context.req.json().catch(() => null),
    );
    if (!params.success || !input.success)
      return badRequest(
        context,
        'Revisá el artículo.',
        input.success ? undefined : input.error.issues,
      );
    const article = await requireHelp().updateArticle(
      params.data.id,
      input.data,
      helpContext(context),
    );
    return context.json(HelpArticleSchema.parse(contractValue(article)));
  });

  app.delete('/api/v1/help/:id', async (context) => {
    if (!context.get('session').permissions.includes('help.manage')) return forbidden(context);
    const params = IdParamSchema.safeParse(context.req.param());
    if (!params.success) return badRequest(context, 'El artículo indicado no es válido.');
    await requireHelp().deleteArticle(params.data.id, helpContext(context));
    return context.body(null, 204);
  });

  app.get('/api/v1/ai/providers', async (context) => {
    if (!context.get('session').permissions.includes('ai.providers.manage'))
      return forbidden(context);
    if (!options.aiConfiguration) throw new Error('AI configuration engine is not configured');
    return context.json(
      AIProviderConfigListResponseSchema.parse(contractValue(await options.aiConfiguration.list())),
    );
  });

  /**
   * Probar un proveedor configurado.
   *
   * Cuatro campos mal escritos dan el mismo síntoma —"la IA no anda"— y se descubre recién cuando
   * alguien necesita usarla. Esto hace la llamada más barata posible y devuelve lo que contestó el
   * proveedor. La clave nunca sale de la aplicación: se descifra adentro, se usa y se descarta.
   *
   * Un proveedor que contesta un error responde 200 con `ok: false`: el fallo es el resultado de la
   * prueba, no un fallo de la prueba.
   */
  app.post('/api/v1/ai/providers/:key/test', async (context) => {
    if (!context.get('session').permissions.includes('ai.providers.manage'))
      return forbidden(context);
    const result = await requireAiTasks().testProvider(context.req.param('key'));
    return context.json(AIProviderTestResponseSchema.parse(contractValue(result)));
  });

  app.put('/api/v1/ai/providers', async (context) => {
    const session = context.get('session');
    if (!session.permissions.includes('ai.providers.manage')) return forbidden(context);
    if (!options.aiConfiguration) throw new Error('AI configuration engine is not configured');
    const input = AIProviderConfigUpsertRequestSchema.safeParse(
      await context.req.json().catch(() => null),
    );
    if (!input.success) {
      const code: ApiErrorCode = 'BAD_REQUEST';
      return context.json(
        {
          error: {
            code,
            details: input.error.issues,
            message: 'Revisá la configuración del proveedor.',
            requestId: context.get('requestId'),
          },
        },
        statusForCode(code),
      );
    }
    const requestId = context.get('requestId');
    const result = await options.aiConfiguration.upsert(input.data, {
      actorUserId: session.userId,
      correlationId: requestId,
      requestId,
      source: 'api',
    });
    return context.json(AIProviderConfigListResponseSchema.parse(contractValue(result)));
  });

  // Integration keys live under the same "ai.providers.manage" permission as the AI ones: they are
  // the same class of secret, administered from the same Ajustes screen by the same person.
  app.get('/api/v1/integrations/credentials', async (context) => {
    if (!context.get('session').permissions.includes('ai.providers.manage'))
      return forbidden(context);
    if (!options.integrationCredentials)
      throw new Error('Integration credentials engine is not configured');
    return context.json(
      IntegrationCredentialListResponseSchema.parse(
        contractValue(await options.integrationCredentials.list()),
      ),
    );
  });

  /**
   * Sends one real email to an address the operator names, so a misconfiguration surfaces here
   * rather than the first time a customer waits for a login link that never arrives. The provider's
   * own rejection is passed straight through — "domain not verified" is actionable, a 500 is not.
   */
  app.post('/api/v1/integrations/email/test', async (context) => {
    const session = context.get('session');
    if (!session.permissions.includes('ai.providers.manage')) return forbidden(context);
    if (!options.emailSender) throw new Error('Email sender is not configured');
    const input = EmailTestRequestSchema.safeParse(await context.req.json().catch(() => null));
    if (!input.success)
      return badRequest(context, 'Ingresá una dirección válida.', input.error.issues);

    const body = renderEmail({
      bodyHtml: '<p>Si estás leyendo esto, el envío de correo de Verdeo quedó configurado.</p>',
      bodyText: 'Si estás leyendo esto, el envío de correo de Verdeo quedó configurado.',
      heading: 'Prueba de configuración',
    });
    const result = await options.emailSender.send({
      html: body.html,
      subject: 'Verdeo · prueba de configuración',
      text: body.text,
      to: input.data.to,
    });

    return context.json(
      EmailTestResponseSchema.parse({ reason: result.reason ?? null, sent: result.sent }),
    );
  });

  app.put('/api/v1/integrations/credentials', async (context) => {
    const session = context.get('session');
    if (!session.permissions.includes('ai.providers.manage')) return forbidden(context);
    if (!options.integrationCredentials)
      throw new Error('Integration credentials engine is not configured');
    const input = IntegrationCredentialUpsertRequestSchema.safeParse(
      await context.req.json().catch(() => null),
    );
    if (!input.success) {
      const code: ApiErrorCode = 'BAD_REQUEST';
      return context.json(
        {
          error: {
            code,
            details: input.error.issues,
            message: 'Revisá la configuración de la integración.',
            requestId: context.get('requestId'),
          },
        },
        statusForCode(code),
      );
    }
    const requestId = context.get('requestId');
    const result = await options.integrationCredentials.upsert(input.data, {
      actorUserId: session.userId,
      correlationId: requestId,
      requestId,
      source: 'api',
    });
    return context.json(IntegrationCredentialListResponseSchema.parse(contractValue(result)));
  });

  app.get('/api/v1/ai/prompts', async (context) => {
    if (!context.get('session').permissions.includes('ai.prompts.manage'))
      return forbidden(context);
    const items = await requireAiPrompts().listPrompts();
    return context.json(AIPromptSummaryListResponseSchema.parse({ items: contractValue(items) }));
  });

  app.get('/api/v1/ai/prompts/:taskKey', async (context) => {
    if (!context.get('session').permissions.includes('ai.prompts.manage'))
      return forbidden(context);
    const detail = await requireAiPrompts().getPromptDetail(context.req.param('taskKey'));
    return context.json(AIPromptDetailSchema.parse(contractValue(detail)));
  });

  app.post('/api/v1/ai/prompts/:taskKey/versions', async (context) => {
    if (!context.get('session').permissions.includes('ai.prompts.manage'))
      return forbidden(context);
    const input = AIPromptVersionCreateRequestSchema.safeParse(
      await context.req.json().catch(() => null),
    );
    if (!input.success) return badRequest(context, 'Revisá el prompt.', input.error.issues);
    const detail = await requireAiPrompts().createVersion(
      context.req.param('taskKey'),
      input.data,
      aiEngineContext(context),
    );
    return context.json(AIPromptDetailSchema.parse(contractValue(detail)), 201);
  });

  app.post('/api/v1/ai/prompts/:taskKey/activate', async (context) => {
    if (!context.get('session').permissions.includes('ai.prompts.manage'))
      return forbidden(context);
    const input = AIPromptVersionActivateRequestSchema.safeParse(
      await context.req.json().catch(() => null),
    );
    if (!input.success)
      return badRequest(context, 'Revisá la versión a activar.', input.error.issues);
    const detail = await requireAiPrompts().activateVersion(
      context.req.param('taskKey'),
      input.data.versionId,
      aiEngineContext(context),
    );
    return context.json(AIPromptDetailSchema.parse(contractValue(detail)));
  });

  app.get('/api/v1/ai/executions', async (context) => {
    if (!context.get('session').permissions.includes('ai.prompts.manage'))
      return forbidden(context);
    const items = await requireAiTasks().listExecutions(context.req.query('taskKey'));
    return context.json(AIExecutionListResponseSchema.parse({ items: contractValue(items) }));
  });

  /*
   * Estado de los servidores, para el modal del tablero y el panel de control.
   *
   * Cada sonda se mide con su propio reloj y falla por separado: que Supabase no conteste no
   * impide ver cómo anda la base principal, que es justamente cuando más sirve esta pantalla.
   * Se pide con `audit.read` para no sumar un permiso que habría que sembrar en producción.
   */
  app.get('/api/v1/system/status', async (context) => {
    if (!context.get('session').permissions.includes('audit.read')) return forbidden(context);

    const timed = async (
      key: string,
      label: string,
      run: (() => Promise<{ detail: string; ok: boolean }>) | undefined,
    ) => {
      if (!run) return { detail: 'sin configurar', key, label, latencyMs: null, ok: false };
      const started = performance.now();
      try {
        const result = await run();
        return { ...result, key, label, latencyMs: Math.round(performance.now() - started) };
      } catch (error) {
        return {
          detail: error instanceof Error ? error.message : 'fallo desconocido',
          key,
          label,
          latencyMs: Math.round(performance.now() - started),
          ok: false,
        };
      }
    };

    const databasePing = options.databasePing;
    const auditMirror = options.auditMirror;
    /*
     * La lectura de la copia es la sonda de la base de Supabase, y se mide ella misma.
     *
     * Se medía un `Promise.resolve` con el resultado ya obtenido, y la base de Supabase salía
     * siempre con 0 ms: un número que parecía buena noticia y no medía nada.
     */
    let mirrorState: { at: Date | null; detail: string; ok: boolean } = {
      at: null,
      detail: 'sin configurar',
      ok: false,
    };
    const [neon, supabaseApi, supabaseDatabase] = await Promise.all([
      timed(
        'neon',
        'Base principal (Neon)',
        databasePing
          ? async () => {
              await databasePing();
              return { detail: 'responde', ok: true };
            }
          : undefined,
      ),
      timed('supabase', 'Supabase · acceso', options.supabasePing),
      timed(
        'supabase_db',
        'Supabase · base de datos',
        auditMirror
          ? async () => {
              try {
                mirrorState = await auditMirror.lastMirroredAt();
              } catch (error) {
                mirrorState = {
                  at: null,
                  detail: error instanceof Error ? error.message : 'fallo desconocido',
                  ok: false,
                };
              }
              return { detail: mirrorState.detail, ok: mirrorState.ok };
            }
          : undefined,
      ),
    ]);

    const [recent, last24h] = options.system
      ? await Promise.all([
          options.system.listErrors(25),
          options.system.countErrorsSince(new Date(Date.now() - 24 * 60 * 60 * 1000)),
        ])
      : [[], 0];

    return context.json(
      SystemStatusResponseSchema.parse({
        api: {
          latency: requestStats.summary(),
          startedAt: processStartedAt,
          version: options.version,
        },
        errors: { last24h, recent },
        generatedAt: new Date().toISOString(),
        inbound: options.inboundEmails?.tracking
          ? await options.inboundEmails.tracking().catch(() => null)
          : null,
        mirror: {
          detail: mirrorState.detail,
          lastMirroredAt: mirrorState.at ? mirrorState.at.toISOString() : null,
          ok: mirrorState.ok,
        },
        probes: [neon, supabaseApi, supabaseDatabase],
      }),
    );
  });

  /*
   * Sólo el seguimiento del correo entrante, para el aviso del tablero (2026-11-11): el estado
   * completo mide tres servidores y no vale la pena en cada apertura del tablero.
   */
  app.get('/api/v1/system/inbound', async (context) => {
    if (!context.get('session').permissions.includes('audit.read')) return forbidden(context);
    const tracking = options.inboundEmails?.tracking
      ? await options.inboundEmails.tracking().catch(() => null)
      : null;
    return context.json({ inbound: tracking });
  });

  app.get('/api/v1/system/tables', async (context) => {
    if (!context.get('session').permissions.includes('audit.read')) return forbidden(context);
    const items = options.system ? await options.system.tableMap() : [];
    return context.json(SystemTableMapResponseSchema.parse({ items }));
  });

  app.get('/api/v1/audit', async (context) => {
    if (!context.get('session').permissions.includes('audit.read')) return forbidden(context);
    const query = AuditEventQuerySchema.safeParse(context.req.query());
    if (!query.success) return badRequest(context, 'Revisá los filtros.', query.error.issues);
    const result = await requireAuditQuery().listEvents(query.data);
    return context.json(AuditEventListResponseSchema.parse(contractValue(result)));
  });

  app.get('/api/v1/audit/facets', async (context) => {
    if (!context.get('session').permissions.includes('audit.read')) return forbidden(context);
    const facets = await requireAuditQuery().listFacets();
    return context.json(AuditFacetsResponseSchema.parse(contractValue(facets)));
  });

  app.post('/api/v1/ai/tasks/:taskKey/run', async (context) => {
    if (!context.get('session').permissions.includes('ai.use')) return forbidden(context);
    const input = AITaskRunRequestSchema.safeParse(await context.req.json().catch(() => null));
    if (!input.success)
      return badRequest(context, 'Revisá los datos de la tarea.', input.error.issues);
    const result = await requireAiTasks().runTask(
      context.req.param('taskKey'),
      input.data.variables,
      aiEngineContext(context),
    );
    return context.json(AITaskRunResponseSchema.parse(contractValue(result)));
  });

  /*
   * El búho del Workbench (BUHO_WORKBENCH_PLAN.md, 2026-10-30): los modos, y una pregunta con lo
   * conversado antes. El servidor arma los datos del período y la ciudad elegidos, sin datos
   * personales (assistant-context.ts), y le pone un tope diario a cada persona para cuidar el costo.
   */
  app.get('/api/v1/ai/assistant/modes', (context) => {
    if (!context.get('session').permissions.includes('ai.use')) return forbidden(context);
    return context.json({
      items: ASSISTANT_MODES.map((assistantMode) => ({
        group: assistantMode.group,
        input: assistantMode.input,
        key: assistantMode.key,
        label: assistantMode.label,
        starter: assistantMode.starter,
        summary: assistantMode.summary,
      })),
    });
  });

  /*
   * El historial con Hera: cada persona ve sólo el suyo (BUHO_WORKBENCH_PLAN.md, 2026-11-02). La
   * conversación de otro se responde igual que una que no existe.
   */
  const conversationNotFound = (context: Context) => {
    const code: ApiErrorCode = 'NOT_FOUND';
    return context.json(
      {
        error: {
          code,
          message: 'Esa conversación no existe.',
          requestId: context.get('requestId') as string,
        },
      },
      statusForCode(code),
    );
  };

  app.get('/api/v1/ai/assistant/conversations', async (context) => {
    const session = context.get('session');
    if (!session.permissions.includes('ai.use')) return forbidden(context);
    return context.json({ items: (await options.aiConversations?.list(session.userId)) ?? [] });
  });

  app.get('/api/v1/ai/assistant/conversations/:id', async (context) => {
    const session = context.get('session');
    if (!session.permissions.includes('ai.use')) return forbidden(context);
    const params = IdParamSchema.safeParse(context.req.param());
    if (!params.success) return conversationNotFound(context);
    const conversation = await options.aiConversations?.get(session.userId, params.data.id);
    return conversation ? context.json(conversation) : conversationNotFound(context);
  });

  app.delete('/api/v1/ai/assistant/conversations/:id', async (context) => {
    const session = context.get('session');
    if (!session.permissions.includes('ai.use')) return forbidden(context);
    const params = IdParamSchema.safeParse(context.req.param());
    if (!params.success) return conversationNotFound(context);
    const removed = await options.aiConversations?.remove(session.userId, params.data.id);
    return removed ? context.json({ ok: true }) : conversationNotFound(context);
  });

  app.post('/api/v1/ai/assistant/messages', async (context) => {
    const session = context.get('session');
    if (!session.permissions.includes('ai.use')) return forbidden(context);
    const input = AIAssistantMessageRequestSchema.safeParse(
      await context.req.json().catch(() => null),
    );
    if (!input.success) return badRequest(context, 'Revisá la pregunta.', input.error.issues);
    const assistantMode = findAssistantMode(input.data.mode);
    if (!assistantMode) return badRequest(context, 'Ese modo de Hera no existe.');
    // Antes de armar los datos y de gastar en el proveedor.
    if (input.data.save && input.data.conversationId) {
      const existing = await options.aiConversations?.get(
        session.userId,
        input.data.conversationId,
      );
      if (!existing) return conversationNotFound(context);
    }

    const operations = requireOperations();
    const siteId = context.get('scope')?.operatingSiteId ?? null;
    const now = new Date();
    const data = await buildAssistantContext({
      cycleId: input.data.cycleId,
      mode: assistantMode,
      now,
      permissions: session.permissions,
      port: {
        cycleReport: (cycleId, site) => operations.cycleReport(cycleId, site),
        ...(operations.dispatchSummary
          ? {
              dispatchSummary: (date: string, site: string | null) =>
                operations.dispatchSummary!(date, site),
            }
          : {}),
        ...(operations.dispatchMoney
          ? {
              dispatchMoney: (date: string, site: string | null) =>
                operations.dispatchMoney!(date, site),
            }
          : {}),
        getStatsPeriods: (filters) => operations.getStatsPeriods(filters),
        kitchenSummary: (cycleId, site) => operations.kitchenSummary(cycleId, site),
        listHelp: () => requireHelp().listVisible(session.permissions),
        listMenus: (onlyPublished) => operations.listMenus(onlyPublished),
        listReceivables: (filters) => operations.listReceivables(filters),
        listStockLots: (filters) => operations.listStockLots(filters),
      },
      question: input.data.message,
      siteId,
      today: deliveryDateFor(now),
    });

    try {
      const result = await requireAiTasks().runTask(
        assistantMode.key,
        {},
        aiEngineContext(context),
        {
          dailyLimit: { max: ASSISTANT_DAILY_LIMIT, taskPrefix: 'buho_' },
          history: input.data.history,
          systemPrefix: BUHO_BASE_PROMPT,
          systemSuffix: data.text,
          userPrompt: input.data.message,
        },
      );
      const reply =
        typeof result.output === 'string' ? result.output : JSON.stringify(result.output);
      const where = [
        data.cycleAlias,
        data.siteName ?? (data.cycleAlias ? 'todas las ciudades' : null),
      ]
        .filter(Boolean)
        .join(' · ');
      const direct = assistantMode.key === 'buho_preguntar';
      const footnote = [
        `${direct ? 'Consulta directa' : assistantMode.label}${where ? ` · ${where}` : ''}`,
        data.omitted.length > 0 ? `sin ${data.omitted.join(', ')}` : null,
      ]
        .filter(Boolean)
        .join(' · ');
      let conversationId: string | null = null;
      if (input.data.save && options.aiConversations) {
        // La respuesta ya está pagada y es lo que se pidió: si no se guarda, igual se entrega.
        try {
          conversationId = await options.aiConversations.append({
            conversationId: input.data.conversationId,
            footnote,
            message: input.data.message,
            pasted: input.data.pasted,
            reply,
            // El título sale del pedido sólo en una consulta directa: un texto pegado trae datos
            // de un cliente, que no tienen que quedar a la vista en la lista.
            title: direct
              ? (input.data.message.split('\n')[0] ?? '').slice(0, 80)
              : assistantMode.label,
            userId: session.userId,
          });
        } catch (error) {
          options.logger.error({ error, message: 'No se pudo guardar la conversación con Hera' });
        }
      }
      return context.json(
        AIAssistantMessageResponseSchema.parse({
          context: { cycleAlias: data.cycleAlias, omitted: data.omitted, siteName: data.siteName },
          conversationId,
          footnote,
          model: result.model,
          providerKey: result.providerKey,
          reply,
        }),
      );
    } catch (error) {
      if (error instanceof Error && error.name === 'AITaskLimitError') {
        const code: ApiErrorCode = 'RATE_LIMITED';
        return context.json(
          { error: { code, message: error.message, requestId: context.get('requestId') } },
          statusForCode(code),
        );
      }
      // El proveedor caído o que rechaza el pedido: se dice tal cual, para saber qué arreglar.
      if (error instanceof Error && error.name === 'AIProviderError') {
        const code: ApiErrorCode = 'SERVICE_UNAVAILABLE';
        return context.json(
          {
            error: {
              code,
              message: `El proveedor de IA no respondió: ${error.message.slice(0, 300)}`,
              requestId: context.get('requestId'),
            },
          },
          statusForCode(code),
        );
      }
      throw error;
    }
  });

  app.notFound((context) => {
    const code: ApiErrorCode = 'NOT_FOUND';
    return context.json(
      {
        error: {
          code,
          message: 'El recurso solicitado no existe.',
          requestId: context.get('requestId'),
        },
      },
      statusForCode(code),
    );
  });

  app.onError((error, context) => {
    if (
      error.name === 'OperationsNotFoundError' ||
      error.name === 'OperatingSiteNotFoundError' ||
      error.name === 'ChatNotFoundError' ||
      error.name === 'GeographicZoneNotFoundError' ||
      error.name === 'DeliveryNotFoundError' ||
      error.name === 'PaymentsNotFoundError' ||
      error.name === 'AIPromptNotFoundError' ||
      error.name === 'AITaskNotFoundError' ||
      error.name === 'SurveyNotFoundError' ||
      error.name === 'HelpArticleNotFoundError' ||
      error.name === 'FeedNotFoundError'
    ) {
      const code: ApiErrorCode = 'NOT_FOUND';
      return context.json(
        { error: { code, message: error.message, requestId: context.get('requestId') } },
        statusForCode(code),
      );
    }
    if (error.name === 'ChatForbiddenError' || error.name === 'FeedForbiddenError') {
      const code: ApiErrorCode = 'FORBIDDEN';
      return context.json(
        { error: { code, message: error.message, requestId: context.get('requestId') } },
        statusForCode(code),
      );
    }
    if (
      error.name === 'OperationsConflictError' ||
      error.name === 'GeographyConflictError' ||
      error.name === 'ChatConflictError' ||
      error.name === 'OrderRuleError' ||
      error.name === 'CustomerRuleError' ||
      error.name === 'CustomerMergeError' ||
      error.name === 'PasswordResetError' ||
      error.name === 'AIConfigurationUnavailableError' ||
      error.name === 'InboundEmailConflictError' ||
      error.name === 'DeliveryConflictError' ||
      error.name === 'PaymentsConflictError' ||
      error.name === 'AITaskNotConfiguredError' ||
      error.name === 'AITaskValidationError' ||
      error.name === 'NoProviderAvailableError' ||
      error.name === 'SurveyConflictError'
    ) {
      const code: ApiErrorCode = 'CONFLICT';
      return context.json(
        { error: { code, message: error.message, requestId: context.get('requestId') } },
        statusForCode(code),
      );
    }
    (context.get('logger') ?? options.logger).error({ error, event: 'http.request.failed' });
    /*
     * Se guarda para el panel de estado. Sin esperar la respuesta ni dejar que su fallo la
     * cambie: un registro que no se pudo guardar no puede convertir un error en otro.
     */
    void options.system
      ?.recordError({
        errorName: error instanceof Error ? error.name : 'Error',
        message: error instanceof Error ? error.message : String(error),
        method: context.req.method,
        path: context.req.path,
        requestId: context.get('requestId'),
        status: 500,
      })
      .catch(() => undefined);
    const code: ApiErrorCode = 'INTERNAL_ERROR';
    return context.json(
      {
        error: {
          code,
          message: 'Ocurrió un error inesperado.',
          requestId: context.get('requestId'),
        },
      },
      statusForCode(code),
    );
  });

  return app;
}
