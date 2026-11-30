import axios from "axios";
import axiosRetry, {
  exponentialDelay,
  isNetworkError,
  isRetryableError,
} from "axios-retry";
import * as SecureStore from "expo-secure-store";
import { showLudusAlert } from "./alert.service";
import { goToVerify } from "./navigation";
import { handleAccountBlocked } from "./session";

export const api = axios.create({
  baseURL: process.env.EXPO_PUBLIC_API_URL,
  timeout: 15000,
});

// Só repete requisições que não mudam nada no servidor. Um POST que estourou
// o tempo pode ter sido processado (ex.: a reserva foi criada e a resposta se
// perdeu); repetir duplicaria a ação.
const SAFE_METHODS = ["get", "head", "options"];

axiosRetry(api, {
  retries: 2,
  retryDelay: exponentialDelay,
  retryCondition: (error) => {
    const method = (error.config?.method || "").toLowerCase();
    if (!SAFE_METHODS.includes(method)) return false;

    // Sem resposta (rede caiu) ou 5xx/429. Timeout não repete: o tempo
    // total da requisição continua limitado ao timeout acima.
    return isNetworkError(error) || isRetryableError(error);
  },
});

api.interceptors.request.use(async (config) => {
  const token = await SecureStore.getItemAsync("token");
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const status = error?.response?.status;
    const code = error?.response?.data?.code;

    if (status === 403 && code === "ACCOUNT_BLOCKED") {
      await handleAccountBlocked();
      return Promise.reject(error);
    }

    const url = (error?.config?.url || "").toString();
    const isVerifyRelated =
      url.includes("/auth/verify-email") ||
      url.includes("/auth/resend-email-code") ||
      url.includes("/auth/resend-code");

    if (status === 403 && !isVerifyRelated) {
      const storedUser = await SecureStore.getItemAsync("user");
      const user = storedUser ? JSON.parse(storedUser) : null;

      // A verificação por telefone foi desativada: sem e-mail confirmado a API
      // recusa o acesso, e a tela do código já abre com um código enviado.
      if (code === "EMAIL_NOT_VERIFIED" || code === "ACCOUNT_NOT_VERIFIED") {
        showLudusAlert({
          type: "info",
          title: "Confirme seu e-mail",
          message: "Enviamos um código para o seu e-mail. Digite-o para continuar usando o app.",
        });
        goToVerify({ email: user?.email, send: true });
      }
    }

    return Promise.reject(error);
  },
);
