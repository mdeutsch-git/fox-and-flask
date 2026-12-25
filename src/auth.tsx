import React, { useEffect, useState } from "react";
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
function clearCallback() {
  const params = new URLSearchParams(location.search);
  if (params.has("code") || params.has("error") || params.has("state"))
    history.replaceState(null, "", location.pathname);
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
  useEffect(() => {
    if (!auth.isLoading) clearCallback();
  }, [auth.isLoading]);
  const signedIn = !signedOut && auth.isAuthenticated;
  async function login(scan: boolean) {
    try {
      await auth.loginWithRedirect({
        authorizationParams: { connection: "email" },
        appState: scan ? { action: "open-scan" } : {},
      });
    } catch {
      setError("Could not open sign-in. Check your connection and retry.");
    }
  }
  async function logout() {
    setSignedOut(true);
    try {
      await auth.logout({ logoutParams: { returnTo: home } });
    } catch {
      setError(
        "Device cleared. Sign in again and retry sign-out to end the hosted session.",
      );
    }
  }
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
        error:
          error ||
          (auth.error ? "Sign-in was cancelled or failed. Try again." : ""),
      })}
    </React.Fragment>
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
