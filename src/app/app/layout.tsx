import { isAdmin, requireAccount } from "@/lib/auth";
import { AppShell } from "./shell";

export default async function PanelLayout({ children }: { children: React.ReactNode }) {
  let admin = false;
  let email: string | null = null;
  try {
    const account = await requireAccount();
    admin = isAdmin(account);
    email = account.email;
  } catch {}

  return (
    <AppShell admin={admin} email={email}>
      {children}
    </AppShell>
  );
}
