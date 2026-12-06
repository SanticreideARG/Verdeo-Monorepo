import { and, count, eq, gte, max, min } from 'drizzle-orm';

import type { Database } from '../index.js';
import {
  auditEvents,
  authIdentities,
  roles,
  staffMessages,
  userRoles,
  users,
} from '../schema/index.js';

export interface AccountSummary {
  /** Cuántas acciones quedaron en la auditoría a su nombre: en total y en los últimos 30 días. */
  actions: { last30Days: number; total: number };
  /** La primera y la última vez que hizo algo que quedó registrado. */
  firstActionAt: Date | null;
  joinedAt: Date;
  lastActionAt: Date | null;
  /** Mensajes que mandó por el chat del equipo. */
  messagesSent: number;
  /** Pedidos que cargó a mano. */
  ordersCreated: number;
  roles: string[];
  /** Cómo puede entrar: "password", "google", … */
  signInMethods: string[];
}

/**
 * "Mi perfil" (2026-12-05): lo que se cuenta de una cuenta, sin tocar nada. Todo sale de tablas que
 * ya existen (usuarios, roles, identidades, auditoría y chat); no hay contadores aparte que se
 * puedan desincronizar.
 */
export class PostgresAccountSummaryService {
  public constructor(private readonly database: Database) {}

  public async forUser(userId: string, now = new Date()): Promise<AccountSummary | null> {
    const [user] = await this.database
      .select({ createdAt: users.createdAt })
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);
    if (!user) return null;

    const since = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
    const [roleRows, identityRows, actionTotals, recentActions, createdOrders, messages] =
      await Promise.all([
        this.database
          .select({ name: roles.name })
          .from(userRoles)
          .innerJoin(roles, eq(roles.id, userRoles.roleId))
          .where(eq(userRoles.userId, userId))
          .orderBy(roles.name),
        this.database
          .selectDistinct({ provider: authIdentities.provider })
          .from(authIdentities)
          .where(eq(authIdentities.userId, userId)),
        this.database
          .select({
            first: min(auditEvents.occurredAt),
            last: max(auditEvents.occurredAt),
            total: count(),
          })
          .from(auditEvents)
          .where(eq(auditEvents.actorUserId, userId)),
        this.database
          .select({ total: count() })
          .from(auditEvents)
          .where(and(eq(auditEvents.actorUserId, userId), gte(auditEvents.occurredAt, since))),
        this.database
          .select({ total: count() })
          .from(auditEvents)
          .where(and(eq(auditEvents.actorUserId, userId), eq(auditEvents.action, 'order.created'))),
        this.database
          .select({ total: count() })
          .from(staffMessages)
          .where(eq(staffMessages.authorUserId, userId)),
      ]);

    const when = (value: Date | string | null | undefined) => (value ? new Date(value) : null);
    return {
      actions: {
        last30Days: Number(recentActions[0]?.total ?? 0),
        total: Number(actionTotals[0]?.total ?? 0),
      },
      firstActionAt: when(actionTotals[0]?.first),
      joinedAt: user.createdAt,
      lastActionAt: when(actionTotals[0]?.last),
      messagesSent: Number(messages[0]?.total ?? 0),
      ordersCreated: Number(createdOrders[0]?.total ?? 0),
      roles: roleRows.map((row) => row.name),
      signInMethods: identityRows.map((row) => row.provider).sort(),
    };
  }
}
