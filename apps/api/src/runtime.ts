import { randomUUID } from 'node:crypto';
import { AuditService } from '@verdeo/audit';
import {
  AccessTokenService,
  PasswordCredentialService,
  SessionService,
  UserAdminService,
  UserDirectoryService,
  type AuthenticatedSession,
} from '@verdeo/auth';
import { parseServerEnv } from '@verdeo/config';
import {
  createDatabase,
  PostgresAccessTokenRepository,
  PostgresAuditSink,
  PostgresSystemService,
  PostgresAccountSummaryService,
  PostgresInboundEmailService,
  PostgresChatService,
  PostgresAIConfigurationService,
  PostgresAIPromptService,
  PostgresAITaskService,
  PostgresAIConversationService,
  PostgresAuditQueryService,
  PostgresDeliveryService,
  PostgresGeographyService,
  PostgresPasswordCredentialRepository,
  PostgresOperationsService,
  PostgresCalendarService,
  PostgresFeedService,
  PostgresAppearanceService,
  pingDatabase,
  PostgresPasswordResetService,
  PostgresDashboardLayoutService,
  PostgresPasswordUserProvisioner,
  PostgresCustomerLoginService,
  PostgresOAuthIdentityRepository,
  PostgresPaymentsService,
  PostgresSessionRepository,
  PostgresCmsService,
  PostgresBackupService,
  PostgresHelpService,
  PostgresIntegrationCredentialsService,
  PostgresMessagingService,
  PostgresAssistantService,
  PostgresSurveyService,
  PostgresUserAdminRepository,
  PostgresUserDirectoryRepository,
} from '@verdeo/db';
import {
  ConfigurableGeocodingProvider,
  GeorefGeocodingProvider,
  GeorefPlaceFinder,
  LinkExpandingGeocodingProvider,
  NominatimGeocodingProvider,
  NormalizedAddressSchema,
  SanitizingGeocodingProvider,
  type AddressNormalizer,
} from '@verdeo/geocoding';
import { createLogger } from '@verdeo/observability';
import { NearestNeighborRouteOptimizer } from '@verdeo/routing';

import { createApp } from './app.js';
import { OpenAICompatibleProvider } from './integrations/ai-providers.js';
import { VercelBlobAvatarStorage } from './integrations/avatar-storage.js';
import { ConfigurableEmailSender } from './integrations/email-sender.js';
import { SupabaseAuthClient } from './integrations/supabase-auth.js';
import { syncAuditMirror } from './integrations/audit-mirror.js';
import { MetaWhatsAppProvider } from './integrations/whatsapp-provider.js';

interface CreateApiRuntimeOptions {
  environment?: NodeJS.ProcessEnv;
  prettyLogs: boolean;
  version: string;
}

