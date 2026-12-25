import { useEffect, useState } from "react";
import { Download, X } from "lucide-react";
import { useT } from "../lib/i18n";

type InstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

const DISMISS_KEY = "fontes-install-banner-dismissed";

/**
 * Install banner for the installable app (PWA).
 *
 * Chrome on Android fires `beforeinstallprompt` when the manifest and the
 * service worker are valid; the button then opens the native install dialog.
 * When the browser does not fire the event (already installed, Safari, or the
 * check has not run yet) the banner shows the short manual path instead.
 * The banner never blocks the page and can be dismissed for good.
 */
export function InstallPwa() {
  const t = useT();
  const [promptEvent, setPromptEvent] = useState<InstallPromptEvent | null>(null);
  const [standalone, setStandalone] = useState(false);
  const [hidden, setHidden] = useState(true);

  useEffect(() => {
    const isStandalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      (window.navigator as Navigator & { standalone?: boolean }).standalone === true;
    setStandalone(isStandalone);

    let dismissed = false;
    try {
      dismissed = localStorage.getItem(DISMISS_KEY) === "1";
    } catch {
      // storage bloqueado — mostra o banner
    }
    setHidden(isStandalone || dismissed);

    const onPrompt = (event: Event) => {
      event.preventDefault();
      setPromptEvent(event as InstallPromptEvent);
      setHidden(false);
    };
    const onInstalled = () => {
      setStandalone(true);
      setHidden(true);
      setPromptEvent(null);
    };

    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  if (hidden) return null;

  async function install() {
    if (!promptEvent) return;
    await promptEvent.prompt();
    const choice = await promptEvent.userChoice;
    if (choice.outcome === "accepted") {
      setHidden(true);
    }
    setPromptEvent(null);
  }

  function dismiss() {
    setHidden(true);
    try {
      localStorage.setItem(DISMISS_KEY, "1");
    } catch {
      /* storage bloqueado — esconde só nesta sessão */
    }
  }

  return (
    <div className="fixed inset-x-3 bottom-3 z-50 mx-auto max-w-md rounded-2xl border border-white/10 bg-ink-950/95 p-3 shadow-xl backdrop-blur">
      <div className="flex items-start gap-3">
        <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-gold-500 text-ink-950">
          <Download size={17} />
        </span>
        <div className="flex-1 text-sm text-zinc-300">
          {standalone ? <p>{t("pwa.installed")}</p> : null}
          {!standalone && promptEvent ? (
            <button
              onClick={install}
              className="rounded-lg bg-gold-500 px-3 py-1.5 text-sm font-semibold text-ink-950 transition hover:bg-gold-400"
            >
              {t("pwa.install")}
            </button>
          ) : null}
          {!standalone && !promptEvent ? <p className="text-xs text-zinc-400">{t("pwa.hint")}</p> : null}
        </div>
        <button
          onClick={dismiss}
          aria-label={t("pwa.close")}
          className="rounded-md p-1 text-zinc-500 transition hover:text-zinc-200"
        >
          <X size={15} />
        </button>
      </div>
    </div>
  );
}
