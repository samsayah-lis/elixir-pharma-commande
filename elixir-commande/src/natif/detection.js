// Le pont peut manquer ou être inaccessible : la détection ne doit jamais bloquer le site.
export function lireAppli(w) {
  try {
    const pont = w.Capacitor?.isNativePlatform?.() === true;
    const ua = w.navigator?.userAgent || "";
    if (!pont && !/ElixirAppli\//.test(ua)) return null;
    const plateforme = w.Capacitor?.getPlatform?.();
    return { pont, plateforme: plateforme === "ios" || plateforme === "android" ? plateforme : /Android/.test(ua) ? "android" : "ios" };
  } catch { return null; }
}

export const APPLI = typeof window !== "undefined" ? lireAppli(window) : null;
export const plugin = (nom) => {
  try { return window.Capacitor?.Plugins?.[nom] ?? null; } catch { return null; }
};
