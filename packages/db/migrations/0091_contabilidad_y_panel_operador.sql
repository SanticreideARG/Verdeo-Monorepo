-- Contabilidad (antes "Estadísticas") sólo para superusuarios, y Panel de control para el operador
-- (2026-12-08). Los permisos se conceden a mano desde la pantalla de roles, así que lo que hay en
-- producción puede no ser lo de `role-defaults.ts`: esto lo deja como se decidió.

-- 1. Ningún rol que no sea superadmin ve Contabilidad.
DELETE FROM "role_permissions"
WHERE "permission_id" IN (SELECT "id" FROM "permissions" WHERE "key" = 'stats.read')
  AND "role_id" IN (SELECT "id" FROM "roles" WHERE "key" <> 'superadmin');
--> statement-breakpoint
-- 2. Ni una excepción por persona que se la conceda a alguien que no es superadmin.
DELETE FROM "user_permission_overrides"
WHERE "effect" <> 'deny'
  AND "permission_id" IN (SELECT "id" FROM "permissions" WHERE "key" = 'stats.read')
  AND "user_id" NOT IN (
    SELECT "user_roles"."user_id"
    FROM "user_roles"
    JOIN "roles" ON "roles"."id" = "user_roles"."role_id"
    WHERE "roles"."key" = 'superadmin'
  );
--> statement-breakpoint
-- 3. El operador entra al Panel de control; adentro ve sólo lo que sus permisos alcanzan.
INSERT INTO "role_permissions" ("role_id", "permission_id")
SELECT "roles"."id", "permissions"."id"
FROM "roles", "permissions"
WHERE "roles"."key" = 'operador' AND "permissions"."key" = 'settings.access'
ON CONFLICT DO NOTHING;
