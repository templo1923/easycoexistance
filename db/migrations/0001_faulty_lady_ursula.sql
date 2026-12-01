DROP INDEX "accounts_owner_idx";--> statement-breakpoint
CREATE UNIQUE INDEX "accounts_owner_uidx" ON "accounts" USING btree ("owner_user_id");