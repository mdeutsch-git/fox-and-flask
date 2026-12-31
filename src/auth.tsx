import React, { useEffect, useRef, useState } from "react";
import { Auth0Provider, useAuth0 } from "@auth0/auth0-react";

const domain = import.meta.env.VITE_AUTH0_DOMAIN,
  clientId = import.meta.env.VITE_AUTH0_CLIENT_ID,
  audience = import.meta.env.VITE_AUTH0_AUDIENCE,
  VITE_LOCAL = import.meta.env.VITE_LOCAL;
const configured =
  VITE_LOCAL !== "yes" &&
  location.protocol !== "file:" &&
  !!window.crypto?.subtle &&
  !!domain &&
  /^[a-z0-9.-]+$/i.test(domain) &&
  !!clientId &&
  !!audience &&
  clientId !== audience;
const home = location.origin + "/";

// A tab may remember to ask Auth0 again. Only Auth0 can restore the session.
const resumeKey = "fox.resume." + clientId;
function rememberSession(signedIn: boolean) {
  try {
    if (signedIn) sessionStorage.setItem(resumeKey, "1");
    else sessionStorage.removeItem(resumeKey);
  } catch {
    // Storage can be disabled. The SDK can still use an in-memory session.
  }
}
function shouldResume() {
  const params = new URLSearchParams(location.search);
  if (
    !navigator.onLine ||
    params.has("code") ||
    params.has("error") ||
    params.has("state")
  )
    return false;
  try {
    return sessionStorage.getItem(resumeKey) === "1";
  } catch {
    return false;
  }
}

function clearCallback() {
  const params = new URLSearchParams(location.search);
  if (params.has("code") || params.has("error") || params.has("state"))
    history.replaceState(null, "", location.pathname);
}

function signInMessage(error?: Error) {
  if (!error) return "";
  // Never display raw callback text, which can include IDs and arbitrary URLs.
  if (
    "error" in error &&
    (error.error === "login_required" ||
      error.error === "interaction_required" ||
      error.error === "consent_required")
  )
    return "Your session couldn’t be restored. Sign in with Google to reopen the shared bar.";
  if ("error" in error && error.error === "invalid_request") {
    if (/connection is not enabled|unknown connection/i.test(error.message))
      return "Google sign-in is unavailable. The site owner needs to enable the Google connection in Auth0 for this app.";
    if (error.message.includes("is not authorized to access resource server"))
      return "Auth0 blocked sign-in. The site owner needs to check User-Delegated Access for the household API.";
  }
  return "Sign-in was cancelled or failed. Try again.";
}

export type Session = {
  login?: (scan: boolean) => Promise<void>;
  logout?: () => Promise<void>;
  token?: () => Promise<string>;
  restoring?: boolean;
  openScan?: boolean;
  error?: string;
};
type Render = (session: Session) => React.ReactNode;

function Connected({
  render,
  openScan,
}: {
  render: Render;
  openScan: boolean;
}) {
  const auth = useAuth0();
  const [signedOut, setSignedOut] = useState(false);
  const [error, setError] = useState("");
  const [resuming, setResuming] = useState(shouldResume);
  const initialized = useRef(false);
  useEffect(() => {
    if (auth.isLoading || initialized.current) return;
    initialized.current = true;
    clearCallback();
    if (auth.isAuthenticated) {
      rememberSession(true);
      setResuming(false);
      return;
    }
    if (!resuming || auth.error || !navigator.onLine) {
      if (auth.error) rememberSession(false);
      setResuming(false);
      return;
    }
    // Some browsers block the SDK's hidden iframe from seeing the Auth0 cookie.
    // Consume the hint before trying once as a top-level navigation.
    rememberSession(false);
    void auth
      .loginWithRedirect({
        authorizationParams: { prompt: "none" },
        openUrl: (url) => window.location.replace(url),
      })
      .catch(() => {
        setResuming(false);
        setError(
          "Could not restore your session. Sign in with Google to try again.",
        );
      });
  }, [auth, resuming]);
  const signedIn = !signedOut && auth.isAuthenticated;
  async function login(scan: boolean) {
    try {
      await auth.loginWithRedirect({
        authorizationParams: {
          connection: "google-oauth2",
          prompt: "select_account",
        },
        appState: scan ? { action: "open-scan" } : {},
      });
    } catch {
      setError("Could not open sign-in. Check your connection and retry.");
    }
  }
  async function logout() {
    rememberSession(false);
    setSignedOut(true);
    try {
      await auth.logout({ logoutParams: { returnTo: home } });
    } catch {
      setError(
        "Device cleared. Sign in again and retry sign-out to end the hosted session.",
      );
    }
  }
  if (resuming && !signedIn && !auth.error)
    return (
      <main className="wrap" role="status">
        Restoring your session…
      </main>
    );
  // A fresh React tree discards dialogs, drafts and outstanding operations
  // on account changes, even while the hosted logout redirect is pending.
  return (
    <React.Fragment key={signedIn ? auth.user?.sub : "guest"}>
      {render({
        restoring: auth.isLoading,
        login,
        openScan: signedIn && openScan,
        logout: signedIn ? logout : undefined,
        token: signedIn
          ? async () => {
              const token = await auth.getAccessTokenSilently();
              if (!token) throw Error();
              return token;
            }
          : undefined,
        error: error || signInMessage(auth.error),
      })}
    </React.Fragment>
  );
}

export function GoogleSignIn({
  onClick,
  disabled,
}: {
  onClick: () => void;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      className="google-sign-in"
      onClick={onClick}
      disabled={disabled}
    >
      Continue with Google
    </button>
  );
}

export function Identity({ children }: { children: Render }) {
  const [openScan, setOpenScan] = useState(false);
  if (!configured) {
    clearCallback();
    return children({});
  }
  return (
    <Auth0Provider
      domain={domain}
      clientId={clientId}
      authorizationParams={{
        audience,
        redirect_uri: home,
        scope: "openid profile email offline_access",
      }}
      cacheLocation="memory"
      useRefreshTokens
      useRefreshTokensFallback
      onRedirectCallback={(state) => {
        clearCallback();
        setOpenScan(state?.action === "open-scan");
      }}
    >
      <Connected render={children} openScan={openScan} />
    </Auth0Provider>
  );
}
