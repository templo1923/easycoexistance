CREATE TABLE "openbsp_sessions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"account_id" uuid NOT NULL,
	"tenant_id" uuid,
	"onboarding_link_id" uuid,
	"connection_id" uuid,
	"token_id" text NOT NULL,
	"service" text DEFAULT 'whatsapp' NOT NULL,
	"external_ref" text NOT NULL,
	"label" text,
	"webhook_url" text,
	"verify_token_enc" text,
	"verify_token_hash" text,
	"address" text,
	"expires_at" timestamp with time zone NOT NULL,
	"claimed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "openbsp_sessions_token_id_unique" UNIQUE("token_id")
);
--> statement-breakpoint
ALTER TABLE "connections" ALTER COLUMN "easy_connection_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "connections" ADD COLUMN "provider" text DEFAULT 'easy' NOT NULL;--> statement-breakpoint
ALTER TABLE "connections" ADD COLUMN "openbsp_address" text;--> statement-breakpoint
ALTER TABLE "connections" ADD COLUMN "openbsp_service" text;--> statement-breakpoint
ALTER TABLE "onboarding_links" ADD COLUMN "provider" text DEFAULT 'easy' NOT NULL;--> statement-breakpoint
ALTER TABLE "openbsp_sessions" ADD CONSTRAINT "openbsp_sessions_account_id_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."accounts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "openbsp_sessions" ADD CONSTRAINT "openbsp_sessions_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "openbsp_sessions" ADD CONSTRAINT "openbsp_sessions_onboarding_link_id_onboarding_links_id_fk" FOREIGN KEY ("onboarding_link_id") REFERENCES "public"."onboarding_links"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "openbsp_sessions" ADD CONSTRAINT "openbsp_sessions_connection_id_connections_id_fk" FOREIGN KEY ("connection_id") REFERENCES "public"."connections"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "openbsp_sessions_account_idx" ON "openbsp_sessions" USING btree ("account_id","created_at");--> statement-breakpoint
CREATE INDEX "openbsp_sessions_verify_idx" ON "openbsp_sessions" USING btree ("verify_token_hash");--> statement-breakpoint
CREATE UNIQUE INDEX "connections_openbsp_address_idx" ON "connections" USING btree ("openbsp_service","openbsp_address");