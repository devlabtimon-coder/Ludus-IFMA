import type { Router } from "expo-router";

let routerRef: Router | null = null;

export function setRouter(router: Router) {
  routerRef = router;
}

// Tela do código de e-mail. `send` pede para a tela enviar o código ao abrir.
export function goToVerify(params?: { email?: string; send?: boolean }) {
  if (!routerRef) return;

  routerRef.replace({
    pathname: "/verify",
    params: {
      ...(params?.email ? { email: params.email } : {}),
      ...(params?.send ? { send: "1" } : {}),
    },
  });
}

export function goToRoute(pathname: string, params?: Record<string, any>) {
  if (!routerRef) return;
  routerRef.push({ pathname: pathname as any, params: params ?? {} } as any);
}

// Leva para uma rota limpando a pilha: o gesto de voltar não volta às telas
// anteriores (usado quando a sessão termina sem o usuário pedir).
export function resetTo(pathname: string) {
  if (!routerRef) return;
  if (routerRef.canDismiss()) routerRef.dismissAll();
  routerRef.replace(pathname as any);
}

// Abre uma rota já pronta (pode ter parâmetros na própria string).
export function openHref(href: string) {
  if (!routerRef) return false;
  routerRef.push(href as any);
  return true;
}
