import { useEffect, useRef, useState } from 'react';
import { Link, Navigate, Route, Routes, useLocation } from 'react-router-dom';

import { SettingsGate } from '../components/SettingsGate.js';
import { LocationWizardPage } from './LocationWizardPage.js';
import { SettingsHomePage } from './SettingsHomePage.js';

import { useOperatingSiteId } from '../lib/useOperatingSite.js';

import { CmsSection, type PageSection } from '../components/CmsSections.js';
import { LandingAssistant } from '../components/LandingAssistant.js';
import { RouteErrorBoundary } from '../components/RouteErrorBoundary.js';
import { apiRequest } from '../lib/api.js';
import { AccessTokenLoginPage } from './AccessTokenLoginPage.js';
import { AppearanceSettingsPage } from './AppearanceSettingsPage.js';
import { AssistantSettingsPage } from './AssistantSettingsPage.js';
import { AIProvidersPage } from './AIProvidersPage.js';
import { AIWorkbenchPage } from './AIWorkbenchPage.js';
import { CmsPagesAdminPage } from './CmsPagesAdminPage.js';
import { CustomerAccountPage } from './CustomerAccountPage.js';
import { DashboardPage } from './DashboardPage.js';
import { ChatLinksPage } from './ChatLinksPage.js';
import { MessageTemplatesPage } from './MessageTemplatesPage.js';
import { NoticesPage } from './NoticesPage.js';
import { ReceivablesPage } from './ReceivablesPage.js';
import { ReceivablesSettingsPage } from './ReceivablesSettingsPage.js';
import { ChatPage } from './ChatPage.js';
import { CustomersPage } from './CustomersPage.js';
import { DeliverySheetPage } from './DeliverySheetPage.js';
import { AuditLogPage } from './AuditLogPage.js';
import { ArchivedCustomersPage } from './ArchivedCustomersPage.js';
import { SystemPage } from './SystemPage.js';
import { AddressSettingsPage } from './AddressSettingsPage.js';
import { DeliverySettingsPage } from './DeliverySettingsPage.js';
import { TagsSettingsPage } from './TagsSettingsPage.js';
import { BackupsPage } from './BackupsPage.js';
import { GeographySettingsPage } from './GeographySettingsPage.js';
import { MenuCatalogSettingsPage } from './MenuCatalogSettingsPage.js';
import { HelpPage } from './HelpPage.js';
import { KitchenPage } from './KitchenPage.js';
import { PrivacyPolicyPage } from './PrivacyPolicyPage.js';
import { TermsPage } from './TermsPage.js';
import { LabelsPage } from './LabelsPage.js';
import { LabelsStudioPage } from './LabelsStudioPage.js';
import { BrandLoading } from '../components/BrandLoading.js';
import { CalendarPage } from './CalendarPage.js';
import { EmailSettingsPage } from './EmailSettingsPage.js';
import { PaymentMethodsSettingsPage } from './PaymentMethodsSettingsPage.js';
import { LoginPage } from './LoginPage.js';
import { PasswordResetPage } from './PasswordResetPage.js';
import { MenuBuilderPage } from './MenuBuilderPage.js';
import { MenusPage } from './MenusPage.js';
import { PublicMenu } from '../components/PublicMenu.js';
import { PriceByLocationPage } from './PriceByLocationPage.js';
import { MessagingAccountsPage } from './MessagingAccountsPage.js';
import { MessagingInboxPage } from './MessagingInboxPage.js';
import { OAuthCallbackPage } from './OAuthCallbackPage.js';
import { OrderDetailPage } from './OrderDetailPage.js';
import { OrderIntakePage } from './OrderIntakePage.js';
import { ProfilePage } from './ProfilePage.js';
import { PublicOrderPage } from './PublicOrderPage.js';
import { PublicSurveyPage } from './PublicSurveyPage.js';
import { RoutesPage } from './RoutesPage.js';
import { SurveyResultsPage } from './SurveyResultsPage.js';
import { SurveysPage } from './SurveysPage.js';
import { TrackOrderPage } from './TrackOrderPage.js';
import { UsersAdminPage } from './UsersAdminPage.js';
import { StatsPage } from './StatsPage.js';
import { StatsReportsPage } from './StatsReportsPage.js';

function BrandMark() {
  return (
    <Link className="brand" to="/" aria-label="Verdeo, inicio">
      <img className="brand-icon" src="/brand/verdeo-icon-128.webp" alt="" width="36" height="36" />
      verdeo<span>.</span>
    </Link>
  );
}

