ALTER TABLE "connections" ADD COLUMN "webhook_secret_enc" text;--> statement-breakpoint
ALTER TABLE "connections" ADD COLUMN "inbound_forward_url" text;--> statement-breakpoint
ALTER TABLE "connections" ADD COLUMN "inbound_forward_secret_enc" text;