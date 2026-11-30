import { isAdminUser, useAuth } from "@/src/contexts/AuthContext";
import { useRouter, useSegments } from "expo-router";
import { useEffect } from "react";

// Admin usa o app só para os avisos: qualquer outra tela de aluno volta para /admin.
const ADMIN_ALLOWED = new Set(["admin", "verify", "privacy-policy", "terms", "onboarding", "login"]);

export function AdminRouteGuard() {
  const { user, isLoading } = useAuth();
  const segments = useSegments();
  const router = useRouter();
  const first = segments[0] as string | undefined;

  useEffect(() => {
    if (isLoading || !isAdminUser(user)) return;
    // Raiz (splash) decide a tela sozinha.
    if (!first || ADMIN_ALLOWED.has(first)) return;
    router.replace("/admin");
  }, [isLoading, user, first, router]);

  return null;
}
