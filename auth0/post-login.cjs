// Auth0 Login / Post Login Action. Set these three values in the Action editor.
exports.onExecutePostLogin = async (event, api) => {
  const {
    AUTH0_AUDIENCE: audience,
    AUTH0_CLIENT_ID: clientId,
    AUTH0_CLAIM_NAMESPACE: namespace,
  } = event.secrets ?? {};
  if (
    !audience ||
    !clientId ||
    !namespace ||
    event.resource_server?.identifier !== audience ||
    event.client.client_id !== clientId ||
    event.connection?.strategy !== "google-oauth2" ||
    !event.user.email ||
    event.user.email_verified !== true
  )
    return;

  api.accessToken.setCustomClaim(
    namespace + "/provider",
    event.connection.strategy,
  );
  api.accessToken.setCustomClaim(namespace + "/email", event.user.email);
  api.accessToken.setCustomClaim(namespace + "/email_verified", true);
};