// Anchor links to whichever CMS section on "/" set that anchorId (see SectionFields' "Ancla para
// el navbar" field) — same pattern as verdeo.com.ar's single-page nav (INICIO/MENÚS/NOSOTROS/
// PRECIOS/CONTACTO scrolling within one page), generalized instead of hardcoded to those four so
// any published section can opt into a nav slot.
const PUBLIC_ANCHOR_LINKS = [
  { href: '/#section-menu', label: 'Menús' },
  { href: '/#section-nosotros', label: 'Nosotros' },
  { href: '/#section-precios', label: 'Precios y pedido' },
  { href: '/#section-contact', label: 'Contacto' },
] as const;

/** Lo que una persona hace con su propio pedido. Se muestra inline en escritorio y en el menú. */
const PUBLIC_ACCOUNT_LINKS = [
  { href: '/seguimiento', label: 'Seguir mi pedido' },
  { href: '/mi-cuenta', label: 'Mi cuenta' },
] as const;

/**
 * El pie tiene un solo trabajo: el ingreso del equipo.
 *
 * Los enlaces de cliente que vivían acá se mudaron al menú de la barra, que es donde alguien los
 * busca. Queda esto, que no puede ir en la barra sin volverse visible para todo el mundo, y que en
 * la PWA instalada —sin barra de direcciones— es la única forma de llegar a `/login`.
 *
 * No está escondido detrás de un gesto secreto, y es deliberado: un triple toque en el logo sería
 * indescubrible justo para quien lo necesita, imposible con un lector de pantalla, y no agregaría
 * seguridad — lo que protege `/login` es la contraseña, no que cueste encontrarlo. La discreción es
 * de ubicación y de peso visual, más `nofollow` para que no lo indexen.
 */
function PublicFooter() {
  return (
    <footer className="public-footer">
      <div className="public-footer-inner">
        <p className="public-footer-brand">
          Verdeo SCA <span>· comidas listas para tu semana</span>
        </p>

        {/* En el pie de todas las páginas públicas: un revisor de Google tiene que poder llegar a
            la política desde el sitio, no sólo por la URL directa. */}
        <nav aria-label="Legales" className="public-footer-legal">
          <Link to="/privacidad">Política de privacidad</Link>
          <Link to="/terminos">Términos y condiciones</Link>
        </nav>

        <nav aria-label="Equipo" className="public-footer-staff">
          <Link rel="nofollow" to="/login">
            Acceso del equipo
          </Link>
        </nav>
      </div>
    </footer>
  );
}

function PublicLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-white text-ink">
      <header className="public-header">
        <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-3 px-5 py-5 sm:px-8">
          <BrandMark />
          <nav className="flex flex-wrap items-center gap-1" aria-label="Secciones">
            {PUBLIC_ANCHOR_LINKS.map((link) => (
              <a className="nav-link hidden lg:inline-flex" href={link.href} key={link.href}>
                {link.label}
              </a>
            ))}
          </nav>
          <nav className="flex items-center gap-2" aria-label="Cuenta">
            {PUBLIC_ACCOUNT_LINKS.map((link) => (
              <Link className="nav-link hidden lg:inline-flex" key={link.href} to={link.href}>
                {link.label}
              </Link>
            ))}
            <Link className="button button-primary" to="/pedido">
              Hacer un pedido
            </Link>
            {/* Debajo de 1024px los enlaces de arriba se esconden y esta es su única puerta. */}
            <PublicMenu account={PUBLIC_ACCOUNT_LINKS} sections={PUBLIC_ANCHOR_LINKS} />
          </nav>
        </div>
      </header>
      {children}
      <PublicFooter />
    </div>
  );
}

/** The original hand-built landing content — kept as the fallback for when nobody has published a
 * CMS "home" page yet, so shipping the CMS never blanks the live site. Once an admin creates and
 * publishes /app/contenidos → "home", CmsHomePage renders that instead. */
