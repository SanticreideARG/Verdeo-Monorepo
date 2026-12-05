/**
 * Escribe sólo los artículos de ayuda.
 *
 * `seed.ts` también toca permisos, roles y concesiones. Correrlo en producción para corregir un
 * texto de ayuda arriesga pisar configuración que alguien ajustó a mano, así que esta parte se
 * puede aplicar sola.
 *
 * Es un upsert por `key`: reescribe el texto de los que ya están y agrega los nuevos. Un artículo
 * que alguien editó desde la pantalla de Ayuda vuelve al texto de fábrica, que es lo que se quiere
 * cuando lo que cambió es la app.
 */
import { inArray } from 'drizzle-orm';

import { createDatabase } from './index.js';
import { DEFAULT_HELP_ARTICLES, RETIRED_HELP_ARTICLE_KEYS } from './help-articles.js';
import { helpArticles } from './schema/index.js';
import { requireDatabaseUrl } from './require-database-url.js';

const databaseUrl = requireDatabaseUrl('db:seed-help');

const { client, db } = createDatabase(databaseUrl);

try {
  for (const article of DEFAULT_HELP_ARTICLES) {
    await db
      .insert(helpArticles)
      .values(article)
      .onConflictDoUpdate({
        set: {
          active: true,
          body: article.body,
          category: article.category,
          ordinal: article.ordinal,
          requiredPermission: article.requiredPermission ?? null,
          title: article.title,
          updatedAt: new Date(),
        },
        target: helpArticles.key,
      });
  }
  // Lo que explicaba algo que ya no está se apaga, para que la Ayuda no mande a buscarlo.
  if (RETIRED_HELP_ARTICLE_KEYS.length) {
    await db
      .update(helpArticles)
      .set({ active: false, updatedAt: new Date() })
      .where(inArray(helpArticles.key, [...RETIRED_HELP_ARTICLE_KEYS]));
  }
  console.log(`Artículos de ayuda escritos: ${String(DEFAULT_HELP_ARTICLES.length)}`);
} finally {
  await client.end();
}
