import HomeBackground from "@/src/components/Home/HomeBackground";
import { NotificationItem, type AppNotification } from "@/src/components/Notifications/NotificationItem";
import { isAdminUser, useAuth } from "@/src/contexts/AuthContext";
import { useSafeTop } from "@/src/hooks/useSafeTop";
import { api } from "@/src/services/api";
import { Ionicons } from "@expo/vector-icons";
import * as Notifications from "expo-notifications";
import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  AppState,
  Linking,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";

type MeResponse = { notifications: AppNotification[] };

// Tela do admin no app: só os avisos (retirada e devolução daqui a pouco,
// atrasos, resumo do dia, novas reservas). A gestão é feita no painel web.
export default function AdminAlertsScreen() {
  const router = useRouter();
  const { user, logout } = useAuth();
  const safeTop = useSafeTop(54);

  const [items, setItems] = useState<AppNotification[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [pushAllowed, setPushAllowed] = useState(true);

  // Aluno que chegue aqui por engano volta para a Home.
  useEffect(() => {
    if (user && !isAdminUser(user)) router.replace("/home");
  }, [user, router]);

  // Sem os campos (resposta antiga), assume que recebe.
  const receivesRentalAlerts = !!user && (user.isSuperAdmin !== false || (user.adminAreas ?? []).includes("RENTALS"));

  const load = useCallback(async (asRefresh = false) => {
    asRefresh ? setRefreshing(true) : setLoading(true);
    setErr(null);
    try {
      const res = await api.get<MeResponse>("/notifications/me");
      setItems(res.data?.notifications ?? []);
    } catch (e: any) {
      setErr(
        e?.response
          ? "Não foi possível carregar os avisos."
          : "Sem conexão. Verifique sua internet e tente novamente.",
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  const checkPermission = useCallback(async () => {
    try {
      const { status } = await Notifications.getPermissionsAsync();
      setPushAllowed(status === "granted");
    } catch {
      setPushAllowed(true);
    }
  }, []);

  // Recarrega ao voltar para a tela e quando o app volta do segundo plano
  // (ex.: depois de tocar num push ou de ativar as notificações nos ajustes).
  useFocusEffect(
    useCallback(() => {
      load();
      checkPermission();
    }, [load, checkPermission]),
  );
  useEffect(() => {
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") {
        load(true);
        checkPermission();
      }
    });
    return () => sub.remove();
  }, [load, checkPermission]);

  const markRead = useCallback(async (id: string) => {
    setItems((prev) => prev.map((n) => (n.id === id ? { ...n, readAt: n.readAt ?? new Date().toISOString() } : n)));
    try {
      await api.patch(`/notifications/${id}/read`);
    } catch {}
  }, []);

  const markAllRead = useCallback(async () => {
    const now = new Date().toISOString();
    setItems((prev) => prev.map((n) => ({ ...n, readAt: n.readAt ?? now })));
    try {
      await api.post(`/notifications/read-all`);
    } catch {}
  }, []);

  async function handleLogout() {
    await logout();
    if (router.canDismiss()) router.dismissAll();
    router.replace("/onboarding");
  }

  const firstName = (user?.name || user?.nome || "").trim().split(/\s+/)[0];
  const unread = items.filter((n) => !n.readAt).length;

  return (
    <View style={{ flex: 1 }}>
      <HomeBackground />

      <View style={[styles.header, { paddingTop: safeTop }]}>
        <View style={{ flex: 1 }}>
          <Text style={styles.hello}>{firstName ? `Olá, ${firstName}` : "Olá"}</Text>
          <Text style={styles.title}>Avisos da biblioteca</Text>
        </View>
        <Pressable onPress={handleLogout} style={styles.logout} hitSlop={10} accessibilityRole="button" accessibilityLabel="Sair">
          <Ionicons name="log-out-outline" size={18} color="#fff" />
          <Text style={styles.logoutText}>Sair</Text>
        </Pressable>
      </View>

      <View style={styles.sheet}>
        <Text style={styles.info}>
          Você recebe aqui e como notificação as retiradas e devoluções dos próximos 30 minutos, os atrasos e o resumo do dia às 7h.
          Para aprovar, devolver ou gerenciar, use o painel web.
        </Text>

        {!pushAllowed && (
          <Pressable style={styles.warn} onPress={() => Linking.openSettings()} accessibilityRole="button">
            <Ionicons name="notifications-off-outline" size={20} color={RED} />
            <Text style={styles.warnText}>
              As notificações do Ludus estão desligadas neste celular. Toque para ativar nos ajustes.
            </Text>
          </Pressable>
        )}

        {!receivesRentalAlerts && (
          <View style={styles.warn}>
            <Ionicons name="information-circle-outline" size={20} color={BLUE} />
            <Text style={[styles.warnText, { color: BLUE }]}>
              Sua permissão não inclui Empréstimos, então você não recebe os avisos de retirada e devolução.
            </Text>
          </View>
        )}

        <View style={styles.listHeader}>
          <Text style={styles.listTitle}>{unread ? `${unread} não lido${unread === 1 ? "" : "s"}` : "Tudo lido"}</Text>
          {unread > 0 && (
            <Text onPress={markAllRead} style={styles.readAll}>
              Ler tudo
            </Text>
          )}
        </View>

        {loading ? (
          <View style={styles.center}>
            <ActivityIndicator />
          </View>
        ) : err ? (
          <View style={styles.center}>
            <Ionicons name="alert-circle-outline" size={42} color={RED} />
            <Text style={styles.err}>{err}</Text>
            <Text onPress={() => load()} style={styles.retry}>
              Tentar novamente
            </Text>
          </View>
        ) : (
          <ScrollView
            showsVerticalScrollIndicator={false}
            contentContainerStyle={{ paddingBottom: 60, flexGrow: 1 }}
            refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => load(true)} />}
          >
            {items.length === 0 ? (
              <View style={styles.center}>
                <Ionicons name="notifications-outline" size={44} color="#9AA0A6" />
                <Text style={styles.emptyTitle}>Nenhum aviso por enquanto</Text>
                <Text style={styles.subtle}>Puxe para baixo para atualizar.</Text>
              </View>
            ) : (
              items.map((n) => <NotificationItem key={n.id} item={n} onOpen={(item) => markRead(item.id)} />)
            )}
          </ScrollView>
        )}
      </View>
    </View>
  );
}