function DefaultHomeContent() {
  return (
    <>
      <section className="mx-auto grid w-full max-w-6xl gap-10 px-5 pb-16 pt-10 sm:px-8 lg:grid-cols-[1.05fr_0.95fr] lg:items-center lg:py-24">
        <div>
          <p className="eyebrow">Comidas listas para tu semana</p>
          <h1 className="mt-5 max-w-2xl text-5xl font-semibold leading-[0.98] tracking-[-0.045em] sm:text-7xl">
            Comer rico y bien puede ser simple.
          </h1>
          <p className="mt-6 max-w-xl text-lg leading-8 text-ink-muted">
            Elegí tu variedad, armá tu semana y recibí cinco comidas prácticas, cuidadas y llenas de
            sabor.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link className="button button-primary button-large" to="/pedido">
              Ver menú semanal
            </Link>
            <a className="button button-secondary button-large" href="#como-funciona">
              Cómo funciona
            </a>
          </div>
        </div>

        <div className="food-card" role="img" aria-label="Plato saludable de Verdeo">
          <div className="food-card-glow" />
          <div className="plate">
            <div className="plate-leaf plate-leaf-one" />
            <div className="plate-leaf plate-leaf-two" />
            <div className="plate-center">5</div>
          </div>
          <div className="food-caption">
            <span>Una unidad</span>
            <strong>Cinco comidas</strong>
          </div>
        </div>
      </section>

      <section id="como-funciona" className="border-y border-forest/10 bg-white/60">
        <div className="mx-auto grid w-full max-w-6xl gap-8 px-5 py-14 sm:grid-cols-3 sm:px-8">
          {[
            ['01', 'Elegí', 'Encontrá la variedad y el tamaño que mejor acompañan tu semana.'],
            ['02', 'Coordinamos', 'Confirmamos tu pedido, dirección y disponibilidad de entrega.'],
            ['03', 'Disfrutá', 'Recibí cinco comidas listas para resolver tus días.'],
          ].map(([number, title, copy]) => (
            <article key={number} className="step-card">
              <span>{number}</span>
              <h2>{title}</h2>
              <p>{copy}</p>
            </article>
          ))}
        </div>
      </section>
    </>
  );
}

/**
 * "Loading" is its own state, distinct from "loaded and empty".
 *
 * Collapsing the two made the fallback render for the length of the fetch, so every visit flashed
 * the hand-built landing before the published one replaced it. The fallback is for the case where
 * nobody has published a page — not for the moment before we know.
 */
type HomeContent =
  { status: 'loading' } | { sections: PageSection[]; status: 'published' } | { status: 'fallback' };

function HomePage() {
  const [content, setContent] = useState<HomeContent>({ status: 'loading' });
  const mainRef = useRef<HTMLElement>(null);
  const ready = content.status !== 'loading';

  /*
   * El movimiento de la portada (MOVIMIENTO_PLAN.md) se baja aparte y recién con la página ya
   * dibujada: no demora la primera pintura y no viaja a ninguna otra pantalla.
   */
  useEffect(() => {
    const root = mainRef.current;
    if (!ready || !root) return;
    let stop: (() => void) | undefined;
    let active = true;
    void import('../lib/publicMotion.js')
      .then(({ startPublicMotion }) => {
        if (active) stop = startPublicMotion(root);
      })
      .catch(() => undefined);
    return () => {
      active = false;
      stop?.();
    };
  }, [ready]);

  useEffect(() => {
    let active = true;
    void apiRequest('/api/v1/public/pages/home')
      .then(async (response) => {
        if (!active) return;
        if (!response.ok) {
          setContent({ status: 'fallback' });
          return;
        }
        const body = (await response.json()) as { sections: PageSection[] };
        if (!active) return;
        setContent(
          body.sections.length > 0
            ? { sections: body.sections, status: 'published' }
            : { status: 'fallback' },
        );
      })
      // A failed fetch still has to resolve to something, or the page would stay blank forever.
      .catch(() => {
        if (active) setContent({ status: 'fallback' });
      });
    return () => {
      active = false;
    };
  }, []);

  // Rendered outside PublicLayout: a header sitting above a blank page is the abrupt part, and the
  // night ground underneath matches the hero that replaces it.
  if (content.status === 'loading') return <BrandLoading />;

  return (
    <PublicLayout>
      <main ref={mainRef}>
        {content.status === 'published'
          ? content.sections.map((section) => <CmsSection key={section.id} section={section} />)
          : null}
        {content.status === 'fallback' ? <DefaultHomeContent /> : null}
      </main>
      {/*
       * Sólo en la landing por ahora. En "/pedido" competiría con el formulario, que es
       * exactamente adonde el asistente manda a la gente; ponerlo ahí sería interrumpir la acción
       * que se estaba tratando de provocar. Extenderlo después es mover esta línea.
       */}
      <LandingAssistant />
    </PublicLayout>
  );
}

