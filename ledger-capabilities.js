// Negociación de capacidades ledger (Fase E, preparación). Aislado:
// no lo importa la UI, no activa el ledger y no cambia la ruta de
// escritura. Solo clasifica la respuesta de aine_sync_capabilities()
// para que la integración futura nunca autodetecte compatibilidad a
// partir de errores ni trate «sin provisioning» como legacy.
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const canonicalUuid = value =>
  typeof value === 'string' && UUID.test(value) ? value.toLowerCase() : null;
export const LEDGER_PROTOCOL = 1;

function assertSession(syncClient, userId) {
  if (canonicalUuid(syncClient?.session?.user?.id) !== canonicalUuid(userId))
    throw new Error('AINE_QUEUE_SESSION_CHANGED: la sesión cambió durante capabilities.');
}

function invalid() {
  return new Error('AINE_LEDGER_CAPABILITIES_INVALID: respuesta de capabilities incoherente.');
}

/**
 * Consulta capabilities y devuelve un estado explícito. `ready` exige
 * protocolo exacto, provisioning y epoch coherente (y el esperado, si
 * se pide); cualquier otra combinación bloquea con su propio estado.
 * Respuestas mal formadas y cambios de sesión lanzan: nunca se
 * interpretan como compatible ni como legacy.
 *
 * @param {{syncClient:any, userId:string,
 *   expectedAccountEpoch?:number|null}} options
 * @returns {Promise<{status:string, protocol:number,
 *   provisioned:boolean, accountEpoch:number|null}>}
 */
export async function negotiateLedgerCapabilities(options) {
  const { syncClient, userId, expectedAccountEpoch = null } = options || {};
  if (typeof userId !== 'string' || !UUID.test(userId))
    throw new TypeError('userId debe ser un UUID.');
  if (!syncClient?.ledger?.capabilities)
    throw new TypeError('Falta el adaptador ledger.capabilities.');
  if (expectedAccountEpoch !== null &&
      (!Number.isSafeInteger(expectedAccountEpoch) || expectedAccountEpoch < 1))
    throw new TypeError('Epoch esperado inválido.');

  assertSession(syncClient, userId);
  const response = await syncClient.ledger.capabilities();
  assertSession(syncClient, userId);

  if (!response || typeof response !== 'object' || Array.isArray(response) ||
      !Number.isSafeInteger(response.protocol) || response.protocol < 1 ||
      typeof response.provisioned !== 'boolean' ||
      !Object.hasOwn(response, 'account_epoch') ||
      (response.provisioned
        ? (!Number.isSafeInteger(response.account_epoch) || response.account_epoch < 1)
        : response.account_epoch !== null))
    throw invalid();

  const result = {
    protocol: response.protocol,
    provisioned: response.provisioned,
    accountEpoch: response.account_epoch,
  };
  if (response.protocol !== LEDGER_PROTOCOL)
    return { status: 'protocol-unsupported', ...result };
  if (!response.provisioned)
    return { status: 'not-provisioned', ...result };
  if (expectedAccountEpoch !== null && response.account_epoch !== expectedAccountEpoch)
    return { status: 'epoch-changed', ...result };
  return { status: 'ready', ...result };
}
