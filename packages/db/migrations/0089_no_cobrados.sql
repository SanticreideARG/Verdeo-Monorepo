CREATE TABLE "receivable_writeoff_reasons" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"label" text NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "receivable_writeoff_reasons_label_check" CHECK (length(trim("receivable_writeoff_reasons"."label")) between 1 and 60)
);
--> statement-breakpoint
CREATE TABLE "receivable_writeoffs" (
	"order_id" uuid PRIMARY KEY NOT NULL,
	"reason_id" uuid,
	"reason" text NOT NULL,
	"note" text,
	"created_by_user_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "receivable_writeoffs_reason_check" CHECK (length(trim("receivable_writeoffs"."reason")) between 1 and 60),
	CONSTRAINT "receivable_writeoffs_note_check" CHECK ("receivable_writeoffs"."note" is null or length("receivable_writeoffs"."note") <= 500)
);
--> statement-breakpoint
CREATE TABLE "site_receivable_settings" (
	"operating_site_id" uuid PRIMARY KEY NOT NULL,
	"count_from_cycle_id" uuid,
	"debt_after_days" integer,
	"alert_days_before_close" integer DEFAULT 2 NOT NULL,
	"alert_includes_cash" boolean DEFAULT false NOT NULL,
	"old_debt_weeks" integer DEFAULT 6 NOT NULL,
	"reminder_template" text,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "site_receivable_settings_numbers_check" CHECK (("site_receivable_settings"."debt_after_days" is null or "site_receivable_settings"."debt_after_days" between 0 and 120) and "site_receivable_settings"."alert_days_before_close" between 0 and 14 and "site_receivable_settings"."old_debt_weeks" between 1 and 104),
	CONSTRAINT "site_receivable_settings_template_check" CHECK ("site_receivable_settings"."reminder_template" is null or length("site_receivable_settings"."reminder_template") <= 1000)
);
--> statement-breakpoint
ALTER TABLE "receivable_writeoffs" ADD CONSTRAINT "receivable_writeoffs_order_id_orders_id_fk" FOREIGN KEY ("order_id") REFERENCES "public"."orders"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "receivable_writeoffs" ADD CONSTRAINT "receivable_writeoffs_reason_id_receivable_writeoff_reasons_id_fk" FOREIGN KEY ("reason_id") REFERENCES "public"."receivable_writeoff_reasons"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "receivable_writeoffs" ADD CONSTRAINT "receivable_writeoffs_created_by_user_id_users_id_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "site_receivable_settings" ADD CONSTRAINT "site_receivable_settings_operating_site_id_operating_sites_id_fk" FOREIGN KEY ("operating_site_id") REFERENCES "public"."operating_sites"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "site_receivable_settings" ADD CONSTRAINT "site_receivable_settings_count_from_cycle_id_sales_cycles_id_fk" FOREIGN KEY ("count_from_cycle_id") REFERENCES "public"."sales_cycles"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "receivable_writeoff_reasons_label_unique" ON "receivable_writeoff_reasons" USING btree ("label");--> statement-breakpoint
INSERT INTO "receivable_writeoff_reasons" ("label", "sort_order") VALUES ('Período de prueba', 1), ('Incobrable', 2), ('Condonado / regalo', 3), ('Cobrado por fuera del sistema', 4), ('Error de carga', 5) ON CONFLICT DO NOTHING;
