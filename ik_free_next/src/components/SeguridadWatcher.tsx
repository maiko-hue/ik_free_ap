"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { auth, db } from "@/lib/firebase";
import { onAuthStateChanged, signOut, User } from "firebase/auth";
import { doc, onSnapshot } from "firebase/firestore";

export default function SeguridadWatcher() {
  const pathname = usePathname();
  const router = useRouter();

  // Estados para los modales de seguridad Free (Sesión cerrada y Tiempo Agotado)
  const [modalSesionCerrada, setModalSesionCerrada] = useState(false);
  const [modalCaducidad, setModalCaducidad] = useState(false);
  const [userRefCode, setUserRefCode] = useState("");
  const [enlaceCopiado, setEnlaceCopiado] = useState(false);

  const expulsarUsuario = async () => {
    if (typeof window !== "undefined") {
      localStorage.removeItem("sesion_iniciada");
      localStorage.removeItem("sesion_token_ibk");
      localStorage.removeItem("ibk_mi_codigo");
    }
    try {
      await signOut(auth);
    } catch (e) {
      console.error("Error cerrando sesión:", e);
    }
    if (typeof window !== "undefined") {
      window.location.href = "/";
    }
  };

  useEffect(() => {
    if (typeof window === "undefined") return;

    const esIndex = pathname === "/" || pathname === "";

    let unsubscribeSnapshot: (() => void) | null = null;

    const unsubscribeAuth = onAuthStateChanged(auth, async (user: User | null) => {
      // 1. Si NO hay usuario logueado
      if (!user) {
        if (!esIndex) {
          expulsarUsuario();
        }
        return;
      }

      // 2. Si estamos en el Index y hay sesión, redirigir a PIN
      if (esIndex) {
        if (localStorage.getItem("sesion_iniciada") === "true") {
          router.replace("/login_pin");
        }
        return;
      }

      // 3. VIGILANCIA EN COLECCIÓN "accesos_libres" (Idéntica a ik_free_ap)
      const miTicket = localStorage.getItem("sesion_token_ibk");

      try {
        const userRef = doc(db, "accesos_libres", user.email || "");

        unsubscribeSnapshot = onSnapshot(userRef, (userSnap) => {
          if (!userSnap.exists()) {
            expulsarUsuario();
            return;
          }

          const userData = userSnap.data();

          // Detección de sesión simultánea / cambio de token
          if (userData.sesion_token && miTicket && userData.sesion_token !== miTicket) {
            setModalSesionCerrada(true);
            if (unsubscribeSnapshot) {
              unsubscribeSnapshot();
              unsubscribeSnapshot = null;
            }
            return;
          }

          // Guardar metadatos en localStorage para las vistas de perfil
          if (userData.id) {
            setUserRefCode(userData.id);
            localStorage.setItem("ibk_mi_codigo", userData.id);
            localStorage.setItem("ibk_user_id", userData.id);
          }
          if (userData.fecha_de_inicio) {
            localStorage.setItem("ibk_fecha_inicio", userData.fecha_de_inicio);
          }
          if (userData.fecha_caducidad) {
            localStorage.setItem("ibk_fecha_caducidad", userData.fecha_caducidad);
          }
          if (userData.referido_por) {
            localStorage.setItem("ibk_referido_por", userData.referido_por);
          }

          // Verificación de fecha de caducidad (Reloj de arena)
          if (userData.fecha_caducidad) {
            const fechaCaducidad = new Date(userData.fecha_caducidad);
            const fechaActual = new Date();

            if (fechaActual > fechaCaducidad) {
              setModalCaducidad(true);
            } else {
              setModalCaducidad(false);
            }
          }
        });
      } catch (error) {
        console.error("Error en vigilancia de accesos_libres:", error);
      }
    });

    return () => {
      unsubscribeAuth();
      if (unsubscribeSnapshot) {
        unsubscribeSnapshot();
      }
    };
  }, [pathname, router]);

  // Si no hay modal activo, no renderiza nada en la vista
  if (!modalSesionCerrada && !modalCaducidad) {
    return null;
  }

  const linkInvitacion =
    typeof window !== "undefined"
      ? `${window.location.origin}/?ref=${userRefCode || localStorage.getItem("ibk_mi_codigo") || ""}`
      : "";

  const handleCopiarEnlace = () => {
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      navigator.clipboard.writeText(linkInvitacion);
      setEnlaceCopiado(true);
      setTimeout(() => setEnlaceCopiado(false), 3000);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/85 z-[10000] flex justify-center items-center backdrop-blur-[5px] select-none p-4">
      {/* Modal 1: Sesión Cerrada por otro dispositivo */}
      {modalSesionCerrada && (
        <div className="bg-white w-[85%] max-w-[320px] rounded-[20px] p-[30px_20px] text-center shadow-[0_15px_35px_rgba(0,0,0,0.4)] animate-slideUp">
          <div className="text-[55px] text-[#ef4444] mb-3 leading-none">🚪</div>
          <div className="text-[20px] font-bold text-[#333] mb-3">Sesión Cerrada</div>
          <div className="text-[14px] text-[#666] mb-[25px] leading-relaxed">
            Tu sesión se ha cerrado por actividad en otro dispositivo.
          </div>
          <button
            type="button"
            onClick={expulsarUsuario}
            className="w-full p-[15px] rounded-[15px] text-[16px] font-bold text-white bg-[#ef4444] border-none cursor-pointer active:scale-95 transition"
          >
            Entendido
          </button>
        </div>
      )}

      {/* Modal 2: Tiempo Agotado (Pantalla de Caducidad de la Versión Free) */}
      {modalCaducidad && !modalSesionCerrada && (
        <div className="bg-white w-[88%] max-w-[340px] rounded-[22px] p-6 text-center shadow-[0_15px_35px_rgba(0,0,0,0.4)] animate-slideUp">
          <div className="text-[50px] mb-2 leading-none">⏳</div>
          <div className="text-[20px] font-extrabold text-[#001e60] mb-2.5">
            Tiempo Agotado
          </div>
          <div className="text-[14px] text-[#555555] mb-5 leading-relaxed font-medium">
            Tu tiempo de prueba ha terminado. Invita a 1 amigo para ganar 2 días más, o compra tu acceso con:
          </div>

          <a
            href="https://t.me/MaikolEsleiter"
            target="_blank"
            rel="noopener noreferrer"
            className="w-full py-3.5 px-4 rounded-[12px] text-[15px] font-bold text-white bg-[#229ED9] flex items-center justify-center gap-2 mb-3 no-underline active:scale-95 transition"
          >
            <span>MaikolEsleiter</span>
          </a>

          <button
            type="button"
            onClick={handleCopiarEnlace}
            className={`w-full py-3.5 px-4 rounded-[12px] text-[14.5px] font-extrabold border-none cursor-pointer flex items-center justify-center gap-2 mb-3 transition active:scale-95 ${
              enlaceCopiado ? "bg-[#00b551] text-white" : "bg-[#e8f7ee] text-[#00b551]"
            }`}
          >
            <span>{enlaceCopiado ? "✓ ¡Enlace Copiado!" : "Copiar mi enlace de invitación"}</span>
          </button>

          <button
            type="button"
            onClick={expulsarUsuario}
            className="bg-transparent border-none text-[#888888] text-[13.5px] font-semibold cursor-pointer active:underline mt-1"
          >
            Cerrar Sesión
          </button>
        </div>
      )}
    </div>
  );
}