function PlaceholderPage({ title, copy }: { title: string; copy: string }) {
  return (
    <PublicLayout>
      <main className="mx-auto w-full max-w-3xl px-5 py-20 text-center sm:px-8">
        <p className="eyebrow">Verdeo SCA</p>
        <h1 className="mt-4 text-4xl font-semibold tracking-tight sm:text-5xl">{title}</h1>
        <p className="mx-auto mt-5 max-w-xl text-lg leading-8 text-ink-muted">{copy}</p>
        <Link className="button button-secondary button-large mt-8" to="/">
          Volver al inicio
        </Link>
      </main>
    </PublicLayout>
  );
}

export function App() {
  /*
   * Cambiar de ciudad vuelve a montar la pantalla en curso.
   *
   * El `key` es todo el mecanismo: React desmonta lo que había y monta una pantalla nueva, que pide
   * sus datos con la ciudad nueva. Antes esto era un `window.location.reload()` por la misma razón
   * —ninguna vista puede quedar mostrando datos de una ciudad bajo el rótulo de otra— y costaba un
   * segundo largo, el scroll y el formulario a medio llenar. Esto cuesta un pedido de datos.
   *
   * Se pierde igual lo que había en pantalla, y eso es deliberado: un formulario a medio llenar con
   * un cliente de Neuquén no se puede guardar como pedido de Mendoza.
   */
  const operatingSiteId = useOperatingSiteId();
  const location = useLocation();

  return (
    // La pantalla de error se reinicia al cambiar de ruta: una pantalla rota no rompe la siguiente.
    <RouteErrorBoundary key={location.pathname}>
      <Routes key={operatingSiteId ?? 'global'}>
        <Route path="/" element={<HomePage />} />
        <Route path="/pedido" element={<PublicOrderPage />} />
        <Route path="/seguimiento" element={<TrackOrderPage />} />
        {/*
         * Los dos documentos legales, como rutas propias y públicas.
         *
         * Google verifica la pantalla de consentimiento de OAuth abriendo estas URLs sin sesión, desde
         * afuera: tienen que responder siempre, en este dominio, sin login de por medio.
         */}
        <Route path="/privacidad" element={<PrivacyPolicyPage />} />
        <Route path="/terminos" element={<TermsPage />} />
        <Route path="/public/survey/:token" element={<PublicSurveyPage />} />
        {/* El enlace compartido: corto, para que entre en un mensaje sin ocupar tres renglones. */}
        <Route path="/encuesta/:token" element={<PublicSurveyPage variant="enlace" />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/acceso" element={<AccessTokenLoginPage />} />
        <Route path="/recuperar" element={<PasswordResetPage />} />
        <Route path="/mi-cuenta" element={<CustomerAccountPage />} />
        <Route path="/auth/callback" element={<OAuthCallbackPage />} />
        <Route path="/app" element={<DashboardPage />} />
        <Route path="/app/clientes" element={<CustomersPage />} />
        {/* El asistente de ubicaciones. Todavía sin lugar en el menú: se entra desde el tablero. */}
        <Route path="/app/ubicaciones" element={<LocationWizardPage />} />
        <Route path="/app/encuestas" element={<SurveysPage />} />
        <Route path="/app/encuestas/:id/resultados" element={<SurveyResultsPage />} />
        {/* La pantalla de tomar pedidos se fusionó con la de verlos: la ruta vieja redirige para
          que los enlaces guardados y las tarjetas de chat sigan llevando a algún lado. */}
        <Route path="/app/pedidos/nuevo" element={<Navigate replace to="/app/pedidos" />} />
        <Route path="/app/pedidos/:id" element={<OrderDetailPage />} />
        <Route path="/app/pedidos" element={<OrderIntakePage />} />
        <Route path="/app/por-cobrar" element={<ReceivablesPage />} />
        <Route path="/app/menus/nuevo" element={<MenuBuilderPage />} />
        <Route path="/app/menus/:id/editar" element={<MenuBuilderPage />} />
        <Route path="/app/menus" element={<MenusPage />} />
        <Route path="/app/menus/precios" element={<PriceByLocationPage />} />
        <Route path="/app/cocina" element={<KitchenPage />} />
        {/* El inicio del Panel de control: en el teléfono, el índice de secciones; en escritorio,
          vuelve a la última sección abierta. */}
        <Route
          path="/app/ajustes"
          element={
            <SettingsGate>
              <SettingsHomePage />
            </SettingsGate>
          }
        />
        <Route
          path="/app/ia"
          element={
            <SettingsGate>
              <AIProvidersPage />
            </SettingsGate>
          }
        />
        <Route path="/app/ia/workbench" element={<AIWorkbenchPage />} />
        <Route path="/app/chat" element={<ChatPage />} />
        <Route path="/app/mensajes" element={<MessagingInboxPage />} />
        <Route path="/app/avisos" element={<NoticesPage />} />
        <Route
          path="/app/ajustes/plantillas"
          element={
            <SettingsGate>
              <MessageTemplatesPage />
            </SettingsGate>
          }
        />
        <Route
          path="/app/ajustes/mensajes"
          element={
            <SettingsGate>
              <MessagingAccountsPage />
            </SettingsGate>
          }
        />
        <Route path="/app/reparto/rutas" element={<RoutesPage />} />
        {/* El sitio de reparto: sin sesión, la credencial es el enlace. Reemplaza a `/delivery`,
          que necesitaba una cuenta de repartidor. */}
        <Route path="/reparto/:token" element={<DeliverySheetPage />} />
        <Route path="/app/perfil" element={<ProfilePage />} />
        <Route
          path="/app/usuarios"
          element={
            <SettingsGate>
              <UsersAdminPage />
            </SettingsGate>
          }
        />
        <Route path="/app/estadisticas" element={<StatsPage />} />
        <Route path="/app/estadisticas/reportes" element={<StatsReportsPage />} />
        <Route
          path="/app/contenidos"
          element={
            <SettingsGate>
              <CmsPagesAdminPage />
            </SettingsGate>
          }
        />
        <Route
          path="/app/ajustes/zonas"
          element={
            <SettingsGate>
              <GeographySettingsPage />
            </SettingsGate>
          }
        />
        <Route
          path="/app/ajustes/menu"
          element={
            <SettingsGate>
              <MenuCatalogSettingsPage />
            </SettingsGate>
          }
        />
        {/* Etiquetas dejó de ser una pestaña de Ajustes: el formato y la generación viven juntos en su
          propia sección. La ruta vieja redirige. */}
        <Route path="/app/ajustes/etiquetas" element={<Navigate replace to="/app/etiquetas" />} />
        <Route path="/app/etiquetas" element={<LabelsStudioPage />} />
        {/* Etiquetas 2.0: el generador anterior queda archivado, andando, por si hace falta. */}
        <Route path="/app/etiquetas/clasico" element={<LabelsPage />} />
        <Route path="/app/calendario" element={<CalendarPage />} />
        <Route
          path="/app/ajustes/correo"
          element={
            <SettingsGate>
              <EmailSettingsPage />
            </SettingsGate>
          }
        />
        <Route path="/app/ajustes/apariencia" element={<AppearanceSettingsPage />} />
        <Route
          path="/app/ajustes/asistente"
          element={
            <SettingsGate>
              <AssistantSettingsPage />
            </SettingsGate>
          }
        />
        <Route
          path="/app/ajustes/cobros"
          element={
            <SettingsGate>
              <ReceivablesSettingsPage />
            </SettingsGate>
          }
        />
        <Route
          path="/app/ajustes/pagos"
          element={
            <SettingsGate>
              <PaymentMethodsSettingsPage />
            </SettingsGate>
          }
        />
        <Route
          path="/app/auditoria"
          element={
            <SettingsGate>
              <AuditLogPage />
            </SettingsGate>
          }
        />
        <Route
          path="/app/ajustes/clientes-archivados"
          element={
            <SettingsGate>
              <ArchivedCustomersPage />
            </SettingsGate>
          }
        />
        <Route
          path="/app/sistema"
          element={
            <SettingsGate>
              <SystemPage />
            </SettingsGate>
          }
        />
        <Route
          path="/app/ajustes/direcciones"
          element={
            <SettingsGate>
              <AddressSettingsPage />
            </SettingsGate>
          }
        />
        <Route
          path="/app/ajustes/tags"
          element={
            <SettingsGate>
              <TagsSettingsPage />
            </SettingsGate>
          }
        />
        <Route
          path="/app/ajustes/reparto"
          element={
            <SettingsGate>
              <DeliverySettingsPage />
            </SettingsGate>
          }
        />
        <Route
          path="/app/respaldos"
          element={
            <SettingsGate>
              <BackupsPage />
            </SettingsGate>
          }
        />
        <Route
          path="/app/ajustes/chat"
          element={
            <SettingsGate>
              <ChatLinksPage />
            </SettingsGate>
          }
        />
        <Route path="/app/ayuda" element={<HelpPage />} />
        <Route
          path="*"
          element={
            <PlaceholderPage
              title="No encontramos esa página"
              copy="Revisá el enlace o volvé al inicio."
            />
          }
        />
      </Routes>
    </RouteErrorBoundary>
  );
}