export function createApiRuntime(options: CreateApiRuntimeOptions) {
  const environment = options.environment ?? process.env;
  const env = parseServerEnv(environment);
  const logger = createLogger({
    level: env.LOG_LEVEL,
    pretty: options.prettyLogs,
    service: 'verdeo-api',
  });
  const database = createDatabase(env.DATABASE_URL, {
    maxConnections: environment.VERCEL ? 1 : 5,
  });
  const sessionService = new SessionService(new PostgresSessionRepository(database.db));
  const passwordCredentials = new PasswordCredentialService(
    new PostgresPasswordCredentialRepository(database.db),
  );
  const userDirectory = new UserDirectoryService(new PostgresUserDirectoryRepository(database.db));
  const userAdmin = new UserAdminService(new PostgresUserAdminRepository(database.db));
  const cms = new PostgresCmsService(database.db);
  const whatsappProvider = new MetaWhatsAppProvider(
    env.WHATSAPP_APP_SECRET,
    env.WHATSAPP_WEBHOOK_VERIFY_TOKEN,
  );
  const messaging = new PostgresMessagingService(database.db, whatsappProvider);
  const delivery = new PostgresDeliveryService(
    database.db,
    new NearestNeighborRouteOptimizer(),
    messaging,
  );
  const payments = new PostgresPaymentsService(database.db);
  const accessTokenService = new AccessTokenService(
    new PostgresAccessTokenRepository(database.db),
    sessionService,
  );
  const accessTokens = {
    issue: (
      input: {
        boundUserId?: string;
        kind: 'repartidor_access' | 'user_invite';
        label: string;
        operatingSiteId?: string;
        roleId?: string;
        ttlHours: number;
      },
      createdByUserId: string | undefined,
    ) => accessTokenService.issue({ ...input, createdByUserId }),
    list: (operatingSiteId: string | undefined) =>
      accessTokenService.list(operatingSiteId ? { operatingSiteId } : undefined),
    redeem: async (token: string, displayName: string | undefined) => {
      const result = await accessTokenService.redeem(
        token,
        { displayName },
        env.SESSION_TTL_HOURS * 60 * 60 * 1000,
      );
      return result.ok
        ? { ok: true as const, session: result.session }
        : { ok: false as const, reason: result.reason };
    },
    revoke: (id: string) => accessTokenService.revoke(id),
  };
  const integrationCredentials = new PostgresIntegrationCredentialsService(
    database.db,
    env.AI_CONFIG_ENCRYPTION_KEY,
  );
  // Same lazy resolution as the maps key: configuring email in Ajustes takes effect immediately.
  const emailSender = new ConfigurableEmailSender(() => integrationCredentials.configFor('email'));
  const calendar = new PostgresCalendarService(database.db);
  const feed = new PostgresFeedService(database.db);
  const appearance = new PostgresAppearanceService(database.db);
  const passwordReset = new PostgresPasswordResetService(database.db);
  const dashboardLayout = new PostgresDashboardLayoutService(database.db);
  const userProvisioner = new PostgresPasswordUserProvisioner(database.db);
  const geography = new PostgresGeographyService(database.db);
  const chat = new PostgresChatService(database.db);
  const aiConfiguration = new PostgresAIConfigurationService(
    database.db,
    env.AI_CONFIG_ENCRYPTION_KEY,
  );
  const aiPrompts = new PostgresAIPromptService(database.db);
  const auditQuery = new PostgresAuditQueryService(database.db);
  const system = new PostgresSystemService(database.db);
  const accountSummary = new PostgresAccountSummaryService(database.db);
  const inboundEmails = new PostgresInboundEmailService(database.db);
  const surveys = new PostgresSurveyService(database.db);
  const assistant = new PostgresAssistantService(database.db);
  const help = new PostgresHelpService(database.db);
  const backups = new PostgresBackupService(database.db, options.version);
  const aiTasks = new PostgresAITaskService(
    database.db,
    aiPrompts,
    ({ apiKey, baseUrl, adapterType }) =>
      new OpenAICompatibleProvider(adapterType, apiKey, baseUrl),
    env.AI_CONFIG_ENCRYPTION_KEY,
  );
  /*
   * Ordena el texto de una dirección con la IA antes de buscarla en el mapa.
   *
   * Va por el motor de tareas de IA, así que usa el proveedor que esté configurado (Gemini u otro),
   * queda en el registro de ejecuciones con su costo, y su instrucción se puede reemplazar desde
   * las plantillas. Si no hay proveedor o falla, `SanitizingGeocodingProvider` busca el texto tal
   * cual: la ubicación no depende de que haya IA. Sólo viaja el texto de la dirección.
   */
  const addressNormalizer: AddressNormalizer = {
    normalize: async ({ city, text }) => {
      const result = await aiTasks.runTask(
        'normalize_address',
        { dirección: text, ...(city ? { ciudad: city } : {}) },
        { correlationId: randomUUID(), requestId: randomUUID(), source: 'address-normalizer' },
      );
      return NormalizedAddressSchema.parse(result.output);
    },
  };
  const operations = new PostgresOperationsService(
    database.db,
    // Resolves the maps key per call, so adding it in Ajustes takes effect without a redeploy and
    // falls back to link-parsing when none is configured.
    // Los enlaces cortos de Maps ("maps.app.goo.gl/…") se expanden antes de buscar: el largo trae
    // las coordenadas del lugar, que valen más que cualquier búsqueda por texto.
    new LinkExpandingGeocodingProvider(
      new SanitizingGeocodingProvider(
        new ConfigurableGeocodingProvider(
          () => integrationCredentials.secretFor('maps'),
          undefined,
          // Sin clave de Google (o con Google caído): Georef, la API de datos abiertos del
          // gobierno, que tiene las alturas de cada cuadra; y si no la encuentra, OpenStreetMap.
          new GeorefGeocodingProvider(new NominatimGeocodingProvider()),
        ),
        addressNormalizer,
      ),
    ),
    new GeorefPlaceFinder(),
  );
  const avatarStorage = env.VERDEO_READ_WRITE_TOKEN
    ? new VercelBlobAvatarStorage(env.VERDEO_READ_WRITE_TOKEN, env.VERDEO_STORE_ID)
    : undefined;
  const sessions = {
    authenticate: (token: string) => sessionService.authenticate(token),
    listForUser: (userId: string) => sessionService.listForUser(userId),
    revoke: async (session: AuthenticatedSession, requestId: string) => {
      await database.db.transaction(async (transaction) => {
        const transactionalSessions = new SessionService(
          new PostgresSessionRepository(transaction),
        );
        const audit = new AuditService(new PostgresAuditSink(transaction));

        const revoked = await transactionalSessions.revoke(session.sessionId);
        if (!revoked) return;

        await audit.record({
          action: 'session.logout',
          actor: { type: 'user', userId: session.userId },
          correlationId: requestId,
          entityId: session.sessionId,
          entityType: 'session',
          requestId,
          source: 'api',
        });
      });
    },
    revokeOwned: async (
      session: AuthenticatedSession,
      targetSessionId: string,
      requestId: string,
    ) =>
      database.db.transaction(async (transaction) => {
        const transactionalSessions = new SessionService(
          new PostgresSessionRepository(transaction),
        );
        const revoked = await transactionalSessions.revokeOwned(targetSessionId, session.userId);

        if (!revoked) return false;

        const audit = new AuditService(new PostgresAuditSink(transaction));
        await audit.record({
          action: 'session.revoked',
          actor: { type: 'user', userId: session.userId },
          correlationId: requestId,
          entityId: targetSessionId,
          entityType: 'session',
          requestId,
          source: 'api',
        });

        return true;
      }),
  };
  const credentials = {
    login: async (email: string, password: string, requestId: string) => {
      const userId = await passwordCredentials.authenticate(email, password);

      if (!userId) {
        const audit = new AuditService(new PostgresAuditSink(database.db));
        await audit.record({
          action: 'auth.login_failed',
          actor: { type: 'system' },
          correlationId: requestId,
          entityId: 'password',
          entityType: 'authentication',
          requestId,
          source: 'api',
        });
        return null;
      }

      return database.db.transaction(async (transaction) => {
        const transactionalSessions = new SessionService(
          new PostgresSessionRepository(transaction),
        );
        const createdSession = await transactionalSessions.create(
          userId,
          env.SESSION_TTL_HOURS * 60 * 60 * 1000,
        );
        const audit = new AuditService(new PostgresAuditSink(transaction));
        await audit.record({
          action: 'auth.login_succeeded',
          actor: { type: 'user', userId },
          correlationId: requestId,
          entityId: createdSession.sessionId,
          entityType: 'session',
          requestId,
          source: 'api',
        });

        return createdSession;
      });
    },
  };
  const supabaseAuth =
    env.SUPABASE_URL && env.SUPABASE_PUBLISHABLE_KEY
      ? new SupabaseAuthClient(env.SUPABASE_URL, env.SUPABASE_PUBLISHABLE_KEY)
      : undefined;
  const oauth = supabaseAuth
    ? {
        exchange: async (accessToken: string, requestId: string) => {
          const identity = await supabaseAuth.verifyAccessToken(accessToken);

          if (!identity) {
            const audit = new AuditService(new PostgresAuditSink(database.db));
            await audit.record({
              action: 'auth.oauth_failed',
              actor: { type: 'system' },
              correlationId: requestId,
              entityId: 'supabase',
              entityType: 'authentication',
              metadata: { reason: 'invalid_or_unverified_identity' },
              requestId,
              source: 'api',
            });
            return null;
          }

          return database.db.transaction(async (transaction) => {
            const identities = new PostgresOAuthIdentityRepository(transaction);
            const resolvedIdentity = await identities.resolveOrLink({
              email: identity.email,
              provider: 'supabase',
              providerSubject: identity.providerSubject,
            });
            const audit = new AuditService(new PostgresAuditSink(transaction));

            if (!resolvedIdentity) {
              await audit.record({
                action: 'auth.oauth_failed',
                actor: { type: 'system' },
                correlationId: requestId,
                entityId: identity.providerSubject,
                entityType: 'authentication',
                metadata: { reason: 'user_not_provisioned_or_identity_conflict' },
                requestId,
                source: 'api',
              });
              return null;
            }

            if (resolvedIdentity.linked) {
              await audit.record({
                action: 'auth.identity_linked',
                actor: { type: 'user', userId: resolvedIdentity.userId },
                after: { provider: 'supabase' },
                correlationId: requestId,
                entityId: identity.providerSubject,
                entityType: 'auth_identity',
                requestId,
                source: 'api',
              });
            }

            const transactionalSessions = new SessionService(
              new PostgresSessionRepository(transaction),
            );
            const createdSession = await transactionalSessions.create(
              resolvedIdentity.userId,
              env.SESSION_TTL_HOURS * 60 * 60 * 1000,
            );
            await audit.record({
              action: 'auth.login_succeeded',
              actor: { type: 'user', userId: resolvedIdentity.userId },
              correlationId: requestId,
              entityId: createdSession.sessionId,
              entityType: 'session',
              metadata: { authenticationProvider: 'supabase' },
              requestId,
              source: 'api',
            });

            return createdSession;
          });
        },
      }
    : undefined;
  // Public customer OAuth — deliberately a separate engine from `oauth` above, never sharing a
  // code path with it: this one always provisions on a new identity (resolveOrProvisionCustomer),
  // the staff one always rejects one (resolveOrLink). Same Supabase project (it supports many
  // audiences fine), same session/cookie mechanism, different provisioning rule.
  const customerOAuth = supabaseAuth
    ? {
        exchange: async (accessToken: string, requestId: string) => {
          const identity = await supabaseAuth.verifyAccessToken(accessToken);

          if (!identity) {
            const audit = new AuditService(new PostgresAuditSink(database.db));
            await audit.record({
              action: 'auth.customer_oauth_failed',
              actor: { type: 'system' },
              correlationId: requestId,
              entityId: 'supabase',
              entityType: 'authentication',
              metadata: { reason: 'invalid_or_unverified_identity' },
              requestId,
              source: 'api',
            });
            return null;
          }

          return database.db.transaction(async (transaction) => {
            const identities = new PostgresOAuthIdentityRepository(transaction);
            const resolved = await identities.resolveOrProvisionCustomer({
              email: identity.email,
              provider: 'supabase',
              providerSubject: identity.providerSubject,
            });
            const audit = new AuditService(new PostgresAuditSink(transaction));

            if (resolved.linked) {
              await audit.record({
                action: 'auth.customer_identity_linked',
                actor: { type: 'user', userId: resolved.userId },
                after: { customerId: resolved.customerId, provider: 'supabase' },
                correlationId: requestId,
                entityId: identity.providerSubject,
                entityType: 'auth_identity',
                requestId,
                source: 'api',
              });
            }

            const transactionalSessions = new SessionService(
              new PostgresSessionRepository(transaction),
            );
            const createdSession = await transactionalSessions.create(
              resolved.userId,
              env.SESSION_TTL_HOURS * 60 * 60 * 1000,
            );
            await audit.record({
              action: 'auth.customer_login_succeeded',
              actor: { type: 'user', userId: resolved.userId },
              correlationId: requestId,
              entityId: createdSession.sessionId,
              entityType: 'session',
              metadata: { authenticationProvider: 'supabase', customerId: resolved.customerId },
              requestId,
              source: 'api',
            });

            return createdSession;
          });
        },
      }
    : undefined;
  const customerLogin = new PostgresCustomerLoginService(database.db);

  /**
   * A proven address becomes a customer session through the same provisioning Google logins use:
   * resolveOrProvisionCustomer finds the existing customer by email or creates one, so someone who
   * signed in with Google before and now uses a link lands on the same ficha rather than a
   * duplicate. The provider is 'email' and the subject is the address itself, since the address is
   * exactly what the link proved.
   */
  const customerEmailLogin = (emailNormalized: string, requestId: string) =>
    database.db.transaction(async (transaction) => {
      const identities = new PostgresOAuthIdentityRepository(transaction);
      const resolved = await identities.resolveOrProvisionCustomer({
        email: emailNormalized,
        provider: 'email',
        providerSubject: emailNormalized,
      });

      const transactionalSessions = new SessionService(new PostgresSessionRepository(transaction));
      const createdSession = await transactionalSessions.create(
        resolved.userId,
        env.SESSION_TTL_HOURS * 60 * 60 * 1000,
      );

      const audit = new AuditService(new PostgresAuditSink(transaction));
      await audit.record({
        action: 'auth.customer_login_succeeded',
        actor: { type: 'user', userId: resolved.userId },
        correlationId: requestId,
        entityId: createdSession.sessionId,
        entityType: 'session',
        metadata: { authenticationProvider: 'email', customerId: resolved.customerId },
        requestId,
        source: 'api',
      });

      return createdSession;
    });

  const app = createApp({
    aiConfiguration,
    aiConversations: new PostgresAIConversationService(database.db),
    aiPrompts,
    aiTasks,
    appOrigin: env.APP_URL,
    accessTokens,
    auditQuery,
    assistant,
    surveys,
    backups,
    help,
    cms,
    ...(avatarStorage ? { avatarStorage } : {}),
    chat,
    chatRetentionDays: env.CHAT_RETENTION_DAYS,
    ...(env.CRON_SECRET ? { cronSecret: env.CRON_SECRET } : {}),
    ...(env.INBOUND_EMAIL_SECRET ? { inboundEmailSecret: env.INBOUND_EMAIL_SECRET } : {}),
    inboundEmails,
    databasePing: async () => {
      await pingDatabase(database.db);
    },
    system,
    accountSummary,
    ...(supabaseAuth
      ? {
          auditMirror: {
            lastMirroredAt: () => supabaseAuth.lastMirroredAt(),
            sync: () =>
              syncAuditMirror({
                batchSize: 500,
                fetchEvents: (since, limit) => system.auditEventsAfter(since, limit),
                lastMirroredAt: () => supabaseAuth.lastMirroredAt(),
                push: (events) => supabaseAuth.mirrorAuditEvents(events),
              }),
          },
          supabasePing: () => supabaseAuth.ping(),
          supabaseTouch: () => supabaseAuth.touch(),
        }
      : {}),
    cookieSameSite: env.SESSION_COOKIE_SAME_SITE,
    credentials,
    delivery,
    geography,
    emailSender,
    integrationCredentials,
    logger,
    messaging,
    ...(oauth ? { oauth } : {}),
    ...(customerOAuth ? { customerOAuth } : {}),
    calendar,
    feed,
    appearance,
    passwordReset,
    dashboardLayout,
    userProvisioner,
    customerEmailLogin,
    customerLogin,
    operations,
    payments,
    sessions,
    secureCookies: env.NODE_ENV === 'production',
    userAdmin,
    users: userDirectory,
    version: options.version,
  });

  return { ...database, app, env, logger };
}