const BLUE = "#31358B";
const RED = "#B3193A";

const styles = StyleSheet.create({
  header: { paddingHorizontal: 18, paddingBottom: 16, flexDirection: "row", alignItems: "center", gap: 12 },
  hello: { color: "rgba(255,255,255,0.85)", fontWeight: "700", fontSize: 13 },
  title: { color: "#fff", fontWeight: "900", fontSize: 20, marginTop: 2 },
  logout: {
    flexDirection: "row",
    gap: 6,
    alignItems: "center",
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 14,
    backgroundColor: "rgba(179,25,58,0.92)",
  },
  logoutText: { color: "#fff", fontWeight: "900", fontSize: 12 },

  sheet: {
    flex: 1,
    backgroundColor: "#fff",
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    marginTop: 8,
    paddingHorizontal: 16,
    paddingTop: 16,
    overflow: "hidden",
  },
  info: { color: "#5F6368", fontWeight: "600", fontSize: 13, lineHeight: 19 },
  warn: {
    marginTop: 12,
    flexDirection: "row",
    gap: 10,
    alignItems: "center",
    padding: 12,
    borderRadius: 14,
    backgroundColor: "#F7F8FF",
  },
  warnText: { flex: 1, color: RED, fontWeight: "700", fontSize: 13, lineHeight: 18 },

  listHeader: { marginTop: 18, marginBottom: 6, flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  listTitle: { color: "#222", fontWeight: "900", fontSize: 15 },
  readAll: { color: BLUE, fontWeight: "900" },

  center: { flex: 1, alignItems: "center", justifyContent: "center", paddingHorizontal: 18, paddingVertical: 40 },
  subtle: { marginTop: 8, color: "#7A7E8B", fontWeight: "700", textAlign: "center" },
  err: { marginTop: 10, color: RED, fontWeight: "900", textAlign: "center" },
  retry: { marginTop: 12, color: BLUE, fontWeight: "900" },
  emptyTitle: { marginTop: 10, fontWeight: "900", fontSize: 16, color: "#222" },
});
